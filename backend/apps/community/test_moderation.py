from datetime import timedelta
from unittest import mock

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.testing import client_for, make_admin, make_member, make_trusted

from . import moderation as M
from . import trust as T
from .models import ModerationLog, Mute, Post, Reply, Report, VoucherFlag
from .test_access import AccessBase

REPORTS, QUEUE, LOG, MUTES, STATE = ("/api/v1/community/reports/", "/api/v1/admin/moderation/", "/api/v1/admin/moderation/log/",
                                     "/api/v1/admin/mutes/", "/api/v1/community/me/state/")
SPAM, HARM = "Spam or self-promotion", "Harmful or hateful"


class ModBase(AccessBase):
    def setUp(self):
        super().setUp()
        self.admin = client_for(self.admin_user)
        self.voucher = self.trusted("Voucher")
        self.author = self.student("Author Rout")  # vouched, so a real chain exists
        self.agree(self.author)
        make_trusted(self.author, self.voucher.user, "Same branch; ran the class together")
        self.verify(self.author, 2)
        self.post = Post.objects.create(author=self.author, kind="Discussion", theme="Education", title="A post", body="Some details")
        self.reply = Reply.objects.create(post=self.post, author=self.author, body="A reply")
        Post.objects.filter(pk=self.post.pk).update(replies_count=1)

    def reporters(self, n):
        return [client_for(self.student(f"Reporter {i}").user) for i in range(n)]

    def send(self, client, kind="post", target=None, reason=SPAM):
        target = target or (self.post if kind == "post" else self.reply)
        return client.post(REPORTS, {"type": kind, "targetId": target.pk, "reason": reason}, format="json")

    def refresh(self):
        self.post.refresh_from_db()
        self.reply.refresh_from_db()

    def queue(self, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return self.admin.get(f"{QUEUE}?{qs}").json()

    def feed_titles(self):
        return [p["title"] for p in APIClient().get("/api/v1/community/posts/?sort=latest").json()["results"]]


# ----------------------------------------------------------------------------- reporting

class ReportTests(ModBase):
    def test_a_member_reports_a_post_and_a_reply(self):
        a, b = self.reporters(2)
        self.assertEqual(self.send(a).status_code, 201)
        r = self.send(b, "reply", reason=HARM)
        self.assertEqual((r.status_code, r.json()), (201, {"reported": True, "held": False}))
        self.assertEqual((Report.objects.filter(post=self.post).count(), Report.objects.filter(reply=self.reply).count()), (1, 1))
        self.assertEqual(Report.objects.get(reply=self.reply).reason, HARM)

    def test_only_the_five_reasons_are_accepted(self):
        a = self.reporters(1)[0]
        for reason in ("", "I dislike it", "spam or self-promotion", "x" * 61, None):
            self.assertEqual(self.send(a, reason=reason).status_code, 400, reason)
        for i, reason in enumerate(Report.REASONS):  # a fresh post each time: three reports on one would hold it
            p = Post.objects.create(author=self.author, kind="Story", theme="Health", title=f"Post for {i}", body="x")
            self.assertEqual(self.send(client_for(self.student("R").user), target=p, reason=reason).status_code, 201, reason)
        self.assertEqual(self.send(a, "comment").status_code, 400)
        self.assertEqual(Report.objects.count(), 5)

    def test_each_member_reports_an_item_once_with_the_frontends_words(self):
        a = self.reporters(1)[0]
        self.send(a)
        r = self.send(a, reason=HARM)
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already reported this — admins have it in their queue."))
        self.assertEqual(Report.objects.count(), 1)

    def test_a_member_cannot_report_their_own_post(self):
        r = self.send(client_for(self.author.user))
        self.assertEqual((r.status_code, r.json()["error"]), (400, "You cannot report your own post."))

    def test_unknown_or_hidden_items(self):
        a = self.reporters(1)[0]
        self.assertEqual(a.post(REPORTS, {"type": "post", "targetId": 99999, "reason": SPAM}, format="json").status_code, 404)
        self.assertEqual(a.post(REPORTS, {"type": "reply", "targetId": 99999, "reason": SPAM}, format="json").status_code, 404)
        Post.objects.filter(pk=self.post.pk).update(hidden=True)
        self.assertEqual(self.send(a).status_code, 404)
        self.assertEqual(self.send(a, "reply").status_code, 404)  # its post is hidden, so it is too

    def test_every_signed_in_member_can_report_whatever_their_level(self):
        pending = self.student("Pending")
        self.agree(pending)
        notsoa = self.student("Local", member_type="local")
        revoked = self.trusted("Revoked")
        T.revoke(self.admin_user, revoked)
        muted = self.trusted("Muted")
        Mute.objects.create(member=muted, reason="test")
        for i, m in enumerate((pending, notsoa, revoked, muted, self.student("NoDisclaimer"))):
            p = Post.objects.create(author=self.author, kind="Story", theme="Health", title=f"Post {i}", body="x")
            self.assertEqual(self.send(client_for(m.user), target=p).status_code, 201, m.name)

    def test_visitors_and_local_admins_cannot_report(self):
        for c in (APIClient(), client_for(self.desk)):
            self.assertIn(self.send(c).status_code, (401, 403))
        self.assertFalse(Report.objects.exists())

    def test_ten_reports_a_day(self):
        c = client_for(self.student("Busy").user)
        posts = [Post.objects.create(author=self.author, kind="Story", theme="Health", title=f"P{i}", body="x") for i in range(11)]
        for p in posts[:10]:
            self.assertEqual(self.send(c, target=p).status_code, 201)
        r = self.send(c, target=posts[10])
        self.assertEqual((r.status_code, r.json()["error"]), (429, "You can send at most 10 reports a day."))
        Report.objects.update(created_at=timezone.now() - timedelta(days=1))
        self.assertEqual(self.send(c, target=posts[10]).status_code, 201)

    def test_who_reported_is_never_shown(self):
        a = self.reporters(1)[0]
        text = str(self.send(a).json()) + str(self.admin.get(QUEUE).json())
        reporter = Report.objects.get().reporter
        for secret in (reporter.jaago_id, reporter.name, reporter.mobile):
            self.assertNotIn(secret, text)

    def test_the_database_keeps_the_rules(self):
        m = self.student("M")
        Report.objects.create(reporter=m, post=self.post, reason=SPAM)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Report.objects.create(reporter=m, post=self.post, reason=HARM)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Report.objects.create(reporter=m, post=self.post, reply=self.reply, reason=SPAM)  # two targets
        with self.assertRaises(IntegrityError), transaction.atomic():
            Report.objects.create(reporter=m, reason=SPAM)  # no target

    def test_reporting_is_rate_limited(self):
        c = client_for(self.student("Spammer").user)
        codes = [c.post(REPORTS, {}, format="json").status_code for _ in range(62)]
        self.assertIn(429, codes[60:])


# ----------------------------------------------------------------------------- holding for review

class AutoHoldTests(ModBase):
    def test_three_reports_from_three_members_hold_a_post(self):
        a, b, c = self.reporters(3)
        self.assertEqual(self.send(a).json()["held"], False)
        self.assertEqual(self.send(b).json()["held"], False)
        self.assertIn("A post", self.feed_titles())  # two reports: still live
        r = self.send(c)
        self.assertEqual((r.status_code, r.json()["held"]), (201, True))
        self.refresh()
        self.assertEqual((self.post.hidden, self.post.hidden_reason), (True, "Held for review (3 reports)"))
        self.assertNotIn("A post", self.feed_titles())
        self.assertEqual(APIClient().get(f"/api/v1/community/posts/{self.post.pk}/").status_code, 404)
        self.assertEqual(ModerationLog.objects.get().action, "auto_hold")

    def test_a_held_reply_disappears_and_the_reply_count_drops(self):
        for c in self.reporters(3):
            self.send(c, "reply")
        self.refresh()
        self.assertEqual((self.reply.hidden, self.post.replies_count), (True, 0))
        self.assertEqual(APIClient().get(f"/api/v1/community/posts/{self.post.pk}/replies/").json()["replies"], [])

    def test_the_same_member_cannot_count_three_times(self):
        a = self.reporters(1)[0]
        for _ in range(3):
            self.send(a)
        self.refresh()
        self.assertFalse(self.post.hidden)

    def test_reports_the_admin_cleared_do_not_count_toward_the_next_hold(self):
        a, b, c, d = self.reporters(4)
        self.send(a)
        self.send(b)
        self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")  # clears two reports
        self.send(c)
        self.send(d)
        self.refresh()
        self.assertFalse(self.post.hidden)  # two active, not four

    def test_a_brigade_cannot_hold_the_main_admins_post(self):
        poster = self.make_admin_poster()
        p = Post.objects.create(author=poster, kind="Story", theme="Health", title="Announcement", body="x")
        for c in self.reporters(4):
            self.send(c, target=p)
        p.refresh_from_db()
        self.assertFalse(p.hidden)
        self.assertEqual(self.queue()["results"][0]["reports"], 4)  # still in the queue for an admin to see

    def test_held_items_are_in_the_queue_marked_held(self):
        for c in self.reporters(3):
            self.send(c)
        row = self.queue()["results"][0]
        self.assertEqual((row["held"], row["reports"]), (True, 3))

    def test_reporting_something_already_held_is_refused_as_not_found(self):
        for c in self.reporters(3):
            self.send(c)
        self.assertEqual(self.send(self.reporters(1)[0]).status_code, 404)  # nobody can see it any more

    def test_a_held_reply_cannot_be_counted_twice(self):
        for c in self.reporters(3):
            self.send(c, "reply")
        M.set_hidden("reply", Reply.objects.get(pk=self.reply.pk), True, "again")  # a second hold changes the reason only
        self.refresh()
        self.assertEqual(self.post.replies_count, 0)  # not -1 (and never below zero)


# ----------------------------------------------------------------------------- the admin queue

class QueueTests(ModBase):
    def test_the_row_matches_the_admin_screen(self):
        a, b = self.reporters(2)
        self.send(a, reason=SPAM)
        self.send(b, reason=SPAM)
        row = self.queue()["results"][0]
        self.assertEqual(row["type"], "post")
        self.assertEqual((row["author"], row["authorName"], row["vouchedBy"], row["vouchedByName"]),
                         (self.author.jaago_id, "Author Rout", self.voucher.jaago_id, "Voucher"))
        self.assertEqual((row["content"], row["flagReason"], row["reports"], row["score"], row["status"]), ("A post — Some details", SPAM, 2, 0.0, "Flagged"))
        self.assertEqual(row["date"], timezone.localdate().isoformat())
        self.assertEqual((row["held"], row["authorMuted"], row["reasons"]), (False, False, [{"reason": SPAM, "count": 2}]))
        self.assertEqual(set(row), {"type", "id", "author", "authorName", "vouchedBy", "vouchedByName", "content", "flagReason", "reasons",
                                    "reports", "score", "date", "status", "held", "authorMuted", "lastReportAt"})

    def test_most_reported_first_then_the_newest_report(self):
        p2 = Post.objects.create(author=self.author, kind="Story", theme="Health", title="Two reports", body="x")
        p3 = Post.objects.create(author=self.author, kind="Story", theme="Health", title="One report, later", body="x")
        a, b = self.reporters(2)
        self.send(a)           # self.post: 1 report (the oldest)
        self.send(a, target=p2)
        self.send(b, target=p2)  # p2: 2 reports
        self.send(a, target=p3)  # p3: 1 report, newer than self.post's
        got = [r["content"].split(" — ")[0] for r in self.queue()["results"]]
        self.assertEqual(got, ["Two reports", "One report, later", "A post"])

    def test_the_commonest_reason_is_the_headline(self):
        for reason, c in zip((HARM, SPAM, SPAM), self.reporters(3)):
            self.send(c, reason=reason)
        row = self.queue()["results"][0]
        self.assertEqual((row["flagReason"], row["reasons"]), (SPAM, [{"reason": SPAM, "count": 2}, {"reason": HARM, "count": 1}]))

    def test_posts_and_replies_together_and_filtered(self):
        a, b = self.reporters(2)
        self.send(a, "post")
        self.send(a, "reply")
        self.send(b, "reply")
        d = self.queue()
        self.assertEqual([(r["type"], r["reports"]) for r in d["results"]], [("reply", 2), ("post", 1)])
        self.assertEqual([r["type"] for r in self.queue(type="post")["results"]], ["post"])
        self.assertEqual([r["type"] for r in self.queue(type="reply")["results"]], ["reply"])
        self.assertEqual(self.admin.get(QUEUE + "?type=comment").status_code, 400)

    def test_who_vouched_is_shown_and_a_founding_author_has_the_main_admin(self):
        p = Post.objects.create(author=self.voucher, kind="Story", theme="Health", title="By a founder", body="x")
        plain = self.student("Never vouched")
        q = Post.objects.create(author=plain, kind="Story", theme="Health", title="By nobody special", body="x")
        a = self.reporters(1)[0]
        for t in (p, q):
            self.send(a, target=t)
        rows = {r["content"].split(" — ")[0]: r for r in self.queue()["results"]}
        self.assertEqual((rows["By a founder"]["vouchedBy"], rows["By a founder"]["vouchedByName"]), ("main-admin", "Main admin"))
        self.assertEqual((rows["By nobody special"]["vouchedBy"], rows["By nobody special"]["vouchedByName"]), (None, None))

    def test_a_long_item_is_cut_short(self):
        long = Post.objects.create(author=self.author, kind="Story", theme="Health", title="Long", body="y" * 600)
        self.send(self.reporters(1)[0], target=long)
        content = self.queue()["results"][0]["content"]
        self.assertEqual((len(content), content[-1]), (200, "…"))

    def test_an_empty_queue(self):
        self.assertEqual(self.queue()["results"], [])

    def test_pagination_and_the_page_size_cap(self):
        c = self.reporters(1)[0]
        for i in range(5):
            self.send(c, target=Post.objects.create(author=self.author, kind="Story", theme="Health", title=f"P{i}", body="x"))
        d = self.queue(limit=2)
        self.assertEqual((len(d["results"]), d["count"]), (2, 5))
        self.assertEqual(len(self.queue(limit=100000)["results"]), 5)

    def test_the_queue_uses_a_handful_of_queries_whatever_its_size(self):
        c = self.reporters(1)[0]
        for i in range(8):
            self.send(c, target=Post.objects.create(author=self.author, kind="Story", theme="Health", title=f"P{i}", body="x"))
        with self.assertNumQueries(6):  # count, groups, posts, reasons, vouchers, mutes (+1 for replies when the page has any)
            self.admin.get(QUEUE)

    def test_only_the_main_admin_can_see_it(self):
        self.send(self.reporters(1)[0])
        for c in (client_for(self.author.user), client_for(self.desk), APIClient()):
            for url in (QUEUE, LOG, MUTES):
                self.assertIn(c.get(url).status_code, (401, 403))


# ----------------------------------------------------------------------------- keep

class KeepTests(ModBase):
    def test_keep_clears_the_reports_and_the_item_stays_live(self):
        a, b = self.reporters(2)
        self.send(a)
        self.send(b)
        r = self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")
        self.assertEqual((r.status_code, r.json()), (200, {"kept": True, "restored": False, "reportsCleared": 2}))
        self.assertEqual(self.queue()["results"], [])
        self.assertIn("A post", self.feed_titles())
        self.assertEqual(Report.objects.filter(resolved_at__isnull=False).count(), 2)  # kept as history, not deleted
        self.assertEqual(ModerationLog.objects.get().action, "keep")

    def test_keep_puts_a_held_item_back_with_its_reply_count(self):
        for c in self.reporters(3):
            self.send(c, "reply")
        r = self.admin.post(f"{QUEUE}reply/{self.reply.pk}/keep/")
        self.assertEqual(r.json()["restored"], True)
        self.refresh()
        self.assertEqual((self.reply.hidden, self.reply.hidden_reason, self.post.replies_count), (False, "", 1))
        self.assertEqual(len(APIClient().get(f"/api/v1/community/posts/{self.post.pk}/replies/").json()["replies"]), 1)

    def test_those_who_reported_cannot_report_it_again(self):
        a = self.reporters(1)[0]
        self.send(a)
        self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")
        self.assertEqual(self.send(a).status_code, 409)  # one report each, ever: no endless loop

    def test_nothing_to_review_or_unknown_items(self):
        self.assertEqual(self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/").status_code, 409)
        self.assertEqual(self.admin.post(f"{QUEUE}post/99999/keep/").status_code, 404)
        self.assertEqual(self.admin.post(f"{QUEUE}comment/1/keep/").status_code, 400)

    def test_a_removed_item_cannot_be_kept(self):
        self.send(self.reporters(1)[0])
        self.admin.post(f"{QUEUE}post/{self.post.pk}/remove/")
        r = self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")
        self.assertEqual((r.status_code, r.json()["error"]), (409, "This item was removed."))

    def test_only_the_main_admin(self):
        self.send(self.reporters(1)[0])
        for c in (client_for(self.author.user), client_for(self.desk), APIClient()):
            self.assertIn(c.post(f"{QUEUE}post/{self.post.pk}/keep/").status_code, (401, 403))
        self.assertEqual(Report.objects.filter(resolved_at__isnull=True).count(), 1)


# ----------------------------------------------------------------------------- remove and mute

class RemoveAndMuteTests(ModBase):
    def remove(self, kind="post", pk=None, **body):
        pk = pk or (self.post.pk if kind == "post" else self.reply.pk)
        return self.admin.post(f"{QUEUE}{kind}/{pk}/remove/", body, format="json")

    def test_the_item_comes_down_the_author_is_muted_and_the_voucher_is_flagged(self):
        self.send(self.reporters(1)[0])
        with mock.patch("apps.community.moderation.audit") as audit, mock.patch("apps.community.moderation.notify") as notify:
            r = self.remove(note="Spam link")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {"removed": True, "authorMuted": True, "voucherFlagged": True,
                                    "voucher": self.voucher.jaago_id, "author": self.author.jaago_id})  # what the toast says
        self.refresh()
        self.assertEqual((self.post.hidden, self.post.hidden_reason), (True, "Removed by an admin: Spam link"))
        self.assertNotIn("A post", self.feed_titles())
        m = Mute.objects.get()
        self.assertEqual((m.member, m.created_by, m.lifted_at), (self.author, self.admin_user, None))
        f = VoucherFlag.objects.get()
        self.assertEqual((f.voucher, f.reason, f.detail, f.contacted_at, f.created_by), (self.voucher, "removed_post", "Spam link", None, self.admin_user))
        log = ModerationLog.objects.get()
        self.assertEqual((log.action, log.admin, log.target_type, log.target_id, log.author, log.voucher, log.note),
                         ("remove", self.admin_user, "post", self.post.pk, self.author, self.voucher, "Spam link"))
        audit.assert_called_once_with(self.admin_user, "voices.remove", f"post={self.post.pk} author={self.author.pk}")
        self.assertEqual(notify.call_args.args[0], self.author)
        self.assertEqual(self.queue()["results"], [])  # off the queue

    def test_removing_a_reply_lowers_the_reply_count(self):
        self.remove("reply")
        self.refresh()
        self.assertEqual((self.reply.hidden, self.post.replies_count), (True, 0))
        self.assertEqual(Reply.objects.get(pk=self.reply.pk).hidden_reason, "Removed by an admin")

    def test_removing_something_already_held_keeps_the_count_right(self):
        for c in self.reporters(3):
            self.send(c, "reply")
        self.remove("reply")
        self.refresh()
        self.assertEqual((self.post.replies_count, self.reply.hidden_reason), (0, "Removed by an admin"))

    def test_the_voucher_of_a_founding_author_does_not_exist_so_nobody_is_flagged(self):
        p = Post.objects.create(author=self.voucher, kind="Story", theme="Health", title="By a founder", body="x")
        r = self.remove(pk=p.pk)
        self.assertEqual((r.json()["authorMuted"], r.json()["voucherFlagged"], r.json()["voucher"]), (True, False, None))
        self.assertFalse(VoucherFlag.objects.exists())

    def test_the_main_admin_is_never_muted(self):
        poster = self.make_admin_poster()
        p = Post.objects.create(author=poster, kind="Story", theme="Health", title="Mistake", body="x")
        r = self.remove(pk=p.pk)
        self.assertEqual((r.json()["authorMuted"], Mute.objects.exists()), (False, False))
        p.refresh_from_db()
        self.assertTrue(p.hidden)  # the item still comes down

    def test_an_author_already_muted_is_not_muted_twice(self):
        self.remove("reply")
        self.assertEqual(self.remove().json()["authorMuted"], True)
        self.assertEqual(Mute.objects.filter(member=self.author).count(), 1)

    def test_removing_twice_or_an_unknown_item(self):
        self.remove()
        r = self.remove()
        self.assertEqual((r.status_code, r.json()["error"]), (409, "This item was already removed."))
        self.assertEqual(self.remove(pk=99999).status_code, 404)
        self.assertEqual(self.admin.post(f"{QUEUE}comment/1/remove/", {}, format="json").status_code, 400)
        self.assertEqual(self.remove(note="x" * 201).status_code, 400)

    def test_removal_is_all_or_nothing(self):
        with mock.patch("apps.community.moderation.T.flag_voucher", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.remove()
        self.refresh()
        self.assertEqual((self.post.hidden, Mute.objects.count(), ModerationLog.objects.count()), (False, 0, 0))

    def test_removing_does_not_take_away_their_trust(self):
        self.remove()
        self.assertEqual(T.member_status(self.author), "trusted")  # trust is the admin's separate decision

    def test_only_the_main_admin(self):
        for c in (client_for(self.author.user), client_for(self.desk), APIClient()):
            self.assertIn(c.post(f"{QUEUE}post/{self.post.pk}/remove/", {}, format="json").status_code, (401, 403))
        self.refresh()
        self.assertFalse(self.post.hidden)


class MutedMemberTests(ModBase):
    def setUp(self):
        super().setUp()
        self.admin.post(f"{QUEUE}post/{self.post.pk}/remove/", {}, format="json")
        self.c = client_for(self.author.user)

    def test_a_muted_member_cannot_post_or_reply(self):
        a = self.c.get("/api/v1/community/access/").json()
        self.assertEqual((a["level"], a["canPost"], a["canReply"], a["canReport"]), ("muted", False, False, True))
        self.assertEqual(a["reason"], "You are muted from Jaago Voices. You can still read and report.")
        body = {"kind": "Story", "theme": "Health", "title": "I am back", "excerpt": "x"}
        r = self.c.post("/api/v1/community/posts/", body, format="json")
        self.assertEqual((r.status_code, r.json()["error"]), (403, a["reason"]))
        other = Post.objects.create(author=self.voucher, kind="Story", theme="Health", title="Other", body="x")
        self.assertEqual(self.c.post(f"/api/v1/community/posts/{other.pk}/replies/", {"text": "hi"}, format="json").status_code, 403)

    def test_they_can_still_read_report_and_vote(self):
        other = Post.objects.create(author=self.voucher, kind="Story", theme="Health", title="Other", body="x")
        self.assertEqual(self.c.post(f"/api/v1/community/posts/{other.pk}/vote/", {"value": 1}, format="json").status_code, 200)
        self.assertEqual(self.c.post(REPORTS, {"type": "post", "targetId": other.pk, "reason": SPAM}, format="json").status_code, 201)
        self.assertEqual(self.c.get("/api/v1/community/posts/").status_code, 200)

    def test_the_mute_overrides_every_other_step(self):
        bare = make_member("Bare", college="SOA ITER")  # no disclaimer, no profile
        Mute.objects.create(member=bare)
        self.assertEqual(client_for(bare.user).get("/api/v1/community/access/").json()["level"], "muted")

    def test_an_admin_lifts_the_mute_and_they_can_post_again(self):
        r = self.admin.post(f"{MUTES}{self.author.jaago_id}/lift/")
        self.assertEqual((r.status_code, r.json()["liftedAt"] is not None), (200, True))
        self.assertEqual(self.c.get("/api/v1/community/access/").json()["level"], "trusted")
        body = {"kind": "Story", "theme": "Health", "title": "I am back", "excerpt": "x"}
        self.assertEqual(self.c.post("/api/v1/community/posts/", body, format="json").status_code, 201)
        self.assertEqual(ModerationLog.objects.filter(action="unmute", author=self.author).count(), 1)

    def test_lifting_twice_unknown_or_bad_ids(self):
        self.admin.post(f"{MUTES}{self.author.jaago_id}/lift/")
        self.assertEqual(self.admin.post(f"{MUTES}{self.author.jaago_id}/lift/").status_code, 409)
        self.assertEqual(self.admin.post(MUTES + "JG-2026-9999/lift/").status_code, 404)
        self.assertEqual(self.admin.post(MUTES + "hello/lift/").status_code, 400)

    def test_the_mute_list(self):
        rows = self.admin.get(MUTES).json()["results"]
        self.assertEqual([(r["jaagoId"], r["name"], r["liftedAt"]) for r in rows], [(self.author.jaago_id, "Author Rout", None)])
        self.admin.post(f"{MUTES}{self.author.jaago_id}/lift/")
        self.assertEqual(self.admin.get(MUTES).json()["results"], [])
        self.assertEqual(len(self.admin.get(MUTES + "?all=1").json()["results"]), 1)  # history is kept

    def test_one_active_mute_per_member_in_the_database(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Mute.objects.create(member=self.author)

    def test_only_the_main_admin_may_lift_a_mute(self):
        for c in (self.c, client_for(self.desk), APIClient()):
            self.assertIn(c.post(f"{MUTES}{self.author.jaago_id}/lift/").status_code, (401, 403))
        self.assertEqual(self.c.get("/api/v1/community/access/").json()["level"], "muted")


class LogTests(ModBase):
    def test_the_log_records_each_step_newest_first_and_is_read_only(self):
        for c in self.reporters(3):
            self.send(c)                                            # auto_hold
        self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")        # keep
        self.admin.post(f"{QUEUE}reply/{self.reply.pk}/remove/", {"note": "Rude"}, format="json")  # remove
        self.admin.post(f"{MUTES}{self.author.jaago_id}/lift/")    # unmute
        rows = self.admin.get(LOG).json()["results"]
        self.assertEqual([r["action"] for r in rows], ["unmute", "remove", "keep", "auto_hold"])
        self.assertEqual((rows[1]["type"], rows[1]["author"], rows[1]["voucher"], rows[1]["note"], rows[1]["by"]),
                         ("reply", self.author.jaago_id, self.voucher.jaago_id, "Rude", "Main admin"))
        self.assertEqual((rows[3]["by"], rows[3]["note"]), ("system", "3 reports"))
        for method in ("post", "put", "patch", "delete"):
            self.assertEqual(getattr(self.admin, method)(LOG, {}, format="json").status_code, 405)


# ----------------------------------------------------------------------------- the AI score

class AiScoreTests(ModBase):
    def test_a_moderate_score_puts_the_item_in_the_queue_without_holding_it(self):
        M.apply_ai_score("post", self.post.pk, 0.75)
        row = self.queue()["results"][0]
        self.assertEqual((row["reports"], row["score"], row["held"], row["flagReason"]), (0, 0.75, False, "AI: toxicity"))
        self.assertIn("A post", self.feed_titles())

    def test_a_very_high_score_holds_it(self):
        M.apply_ai_score("reply", self.reply.pk, 0.94)
        self.refresh()
        self.assertEqual((self.reply.hidden, self.post.replies_count), (True, 0))
        self.assertTrue(self.reply.hidden_reason.startswith("Held for review (AI score 0.94)"))
        self.assertEqual(ModerationLog.objects.get().action, "ai_hold")

    def test_members_reports_rank_above_a_lone_ai_flag(self):
        other = Post.objects.create(author=self.author, kind="Story", theme="Health", title="AI only", body="x")
        M.apply_ai_score("post", other.pk, 0.8)
        self.send(self.reporters(1)[0])
        self.assertEqual([r["content"].split(" — ")[0] for r in self.queue()["results"]], ["A post", "AI only"])

    def test_the_ai_and_the_members_combine_in_one_row(self):
        M.apply_ai_score("post", self.post.pk, 0.7)
        self.send(self.reporters(1)[0])
        row = self.queue()["results"][0]
        self.assertEqual((row["reports"], row["score"]), (1, 0.7))
        self.assertEqual(len(self.queue()["results"]), 1)

    def test_a_new_score_updates_the_old_one_and_a_reviewed_item_is_left_alone(self):
        M.apply_ai_score("post", self.post.pk, 0.6)
        M.apply_ai_score("post", self.post.pk, 0.8)
        self.assertEqual(Report.objects.filter(source="ai").count(), 1)
        self.assertEqual(self.queue()["results"][0]["score"], 0.8)
        self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")
        M.apply_ai_score("post", self.post.pk, 0.99)  # already reviewed by an admin: not re-flagged
        self.refresh()
        self.assertEqual((self.queue()["results"], self.post.hidden), ([], False))

    def test_the_main_admins_posts_are_never_held_by_the_ai(self):
        poster = self.make_admin_poster()
        p = Post.objects.create(author=poster, kind="Story", theme="Health", title="Announcement", body="x")
        M.apply_ai_score("post", p.pk, 0.99)
        p.refresh_from_db()
        self.assertFalse(p.hidden)

    def test_bad_scores_and_missing_items(self):
        for bad in (-0.1, 1.1):
            with self.assertRaises(M.ModerationError):
                M.apply_ai_score("post", self.post.pk, bad)
        self.assertIsNone(M.apply_ai_score("post", 99999, 0.5))

    def test_ai_flags_are_not_member_reports(self):
        M.apply_ai_score("post", self.post.pk, 0.8)
        for c in self.reporters(2):
            self.send(c)
        self.refresh()
        self.assertFalse(self.post.hidden)  # 2 members + the AI is still not 3 members


class MyStateReportedTests(ModBase):
    def test_my_state_lists_what_i_reported_so_the_screen_can_say_so(self):
        c = self.reporters(1)[0]
        self.send(c)
        self.send(c, "reply")
        reported = c.get(STATE).json()["reported"]
        self.assertEqual(set(reported), {f"post:{self.post.pk}", f"reply:{self.reply.pk}"})
        self.assertEqual(self.reporters(1)[0].get(STATE).json()["reported"], [])  # not shared
