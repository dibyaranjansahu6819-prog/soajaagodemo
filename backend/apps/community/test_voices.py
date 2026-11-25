from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.testing import client_for, make_admin, make_member

from . import trust as T
from . import voices as V
from .models import DailyUsage, Draft, Post, PostVote, Reply, ReplyLike, SavedPost
from .test_access import AccessBase

POSTS, HIGHLIGHTS, SAVED, DRAFTS, STATE = (f"/api/v1/community/{p}/" for p in ("posts", "highlights", "saved", "drafts", "me/state"))
post_url = lambda pk, tail="": f"/api/v1/community/posts/{pk}/{tail}"  # noqa: E731
BODY = {"kind": "Idea Pitch", "theme": "Education", "title": "Free coding bootcamp for kids", "excerpt": "Weekend Scratch sessions in Khandagiri."}


class VoicesBase(AccessBase):
    def setUp(self):
        super().setUp()
        self.asha = self.trusted("Asha Rout", semester=3)
        self.c = client_for(self.asha.user)

    def make_post(self, author=None, title=None, hours_ago=0, **kw):
        kw.setdefault("kind", "Discussion")
        kw.setdefault("theme", "Education")
        p = Post.objects.create(author=author or self.asha, title=title or f"Post {Post.objects.count()}", body=kw.pop("body", "Some details"), **kw)
        if hours_ago:
            Post.objects.filter(pk=p.pk).update(created_at=timezone.now() - timedelta(hours=hours_ago))
        return Post.objects.get(pk=p.pk)

    def publish(self, client=None, **over):
        return (client or self.c).post(POSTS, {**BODY, **over}, format="json")

    def feed(self, **params):
        return APIClient().get(POSTS + ("?" + "&".join(f"{k}={v}" for k, v in params.items()) if params else "")).json()

    def titles(self, **params):
        return [p["title"] for p in self.feed(**params)["results"]]


# ----------------------------------------------------------------------------- publishing

class PublishTests(VoicesBase):
    def test_a_trusted_member_posts(self):
        r = self.publish()
        self.assertEqual(r.status_code, 201)
        p = r.json()["post"]
        self.assertEqual((p["kind"], p["theme"], p["title"], p["excerpt"], p["author"], p["upvotes"], p["replies"], p["views"], p["shares"], p["resolved"]),
                         ("Idea Pitch", "Education", "Free coding bootcamp for kids", "Weekend Scratch sessions in Khandagiri.", "Asha Rout", 1, 0, 0, 0, False))
        self.assertEqual((p["badge"], p["org"], p["avatar"]), ("Sapling", "SOA ITER", "/media/avatars/me.jpg"))  # semester 3, never claimed by the client
        self.assertEqual(set(p), {"id", "kind", "theme", "title", "excerpt", "author", "avatar", "org", "badge", "upvotes", "replies",
                                  "views", "shares", "hoursAgo", "createdAt", "resolved"})
        self.assertEqual((r.json()["access"]["usage"], r.json()["access"]["postsLeft"]), ({"posts": 1, "replies": 0}, 2))

    def test_the_authors_own_up_vote_is_recorded(self):
        pid = self.publish().json()["post"]["id"]
        self.assertEqual(PostVote.objects.get(post_id=pid).value, 1)
        self.assertEqual(Post.objects.get(pk=pid).score, 1)

    def test_three_posts_a_day(self):
        for i in range(3):
            self.assertEqual(self.publish(title=f"Post number {i}").status_code, 201)
        r = self.publish(title="One too many")
        self.assertEqual((r.status_code, r.json()["error"]), (429, "Daily limit reached — 3 posts per day. It resets at midnight."))
        self.assertEqual(Post.objects.count(), 3)

    def test_the_main_admin_gets_ten(self):
        admin = client_for(self.make_admin_poster().user)
        codes = [self.publish(admin, title=f"Announcement {i}").status_code for i in range(11)]
        self.assertEqual(codes, [201] * 10 + [429])

    def test_the_post_is_created_and_the_slot_taken_together_or_not_at_all(self):
        with mock.patch("apps.community.voices.PostVote.objects.create", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.publish()
        self.assertEqual((Post.objects.count(), DailyUsage.objects.filter(posts__gt=0).count()), (0, 0))  # nothing half-done

    def test_every_level_that_cannot_post_is_told_why(self):
        cases = {
            "not-soa": self.student("Local", member_type="local"),
            "needs-disclaimer": self.student("NoDisclaimer"),
            "pending": self.student("Pending"),
        }
        cases["needs-profile"] = make_member("NoProfile", college="SOA ITER")
        self.agree(cases["needs-profile"])
        self.agree(cases["pending"])
        revoked = self.trusted("Revoked")
        T.revoke(self.admin_user, revoked)
        cases["revoked"] = revoked
        for level, m in cases.items():
            r = self.publish(client_for(m.user))
            self.assertEqual(r.status_code, 403, level)
            self.assertEqual(r.json()["error"], A_DENIED[level], level)
        self.assertEqual(Post.objects.count(), 0)

    def test_visitors_and_local_admins_cannot_post(self):
        self.assertIn(self.publish(APIClient()).status_code, (401, 403))
        self.assertEqual(self.publish(client_for(self.desk)).status_code, 403)
        self.assertEqual(self.publish(client_for(self.admin_user)).status_code, 403)  # the main admin has no member profile here

    def test_validation(self):
        for over in (dict(kind="Rant"), dict(theme="Sports"), dict(title=""), dict(title="Hi"), dict(title="x" * 121), dict(excerpt="x" * 601),
                     dict(kind=None), dict(title=None)):
            self.assertEqual(self.publish(**over).status_code, 400, over)
        self.assertEqual(Post.objects.count(), 0)
        self.assertEqual(DailyUsage.objects.filter(posts__gt=0).count(), 0)  # a refused post costs nothing

    def test_the_limits_of_length_are_allowed(self):
        self.assertEqual(self.publish(title="x" * 120, excerpt="y" * 600).status_code, 201)

    def test_html_is_refused_but_a_lone_less_than_sign_is_fine(self):
        for bad in ("<script>alert(1)</script>", "Hello <b>world</b>", "<img src=x onerror=alert(1)>", "text </div> more", "<!-- hi -->"):
            self.assertEqual(self.publish(title="A fine title", excerpt=bad).status_code, 400, bad)
            self.assertEqual(self.publish(title=bad if len(bad) > 3 else "A fine title").status_code, 400, bad)
        ok = self.publish(title="Is 3 < 5 true?", excerpt="a < b and c > d, 5 < 6")
        self.assertEqual(ok.status_code, 201)
        self.assertEqual(ok.json()["post"]["excerpt"], "a < b and c > d, 5 < 6")

    def test_control_characters_and_titles_with_line_breaks_are_refused(self):
        self.assertEqual(self.publish(title="Line\nbreak title").status_code, 400)
        self.assertEqual(self.publish(title="Bell\x07 title").status_code, 400)
        self.assertEqual(self.publish(excerpt="Null\x00byte").status_code, 400)
        self.assertEqual(self.publish(excerpt="Two\nlines\tand a tab").status_code, 201)  # a body may have both

    def test_text_is_trimmed_and_an_empty_body_gets_the_composers_default(self):
        p = self.publish(title="   Spaced title   ", excerpt="   ").json()["post"]
        self.assertEqual((p["title"], p["excerpt"]), ("Spaced title", "No details yet — reply to help shape this idea."))

    def test_the_same_title_twice_in_a_day_is_refused_and_costs_no_slot(self):
        self.publish(title="Plantation drive plan")
        r = self.publish(title="PLANTATION DRIVE PLAN")
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already posted this today."))
        self.assertEqual(DailyUsage.objects.get().posts, 1)
        Post.objects.update(created_at=timezone.now() - timedelta(days=2))
        self.assertEqual(self.publish(title="Plantation drive plan").status_code, 201)  # old enough now

    def test_the_client_cannot_set_counts_author_or_hidden(self):
        p = self.publish(upvotes=999, views=999, hidden=True, score=999, author=1, replies=5).json()["post"]
        row = Post.objects.get(pk=p["id"])
        self.assertEqual((row.score, row.views, row.hidden, row.author, row.replies_count), (1, 0, False, self.asha, 0))

    def test_publishing_a_draft_removes_only_my_draft(self):
        mine = Draft.objects.create(member=self.asha, kind="Idea Pitch", theme="Health", title="My draft")
        other = Draft.objects.create(member=self.trusted("Other"), kind="Idea Pitch", theme="Health", title="Not mine")
        self.publish(draftId=other.pk)
        self.assertTrue(Draft.objects.filter(pk=other.pk).exists())  # somebody else's draft is safe
        self.publish(title="Another title", draftId=mine.pk)
        self.assertFalse(Draft.objects.filter(pk=mine.pk).exists())

    def test_publishing_is_audited(self):
        with mock.patch("apps.community.voices.audit") as audit:
            pid = self.publish().json()["post"]["id"]
        audit.assert_called_once_with(self.asha.user, "voices.post", f"post={pid}")

    def test_posting_is_rate_limited(self):
        codes = [self.c.post(POSTS, {}, format="json").status_code for _ in range(62)]
        self.assertIn(429, codes[60:])


# ----------------------------------------------------------------------------- reading the feed

class FeedTests(VoicesBase):
    def test_anyone_can_read_and_it_can_be_cached(self):
        self.make_post(title="Hello")
        r = APIClient().get(POSTS)
        self.assertEqual(r.status_code, 200)
        self.assertIn("max-age=15", r["Cache-Control"])
        self.assertIn("public", r["Cache-Control"])
        self.assertEqual(r.json()["count"], 1)
        self.assertEqual(r.json(), client_for(self.asha.user).get(POSTS).json())  # the same for a member and a visitor

    def test_hidden_posts_are_never_shown(self):
        self.make_post(title="Fine")
        h = self.make_post(title="Held back", hidden=True)
        for sort in ("trending", "latest", "popular", "viewed"):
            self.assertEqual(self.titles(sort=sort), ["Fine"], sort)
        self.assertEqual(APIClient().get(post_url(h.pk)).status_code, 404)
        self.assertEqual(APIClient().get(post_url(h.pk, "replies/")).status_code, 404)

    def test_latest_popular_and_viewed(self):
        a = self.make_post(title="Old but loved", hours_ago=50, score=40, views=5)
        b = self.make_post(title="New", hours_ago=1, score=2, views=90)
        c = self.make_post(title="Middle", hours_ago=10, score=10, views=30)
        self.assertEqual(self.titles(sort="latest"), ["New", "Middle", "Old but loved"])
        self.assertEqual(self.titles(sort="popular"), ["Old but loved", "Middle", "New"])
        self.assertEqual(self.titles(sort="viewed"), ["New", "Middle", "Old but loved"])
        self.assertEqual((a.pk, b.pk, c.pk) != (0, 0, 0), True)

    def test_trending_uses_the_frontends_formula(self):
        # upvotes / (hours + 2) ** 0.6
        self.make_post(title="Fresh and small", hours_ago=0, score=5)      # 5 / 2**0.6 = 3.30
        self.make_post(title="Day old and big", hours_ago=24, score=30)    # 30 / 26**0.6 = 4.23
        self.make_post(title="Old and big", hours_ago=240, score=30)       # 30 / 242**0.6 = 1.12
        self.make_post(title="Disliked", hours_ago=1, score=-4)
        self.assertEqual(self.titles(sort="trending"), ["Day old and big", "Fresh and small", "Old and big", "Disliked"])

    def test_trending_is_the_default_and_looks_back_thirty_days(self):
        self.make_post(title="Recent", hours_ago=5, score=1)
        self.make_post(title="Ancient", hours_ago=24 * 40, score=500)
        self.assertEqual(self.titles(), ["Recent"])
        self.assertEqual(self.titles(sort="latest"), ["Recent", "Ancient"])  # the other sorts still reach it

    def test_trending_is_cached_for_a_minute(self):
        self.make_post(title="One", score=1)
        self.assertEqual(self.titles(), ["One"])
        self.make_post(title="Two", score=9)
        self.assertEqual(self.titles(), ["One"])  # the cached ranking
        cache.clear()
        self.assertEqual(self.titles(), ["Two", "One"])

    def test_filters(self):
        self.make_post(title="Trees", theme="Environment", kind="Idea Pitch")
        self.make_post(title="Books", theme="Education", kind="Question")
        self.make_post(title="Clinic", theme="Health", kind="Question")
        self.assertEqual(self.titles(sort="latest", theme="Environment"), ["Trees"])
        self.assertEqual(self.titles(sort="latest", theme="all"), ["Clinic", "Books", "Trees"])
        self.assertEqual(self.titles(sort="latest", kind="Question"), ["Clinic", "Books"])
        self.assertEqual(self.titles(sort="latest", theme="Health", kind="Question"), ["Clinic"])
        self.assertEqual(self.titles(sort="trending", theme="Education"), ["Books"])

    def test_search_in_title_body_and_author(self):
        self.make_post(title="Plantation plan", body="Saplings for Chandaka")
        self.make_post(title="Other", body="We need chandaka maps")
        bikram = self.trusted("Bikram Das")
        self.make_post(author=bikram, title="By Bikram", body="nothing")
        self.assertEqual(set(self.titles(sort="latest", q="plantation")), {"Plantation plan"})
        self.assertEqual(set(self.titles(sort="latest", q="CHANDAKA")), {"Plantation plan", "Other"})
        self.assertEqual(self.titles(sort="latest", q="bikram"), ["By Bikram"])
        self.assertEqual(self.titles(sort="trending", q="plantation"), ["Plantation plan"])
        self.assertEqual(self.titles(sort="latest", q="zzz"), [])

    def test_bad_parameters(self):
        for params in (dict(sort="best"), dict(theme="Sports"), dict(kind="Rant")):
            self.assertEqual(APIClient().get(POSTS + "?" + "&".join(f"{k}={v}" for k, v in params.items())).status_code, 400, params)

    def test_pagination_for_every_sort(self):
        for i in range(25):
            self.make_post(title=f"P{i:02d}", hours_ago=i, score=i)
        for sort in ("trending", "latest", "popular", "viewed"):
            d = self.feed(sort=sort, limit=10)
            self.assertEqual((len(d["results"]), d["count"]), (10, 25), sort)
            self.assertIsNotNone(d["next"])
            self.assertEqual(len(self.feed(sort=sort, limit=10, offset=20)["results"]), 5, sort)
        self.assertEqual(len(self.feed(limit=100000)["results"]), 25)
        for i in range(40):
            self.make_post(title=f"Q{i:02d}")
        self.assertEqual(len(self.feed(sort="latest", limit=100000)["results"]), 50)  # capped

    def test_the_feed_uses_few_queries(self):
        for i in range(5):
            self.make_post(title=f"Q{i}")
        with self.assertNumQueries(2):  # the count and the page (authors are joined in)
            APIClient().get(POSTS + "?sort=latest")
        cache.clear()
        with self.assertNumQueries(2):  # the pool of recent posts, then the page by id
            APIClient().get(POSTS)

    def test_a_card_shows_the_authors_badge_and_org(self):
        local = make_member("Local Person", member_type="local", college="", semester=1)
        self.make_post(author=local, title="From a local")
        admin = self.make_admin_poster("The Admin")
        self.make_post(author=admin, title="From admin")
        cards = {p["title"]: p for p in self.feed(sort="latest")["results"]}
        self.assertEqual((cards["From a local"]["org"], cards["From a local"]["badge"]), ("Local resident", "Seedling"))
        self.assertEqual((cards["From admin"]["badge"], cards["From admin"]["org"]), ("Admin", "SOA JAAGO core"))

    def test_hours_ago(self):
        self.make_post(title="Old", hours_ago=30)
        self.assertAlmostEqual(self.feed(sort="latest")["results"][0]["hoursAgo"], 30.0, delta=0.2)

    def test_nothing_private_about_authors_is_exposed(self):
        self.make_post(title="Mine")
        text = str(self.feed(sort="latest"))
        for secret in (self.asha.reg_no, self.asha.mobile, self.asha.jaago_id, "email", "reg_no"):
            self.assertNotIn(secret, text)

    def test_post_detail(self):
        p = self.make_post(title="Detail")
        d = APIClient().get(post_url(p.pk)).json()
        self.assertEqual((d["id"], d["title"]), (p.pk, "Detail"))
        self.assertEqual(APIClient().get(post_url(99999)).status_code, 404)


class HighlightsTests(VoicesBase):
    def test_spotlight_is_the_weeks_top_three(self):
        self.make_post(title="Third", hours_ago=5, score=5)
        self.make_post(title="First", hours_ago=30, score=50)
        self.make_post(title="Second", hours_ago=60, score=20)
        self.make_post(title="Fourth", hours_ago=1, score=1)
        self.make_post(title="Last month's star", hours_ago=24 * 10, score=999)
        h = APIClient().get(HIGHLIGHTS).json()
        self.assertEqual([p["title"] for p in h["spotlight"]], ["First", "Second", "Third"])

    def test_idea_of_the_week(self):
        self.make_post(title="A discussion", score=100, kind="Discussion")
        self.make_post(title="Small idea", score=3, kind="Idea Pitch")
        self.make_post(title="Big idea", score=30, kind="Idea Pitch")
        self.make_post(title="Old idea", score=500, kind="Idea Pitch", hours_ago=24 * 9)
        self.assertEqual(APIClient().get(HIGHLIGHTS).json()["ideaOfWeek"]["title"], "Big idea")

    def test_empty_week(self):
        self.assertEqual(APIClient().get(HIGHLIGHTS).json(), {"spotlight": [], "ideaOfWeek": None})

    def test_hidden_posts_never_make_the_spotlight(self):
        self.make_post(title="Hidden star", score=500, hidden=True)
        self.assertEqual(APIClient().get(HIGHLIGHTS).json()["spotlight"], [])


class ViewCountTests(VoicesBase):
    def test_a_reader_counts_once_an_hour(self):
        p = self.make_post()
        anon = APIClient()
        self.assertTrue(anon.post(post_url(p.pk, "view/")).json()["counted"])
        self.assertFalse(anon.post(post_url(p.pk, "view/")).json()["counted"])  # a refresh loop cannot inflate it
        self.assertEqual(Post.objects.get(pk=p.pk).views, 1)

    def test_another_reader_counts(self):
        p = self.make_post()
        APIClient().post(post_url(p.pk, "view/"))
        APIClient(REMOTE_ADDR="10.0.0.9").post(post_url(p.pk, "view/"))
        self.assertEqual(Post.objects.get(pk=p.pk).views, 2)

    def test_hidden_or_missing_posts(self):
        self.assertEqual(APIClient().post(post_url(99999, "view/")).status_code, 404)
        h = self.make_post(hidden=True)
        self.assertEqual(APIClient().post(post_url(h.pk, "view/")).status_code, 404)


# ----------------------------------------------------------------------------- replies

class ReplyTests(VoicesBase):
    def setUp(self):
        super().setUp()
        self.post = self.make_post(title="Question")

    def reply(self, client=None, post=None, **body):
        return (client or self.c).post(post_url((post or self.post).pk, "replies/"), {"text": "Good point!", **body}, format="json")

    def thread(self, post=None):
        return APIClient().get(post_url((post or self.post).pk, "replies/")).json()

    def test_a_trusted_member_replies(self):
        r = self.reply()
        self.assertEqual(r.status_code, 201)
        rep = r.json()["reply"]
        self.assertEqual((rep["text"], rep["parentId"], rep["author"], rep["likes"], rep["children"]), ("Good point!", None, "Asha Rout", 0, []))
        self.assertEqual(set(rep), {"id", "parentId", "text", "author", "avatar", "org", "badge", "likes", "hoursAgo", "createdAt", "children"})
        self.assertEqual(Post.objects.get(pk=self.post.pk).replies_count, 1)
        self.assertEqual(r.json()["access"]["usage"]["replies"], 1)

    def test_replies_nest_like_the_frontends_thread(self):
        a = self.reply(text="First").json()["reply"]["id"]
        b = self.reply(text="Answer to first", parentId=a).json()["reply"]["id"]
        self.reply(text="Deeper", parentId=b)
        self.reply(text="Second top-level")
        t = self.thread()
        self.assertEqual(t["total"], 4)
        self.assertEqual([r["text"] for r in t["replies"]], ["First", "Second top-level"])
        first = t["replies"][0]
        self.assertEqual([c["text"] for c in first["children"]], ["Answer to first"])
        self.assertEqual(first["children"][0]["children"][0]["text"], "Deeper")

    def test_twenty_replies_a_day(self):
        codes = [self.reply(text=f"Reply {i}").status_code for i in range(21)]
        self.assertEqual(codes, [201] * 20 + [429])
        self.assertEqual(self.reply(text="again").json()["error"], "Daily limit reached — 20 replies per day. It resets at midnight.")

    def test_a_hundred_for_the_main_admin(self):
        poster = self.make_admin_poster()
        admin = client_for(poster.user)
        DailyUsage.objects.create(member=poster, day=timezone.localdate(), replies=99)  # 99 used today already
        self.assertEqual(self.reply(admin, text="The hundredth").status_code, 201)
        r = self.reply(admin, text="The hundred and first")
        self.assertEqual((r.status_code, r.json()["error"]), (429, "Daily limit reached — 100 replies per day. It resets at midnight."))

    def test_even_an_admin_cannot_write_faster_than_sixty_a_minute(self):
        admin = client_for(self.make_admin_poster().user)
        codes = [self.reply(admin, text=f"A{i}").status_code for i in range(62)]
        self.assertEqual(codes[:60], [201] * 60)
        self.assertIn(429, codes[60:])  # the per-minute throttle, separate from the daily limit

    def test_replies_only_from_trusted_members(self):
        pending = self.student("Pending")
        self.agree(pending)
        for who in (client_for(pending.user), client_for(self.student("NoDisclaimer").user), APIClient(), client_for(self.desk)):
            self.assertIn(self.reply(who).status_code, (401, 403))
        self.assertEqual(Reply.objects.count(), 0)

    def test_validation(self):
        for body in (dict(text=""), dict(text="   "), dict(text="x" * 401), dict(text="<script>x</script>"), dict(text="Null\x00"), dict(text=None)):
            self.assertEqual(self.reply(**body).status_code, 400, body)
        self.assertEqual(self.reply(text="x" * 400).status_code, 201)
        self.assertEqual(self.reply(text="5 < 6 is true").status_code, 201)
        self.assertEqual(DailyUsage.objects.get().replies, 2)  # refused replies cost nothing

    def test_the_parent_must_be_on_the_same_visible_post(self):
        other = self.make_post(title="Other post")
        foreign = Reply.objects.create(post=other, author=self.asha, body="elsewhere")
        self.assertEqual(self.reply(parentId=foreign.pk).status_code, 404)
        self.assertEqual(self.reply(parentId=99999).status_code, 404)
        gone = Reply.objects.create(post=self.post, author=self.asha, body="hidden one", hidden=True)
        self.assertEqual(self.reply(parentId=gone.pk).status_code, 404)
        self.assertEqual(Reply.objects.filter(body="Good point!").count(), 0)

    def test_replies_stop_at_eight_levels(self):
        parent = None
        for level in range(V.MAX_REPLY_DEPTH + 1):  # depths 0 to 8
            r = self.reply(text=f"Level {level}", **({"parentId": parent} if parent else {}))
            self.assertEqual(r.status_code, 201, level)
            parent = r.json()["reply"]["id"]
        r = self.reply(text="Too deep", parentId=parent)
        self.assertEqual((r.status_code, r.json()["error"]), (400, "Replies can only go 8 levels deep."))

    def test_unknown_and_hidden_posts(self):
        self.assertEqual(self.reply(post=Post(pk=99999)).status_code, 404)
        h = self.make_post(title="Held", hidden=True)
        self.assertEqual(self.reply(post=h).status_code, 404)

    def test_a_failed_reply_gives_the_slot_back(self):
        with mock.patch("apps.community.voices.Reply.objects.create", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.reply()
        self.assertEqual((Reply.objects.count(), DailyUsage.objects.filter(replies__gt=0).count()), (0, 0))

    def test_a_hidden_reply_takes_its_answers_down_with_it(self):
        a = self.reply(text="Visible").json()["reply"]["id"]
        b = self.reply(text="Will be hidden").json()["reply"]["id"]
        self.reply(text="Answer to hidden", parentId=b)
        Reply.objects.filter(pk=b).update(hidden=True)
        self.assertEqual([r["text"] for r in self.thread()["replies"]], ["Visible"])
        self.assertEqual(a != b, True)

    def test_a_thread_never_sends_more_than_three_hundred(self):
        Reply.objects.bulk_create([Reply(post=self.post, author=self.asha, body=f"r{i}") for i in range(305)])
        Post.objects.filter(pk=self.post.pk).update(replies_count=305)
        t = self.thread()
        self.assertEqual((len(t["replies"]), t["total"]), (300, 305))  # the page can say "5 more replies"

    def test_the_thread_is_public_and_cached_briefly(self):
        self.reply()
        r = APIClient().get(post_url(self.post.pk, "replies/"))
        self.assertEqual(r.status_code, 200)
        self.assertIn("max-age=15", r["Cache-Control"])

    def test_replying_is_audited(self):
        with mock.patch("apps.community.voices.audit") as audit:
            rid = self.reply().json()["reply"]["id"]
        audit.assert_called_once_with(self.asha.user, "voices.reply", f"reply={rid} post={self.post.pk}")


# ----------------------------------------------------------------------------- votes, likes, saves

class VoteTests(VoicesBase):
    def setUp(self):
        super().setUp()
        self.post = self.make_post(title="Votable", score=0)
        self.bikram = self.student("Bikram", college="Utkal University")  # not SOA, not trusted: may still vote
        self.cb = client_for(self.bikram.user)

    def vote(self, client, value, post=None):
        return client.post(post_url((post or self.post).pk, "vote/"), {"value": value}, format="json")

    def test_up_down_and_clear(self):
        self.assertEqual(self.vote(self.cb, 1).json(), {"upvotes": 1, "myVote": 1})
        self.assertEqual(self.vote(self.cb, -1).json(), {"upvotes": -1, "myVote": -1})
        self.assertEqual(self.vote(self.cb, 0).json(), {"upvotes": 0, "myVote": 0})
        self.assertFalse(PostVote.objects.exists())

    def test_voting_twice_the_same_way_changes_nothing(self):
        self.vote(self.cb, 1)
        self.assertEqual(self.vote(self.cb, 1).json()["upvotes"], 1)
        self.assertEqual(self.vote(self.cb, 0).json()["upvotes"], 0)
        self.assertEqual(self.vote(self.cb, 0).json()["upvotes"], 0)  # clearing nothing is fine

    def test_the_score_adds_up_across_members(self):
        voters = [client_for(self.student(f"V{i}").user) for i in range(5)]
        for i, v in enumerate(voters):
            self.vote(v, 1 if i < 4 else -1)
        self.vote(voters[0], -1)  # flips from +1 to -1: a swing of 2
        self.assertEqual(Post.objects.get(pk=self.post.pk).score, 4 - 1 - 2)  # four up, one down, then one swing of 2

    def test_the_counter_always_matches_the_vote_rows(self):
        voters = [client_for(self.student(f"V{i}").user) for i in range(6)]
        for i, v in enumerate(voters):
            self.vote(v, [1, -1, 1][i % 3])
        self.vote(voters[1], 1)
        self.vote(voters[2], 0)
        total = sum(PostVote.objects.filter(post=self.post).values_list("value", flat=True))
        self.assertEqual(Post.objects.get(pk=self.post.pk).score, total)

    def test_any_signed_in_member_may_vote_but_not_visitors_or_local_admins(self):
        self.assertEqual(self.vote(self.cb, 1).status_code, 200)
        self.assertIn(self.vote(APIClient(), 1).status_code, (401, 403))
        self.assertEqual(self.vote(client_for(self.desk), 1).status_code, 403)

    def test_bad_values_and_missing_posts(self):
        for v in (2, -2, "up", None, 1.5):
            self.assertEqual(self.vote(self.cb, v).status_code, 400, v)
        self.assertEqual(self.cb.post(post_url(99999, "vote/"), {"value": 1}, format="json").status_code, 404)
        h = self.make_post(hidden=True)
        self.assertEqual(self.vote(self.cb, 1, h).status_code, 404)
        self.assertEqual(Post.objects.get(pk=self.post.pk).score, 0)

    def test_the_database_allows_one_vote_each_and_only_plus_or_minus_one(self):
        PostVote.objects.create(post=self.post, member=self.bikram, value=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            PostVote.objects.create(post=self.post, member=self.bikram, value=-1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            PostVote.objects.create(post=self.post, member=self.asha, value=5)
        with self.assertRaises(IntegrityError), transaction.atomic():
            PostVote.objects.create(post=self.post, member=self.asha, value=0)


class LikeAndSaveTests(VoicesBase):
    def setUp(self):
        super().setUp()
        self.post = self.make_post(title="Liked post")
        self.reply = Reply.objects.create(post=self.post, author=self.asha, body="Nice")
        self.bikram = self.student("Bikram")
        self.cb = client_for(self.bikram.user)

    def like(self, client, liked, reply=None):
        return client.post(f"/api/v1/community/replies/{(reply or self.reply).pk}/like/", {"liked": liked}, format="json")

    def test_like_and_unlike(self):
        self.assertEqual(self.like(self.cb, True).json(), {"likes": 1, "liked": True})
        self.assertEqual(self.like(self.cb, True).json()["likes"], 1)  # repeating changes nothing
        self.assertEqual(self.like(self.c, True).json()["likes"], 2)
        self.assertEqual(self.like(self.cb, False).json(), {"likes": 1, "liked": False})
        self.assertEqual(self.like(self.cb, False).json()["likes"], 1)
        self.assertEqual(Reply.objects.get(pk=self.reply.pk).likes, ReplyLike.objects.filter(reply=self.reply).count())

    def test_likes_need_a_member_and_a_visible_reply(self):
        self.assertIn(self.like(APIClient(), True).status_code, (401, 403))
        self.assertEqual(self.like(self.cb, "maybe").status_code, 400)
        self.assertEqual(self.cb.post("/api/v1/community/replies/99999/like/", {"liked": True}, format="json").status_code, 404)
        Reply.objects.filter(pk=self.reply.pk).update(hidden=True)
        self.assertEqual(self.like(self.cb, True).status_code, 404)

    def test_save_and_unsave(self):
        s = lambda saved: self.cb.post(post_url(self.post.pk, "save/"), {"saved": saved}, format="json")  # noqa: E731
        self.assertEqual(s(True).json(), {"saved": True})
        self.assertEqual(s(True).status_code, 200)  # again: fine
        self.assertEqual(SavedPost.objects.count(), 1)
        self.assertEqual(self.cb.get(SAVED).json()["count"], 1)
        s(False)
        s(False)
        self.assertEqual(self.cb.get(SAVED).json()["count"], 0)
        self.assertEqual(s("maybe").status_code, 400)

    def test_saved_list_is_mine_newest_first_and_hides_held_posts(self):
        a, b = self.make_post(title="A"), self.make_post(title="B")
        for p in (a, b, self.post):
            self.cb.post(post_url(p.pk, "save/"), {"saved": True}, format="json")
        self.c.post(post_url(a.pk, "save/"), {"saved": True}, format="json")  # someone else's save
        Post.objects.filter(pk=self.post.pk).update(hidden=True)
        self.assertEqual([p["title"] for p in self.cb.get(SAVED).json()["results"]], ["B", "A"])
        self.assertEqual([p["title"] for p in self.c.get(SAVED).json()["results"]], ["A"])

    def test_my_state_for_highlighting_the_feed(self):
        self.cb.post(post_url(self.post.pk, "vote/"), {"value": -1}, format="json")
        self.like(self.cb, True)
        self.cb.post(post_url(self.post.pk, "save/"), {"saved": True}, format="json")
        Draft.objects.create(member=self.bikram, kind="Story", theme="Health", title="d")
        self.assertEqual(self.cb.get(STATE).json(), {"votes": {str(self.post.pk): -1}, "likes": [self.reply.pk], "saved": [self.post.pk],
                                                     "drafts": 1, "reported": []})
        self.assertEqual(self.c.get(STATE).json(), {"votes": {}, "likes": [], "saved": [], "drafts": 0, "reported": []})  # not shared
        self.assertIn(APIClient().get(STATE).status_code, (401, 403))


class DraftTests(VoicesBase):
    def save(self, client=None, **over):
        return (client or self.c).post(DRAFTS, {"kind": "Question", "theme": "Health", "title": "Mobile eye van?", "excerpt": "", **over}, format="json")

    def test_save_list_and_delete_my_drafts(self):
        d = self.save().json()
        self.assertEqual((d["kind"], d["theme"], d["title"], d["excerpt"]), ("Question", "Health", "Mobile eye van?", ""))
        self.assertEqual([x["title"] for x in self.c.get(DRAFTS).json()["drafts"]], ["Mobile eye van?"])
        self.assertEqual(self.c.delete(f"{DRAFTS}{d['id']}/").status_code, 204)
        self.assertEqual(self.c.get(DRAFTS).json()["drafts"], [])
        self.assertEqual(self.c.delete(f"{DRAFTS}{d['id']}/").status_code, 404)

    def test_drafts_are_private(self):
        d = self.save().json()
        other = client_for(self.student("Other").user)
        self.assertEqual(other.get(DRAFTS).json()["drafts"], [])
        self.assertEqual(other.delete(f"{DRAFTS}{d['id']}/").status_code, 404)
        self.assertTrue(Draft.objects.filter(pk=d["id"]).exists())

    def test_a_draft_needs_no_trust_and_costs_no_slot(self):
        pending = client_for(self.student("Pending").user)
        self.assertEqual(self.save(pending).status_code, 201)
        self.assertFalse(DailyUsage.objects.exists())

    def test_validation_and_the_cap(self):
        for over in (dict(title=""), dict(title="x" * 121), dict(kind="Rant"), dict(excerpt="x" * 601), dict(title="<b>x</b>")):
            self.assertEqual(self.save(**over).status_code, 400, over)
        for i in range(V.MAX_DRAFTS):
            self.assertEqual(self.save(title=f"Draft {i}").status_code, 201)
        self.assertEqual(self.save(title="One more").status_code, 409)
        self.assertEqual(Draft.objects.count(), V.MAX_DRAFTS)

    def test_only_members(self):
        self.assertIn(APIClient().get(DRAFTS).status_code, (401, 403))
        self.assertEqual(client_for(self.desk).get(DRAFTS).status_code, 403)


A_DENIED = {
    "not-soa": "Posting and replying are for SOA students in the JAAGO club. You can still read and report.",
    "needs-disclaimer": "Read and accept the Voices disclaimer first.",
    "needs-profile": "Finish your profile first: add your SOA registration number, phone number and a profile photo.",
    "pending": "Finish the steps in \"Unlock posting\" at the top of Voices.",
    "revoked": "Your Voices access was removed. You can still read and report.",
}
