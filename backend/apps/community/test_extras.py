from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.testing import client_for, make_member, make_trusted

from . import trust as T
from .models import DailyUsage, Mute, Post, Reply
from .test_access import AccessBase

PEOPLE, NEW, PULSE = "/api/v1/community/people/", "/api/v1/community/posts/new/", "/api/v1/community/pulse/"


class Base(AccessBase):
    def setUp(self):
        super().setUp()
        self.me = self.student("Viewer")
        self.agree(self.me)
        self.c = client_for(self.me.user)

    def post(self, title, author=None, hours_ago=0, **kw):
        kw.setdefault("kind", "Discussion")
        kw.setdefault("theme", "Education")
        p = Post.objects.create(author=author or self.me, title=title, body="x", **kw)
        if hours_ago:
            Post.objects.filter(pk=p.pk).update(created_at=timezone.now() - timedelta(hours=hours_ago))
        return p


# ----------------------------------------------------------------------------- people directory

class PeopleTests(Base):
    def names(self, client=None, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return [p["name"] for p in (client or self.c).get(f"{PEOPLE}?{qs}").json()["results"]]

    def test_only_members_who_may_post_are_listed_sorted_by_name(self):
        self.trusted("Zara Das")
        self.trusted("Anil Rout")
        vouched = self.student("Meera Pati")
        self.agree(vouched)
        make_trusted(vouched, self.trusted("Founder Fay").user, "Same branch; ran the class together")
        self.verify(vouched, 2)
        self.assertEqual(self.names(), ["Anil Rout", "Founder Fay", "Meera Pati", "Zara Das"])

    def test_everyone_else_is_left_out(self):
        self.trusted("Listed")
        waiting = self.student("Pending vouch")
        self.agree(waiting)
        make_trusted(waiting, self.trusted("Voucher").user, "Same branch; ran the class together")  # only 0 activities
        revoked = self.trusted("Revoked")
        T.revoke(self.admin_user, revoked)
        muted = self.trusted("Muted")
        Mute.objects.create(member=muted)
        no_disclaimer = self.student("No disclaimer")
        make_trusted(no_disclaimer, self.admin_user, "Founding member")
        self.student("Never vouched")
        self.assertEqual(self.names(), ["Listed", "Voucher"])

    def test_a_lifted_mute_brings_them_back(self):
        m = self.trusted("Muted then freed")
        Mute.objects.create(member=m)
        self.assertNotIn("Muted then freed", self.names())
        Mute.objects.filter(member=m).update(lifted_at=timezone.now())
        self.assertIn("Muted then freed", self.names())

    def test_what_a_card_shows_and_nothing_more(self):
        m = self.trusted("Asha Rout", semester=3, college="SOA ITER", reg_no="2241016123", mobile="9876543210")
        row = next(p for p in self.c.get(PEOPLE).json()["results"] if p["name"] == "Asha Rout")
        self.assertEqual(row, {"id": m.pk, "name": "Asha Rout", "avatar": "/media/avatars/me.jpg", "org": "SOA ITER", "badge": "Sapling"})
        text = str(self.c.get(PEOPLE).json())
        for secret in (m.jaago_id, "2241016123", "9876543210", "reg_no", "mobile", "email"):
            self.assertNotIn(secret, text)

    def test_search_by_name_or_college(self):
        self.trusted("Asha Rout", college="SOA ITER")
        self.trusted("Bikram Das", college="SOA IMS")
        self.assertEqual(self.names(q="asha"), ["Asha Rout"])
        self.assertEqual(self.names(q="ims"), ["Bikram Das"])
        self.assertEqual(self.names(q="nobody"), [])

    def test_pagination(self):
        for i in range(7):
            self.trusted(f"Person {i}")
        d = self.c.get(PEOPLE + "?limit=3").json()
        self.assertEqual((len(d["results"]), d["count"]), (3, 7))
        self.assertEqual(len(self.c.get(PEOPLE + "?limit=100000").json()["results"]), 7)

    def test_it_uses_few_queries(self):
        for i in range(5):
            self.trusted(f"Person {i}")
        with self.assertNumQueries(2):  # the count and the page
            self.c.get(PEOPLE)

    def test_signed_in_members_only(self):
        self.trusted("Listed")
        self.assertIn(APIClient().get(PEOPLE).status_code, (401, 403))
        self.assertEqual(client_for(self.desk).get(PEOPLE).status_code, 403)


# ----------------------------------------------------------------------------- the "new posts" pill

class NewPostsTests(Base):
    def new(self, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return APIClient().get(f"{NEW}?{qs}")

    def test_only_posts_newer_than_the_one_i_have_newest_first(self):
        old = self.post("Old")
        a, b = self.post("Newer"), self.post("Newest")
        d = self.new(after=old.pk).json()
        self.assertEqual((d["count"], d["more"], [p["title"] for p in d["posts"]]), (2, False, ["Newest", "Newer"]))
        self.assertEqual(self.new(after=b.pk).json(), {"count": 0, "more": False, "posts": []})
        self.assertEqual(a.pk < b.pk, True)

    def test_after_zero_returns_everything_up_to_the_limit(self):
        self.post("One")
        self.assertEqual(self.new(after=0).json()["count"], 1)

    def test_the_pill_carries_cards_with_the_authors_photo(self):
        base = self.post("Base")
        self.post("Fresh")
        card = self.new(after=base.pk).json()["posts"][0]
        self.assertEqual((card["title"], card["author"], card["avatar"]), ("Fresh", "Viewer", "/media/avatars/me.jpg"))
        self.assertEqual(set(card), {"id", "kind", "theme", "title", "excerpt", "author", "avatar", "org", "badge", "upvotes", "replies",
                                     "views", "shares", "hoursAgo", "createdAt", "resolved"})

    def test_held_back_posts_never_appear(self):
        base = self.post("Base")
        self.post("Held", hidden=True)
        self.assertEqual(self.new(after=base.pk).json()["count"], 0)

    def test_filters_match_the_feed(self):
        base = self.post("Base")
        self.post("Trees", theme="Environment", kind="Idea Pitch")
        self.post("Books", theme="Education", kind="Question")
        self.assertEqual([p["title"] for p in self.new(after=base.pk, theme="Environment").json()["posts"]], ["Trees"])
        self.assertEqual([p["title"] for p in self.new(after=base.pk, kind="Question").json()["posts"]], ["Books"])
        self.assertEqual(self.new(after=base.pk, theme="all").json()["count"], 2)

    def test_a_big_burst_is_counted_up_to_a_hundred_and_shows_twenty(self):
        base = self.post("Base")
        Post.objects.bulk_create([Post(author=self.me, kind="Story", theme="Health", title=f"B{i}", body="x") for i in range(105)])
        d = self.new(after=base.pk).json()
        self.assertEqual((d["count"], d["more"], len(d["posts"])), (100, True, 20))

    def test_bad_input(self):
        for params in ({}, {"after": "abc"}, {"after": "-1"}, {"after": "1.5"}, {"after": ""}, {"after": "٣"}, {"after": "0", "theme": "Sports"}, {"after": "0", "kind": "Rant"}):
            self.assertEqual(self.new(**params).status_code, 400, params)

    def test_public_cheap_and_cacheable(self):
        self.post("One")
        r = self.new(after=0)
        self.assertEqual(r.status_code, 200)
        self.assertIn("max-age=10", r["Cache-Control"])
        with self.assertNumQueries(2):  # how many are new, then the posts themselves
            self.new(after=0)


# ----------------------------------------------------------------------------- the pulse

class PulseTests(Base):
    def test_an_empty_community(self):
        self.assertEqual(APIClient().get(PULSE).json(), {"writingToday": 0, "postsToday": 0, "repliesToday": 0, "recent": []})

    def test_todays_numbers_come_from_the_daily_counters(self):
        a, b, c = self.trusted("A"), self.trusted("B"), self.trusted("C")
        DailyUsage.objects.create(member=a, day=timezone.localdate(), posts=2, replies=5)
        DailyUsage.objects.create(member=b, day=timezone.localdate(), posts=0, replies=3)
        DailyUsage.objects.create(member=c, day=timezone.localdate(), posts=0, replies=0)  # did nothing
        DailyUsage.objects.create(member=a, day=timezone.localdate() - timedelta(days=1), posts=3, replies=3)  # yesterday
        self.assertEqual(APIClient().get(PULSE).json()["writingToday"], 2)
        d = APIClient().get(PULSE).json()
        self.assertEqual((d["postsToday"], d["repliesToday"]), (2, 8))

    def test_recent_activity_mixes_posts_and_replies_newest_first(self):
        p = self.post("Plantation plan", hours_ago=5)
        other = self.post("Book drive", author=self.trusted("Other"), hours_ago=3)
        r = Reply.objects.create(post=p, author=self.trusted("Replier"), body="Count me in")
        Reply.objects.filter(pk=r.pk).update(created_at=timezone.now() - timedelta(hours=1))
        rows = APIClient().get(PULSE).json()["recent"]
        self.assertEqual([(e["verb"], e["who"], e["title"]) for e in rows],
                         [("replied to", "Replier", "Plantation plan"), ("posted", "Other", "Book drive"), ("posted", "Viewer", "Plantation plan")])
        self.assertEqual(set(rows[0]), {"verb", "who", "avatar", "title", "at", "hoursAgo"})
        self.assertAlmostEqual(rows[0]["hoursAgo"], 1.0, delta=0.2)
        self.assertEqual(other.pk != p.pk, True)

    def test_held_back_items_are_not_shown(self):
        self.post("Visible")
        self.post("Held post", hidden=True)
        p = self.post("Thread")
        Reply.objects.create(post=p, author=self.me, body="hidden reply", hidden=True)
        held_thread = self.post("Held thread", hidden=True)
        Reply.objects.create(post=held_thread, author=self.me, body="reply on a held post")
        shown = [(e["verb"], e["title"]) for e in APIClient().get(PULSE).json()["recent"]]
        self.assertEqual(sorted(shown), [("posted", "Thread"), ("posted", "Visible")])

    def test_only_the_latest_six(self):
        for i in range(9):
            self.post(f"P{i}", hours_ago=9 - i)
        rows = APIClient().get(PULSE).json()["recent"]
        self.assertEqual((len(rows), rows[0]["title"]), (6, "P8"))

    def test_public_cacheable_and_nothing_private(self):
        self.post("Hello")
        r = APIClient().get(PULSE)
        self.assertEqual(r.status_code, 200)
        self.assertIn("max-age=30", r["Cache-Control"])
        text = str(r.json())
        for secret in (self.me.jaago_id, self.me.reg_no, self.me.mobile, "email"):
            self.assertNotIn(secret, text)
