"""
API tests for task 2.2 (public read endpoints).
Run with:  python manage.py test apps.content
"""
import datetime as dt
import json
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse

from ..models import Event, GalleryItem, Legend, Mission, Pledge, SiteStat, SOSAlert, Video
from ..views import PublicReadThrottle

D = dt.date(2026, 2, 22)
ENDPOINTS = ["events", "missions", "sos", "stats", "gallery", "videos", "legends", "pledges"]
PAGINATED = {"events", "gallery"}

# Exact keys per endpoint, from the Step 1 frontend map.
EXPECTED_KEYS = {
    "events": {"id", "title", "description", "status", "image", "date", "startTime", "endTime",
               "venue", "contact", "category", "actionLabel", "actionRoute", "volunteers", "regFields"},
    "missions": {"id", "title", "description", "status", "image", "pillar", "location",
                 "startDate", "endDate", "volunteers"},
    "sos": {"id", "active", "type", "message", "location", "resolvedAt", "respondedCount"},
    "gallery": {"id", "image", "title", "category", "pillar", "description", "event", "year", "placement"},
    "videos": {"id", "youtubeId", "title", "description", "tag", "date"},
    "legends": {"id", "name", "org", "deptBadge", "avatar", "hours", "missions", "quote", "cohort"},
    "pledges": {"id", "name", "role", "avatar", "date", "relativeTime", "category",
                "categoryEmoji", "pledge", "initialLikes", "likes"},
}
# Never in a public response.
FORBIDDEN_KEYS = {"score", "points", "rank", "podium", "place", "medal", "delta", "reward",
                  "createdAt", "created_at", "updatedAt", "updated_at", "order", "imageUrl",
                  "image_url", "avatarUrl", "avatar_url"}
# DB queries on a cache miss: one SELECT, plus one COUNT when paginated.
MISS_QUERIES = {name: (2 if name in PAGINATED else 1) for name in ENDPOINTS}
MISS_QUERIES["legends"] = 2  # plus one to read which academic year is current


def url(name):
    return reverse(f"content_public:{name}")


def all_keys(data):
    """Every dict key anywhere in a JSON value."""
    if isinstance(data, dict):
        return set(data) | {k for v in data.values() for k in all_keys(v)}
    if isinstance(data, list):
        return {k for v in data for k in all_keys(v)}
    return set()


def make_event(**kw):
    data = dict(title="Blood Donation Camp", description="Every drop counts", status="LIVE",
                date=D, start_time=dt.time(9, 0), end_time=dt.time(16, 0),
                venue="SUM Hospital", contact="+91 674 272 5113", category="Health",
                action_label="Explore the drive", action_route="/events/e1",
                volunteers_current=45, volunteers_total=100,
                image_url="https://images.example/e1.jpg")
    data.update(kw)
    return Event.objects.create(**data)


def seed():
    make_event()
    Mission.objects.create(title="Bright Minds", description="After-school", pillar="Education",
                           location="Khandagiri", start_date=dt.date(2026, 2, 10),
                           end_date=dt.date(2026, 4, 30), volunteers_current=150,
                           volunteers_total=230)
    SOSAlert.objects.create(type="Blood Emergency", message="Urgent O- at SUM",
                            location="SUM Hospital", responded_count=28)
    SiteStat.objects.create(key="peopleReached", value=1250)
    SiteStat.objects.create(key="pledgesTaken", value=12842)
    GalleryItem.objects.create(title="Campus Green Drive", category="Environment",
                               description="Planting", image_url="/images/drift-wall/x.jpg",
                               year=2025)
    Video.objects.create(youtube_id="zkwhYNRW0NA", title="What is JAAGO?", tag="About JAAGO",
                         date="2017")
    Legend.objects.create(name="Ananya Patnaik", org="SOA ITER, CSE", dept_badge="ITER CSE",
                          hours=320, missions=18, quote="Education is an investment.")
    Pledge.objects.create(name="Priya Sahu", role="Student, ITER CSE", date=dt.date(2026, 3, 10),
                          category="Environment", category_emoji="🌱",
                          pledge="I pledge to plant 5 trees", initial_likes=24)


class PublicAPITestCase(TestCase):
    def setUp(self):
        cache.clear()  # response cache and throttle history

    def rows(self, name, response):
        body = response.json()
        if name in PAGINATED:
            return body["results"]
        if name == "sos":
            return [body]
        return body


class AllowedTests(PublicAPITestCase):
    @classmethod
    def setUpTestData(cls):
        seed()

    def test_every_endpoint_is_public_with_exact_fields(self):
        for name in ENDPOINTS:
            with self.subTest(endpoint=name):
                r = self.client.get(url(name))
                self.assertEqual(r.status_code, 200)
                self.assertEqual(r["Content-Type"], "application/json")
                if name == "stats":
                    self.assertEqual(r.json(), {"peopleReached": 1250, "pledgesTaken": 12842})
                    continue
                rows = self.rows(name, r)
                self.assertEqual(len(rows), 1)
                self.assertEqual(set(rows[0]), EXPECTED_KEYS[name])

    def test_paginated_envelope(self):
        for name in PAGINATED:
            with self.subTest(endpoint=name):
                self.assertEqual(set(self.client.get(url(name)).json()),
                                 {"count", "next", "previous", "results"})

    def test_event_values_match_frontend_format(self):
        e = self.client.get(url("events")).json()["results"][0]
        self.assertEqual(e["date"], "22 Feb 2026")
        self.assertEqual(e["startTime"], "9:00 AM")
        self.assertEqual(e["endTime"], "4:00 PM")
        self.assertEqual(e["status"], "LIVE")
        self.assertEqual(e["volunteers"], {"current": 45, "total": 100})
        self.assertEqual(e["image"], "https://images.example/e1.jpg")
        self.assertIsInstance(e["id"], str)

    def test_other_values_match_frontend_format(self):
        m = self.client.get(url("missions")).json()[0]
        self.assertEqual((m["startDate"], m["endDate"]), ("10 Feb 2026", "30 Apr 2026"))
        p = self.client.get(url("pledges")).json()[0]
        self.assertEqual((p["date"], p["initialLikes"], p["categoryEmoji"]), ("10 Mar 2026", 24, "🌱"))
        self.assertEqual(p["relativeTime"], "just now")
        self.assertEqual(self.client.get(url("legends")).json()[0]["deptBadge"], "ITER CSE")
        self.assertEqual(self.client.get(url("videos")).json()[0]["youtubeId"], "zkwhYNRW0NA")

    def test_event_without_volunteers_is_null(self):
        Event.objects.all().delete()
        make_event(volunteers_current=None, volunteers_total=None, end_time=None)
        e = self.client.get(url("events")).json()["results"][0]
        self.assertIsNone(e["volunteers"])
        self.assertIsNone(e["endTime"])


class ForbiddenTests(PublicAPITestCase):
    @classmethod
    def setUpTestData(cls):
        seed()

    def test_write_methods_return_405_with_error_body(self):
        for name in ENDPOINTS:
            for method in ("post", "put", "patch", "delete"):
                with self.subTest(endpoint=name, method=method):
                    r = getattr(self.client, method)(url(name), data="{}",
                                                     content_type="application/json")
                    self.assertEqual(r.status_code, 405)
                    self.assertEqual(set(r.json()), {"error"})

    def test_write_does_not_change_data(self):
        before = Event.objects.count()
        self.client.post(url("events"), data=json.dumps({"title": "x"}),
                         content_type="application/json")
        self.assertEqual(Event.objects.count(), before)

    def test_no_private_points_or_ranking_fields_leak(self):
        for name in ENDPOINTS:
            with self.subTest(endpoint=name):
                leaked = all_keys(self.client.get(url(name)).json()) & FORBIDDEN_KEYS
                self.assertEqual(leaked, set())

    def test_bad_status_filter_is_400_error(self):
        r = self.client.get(url("events"), {"status": "DRAFT"})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json(), {"error": "status must be LIVE, UPCOMING or COMPLETED."})

    def test_bad_page_is_404_error(self):
        r = self.client.get(url("gallery"), {"page": 99})
        self.assertEqual(r.status_code, 404)
        self.assertEqual(set(r.json()), {"error"})

    def test_throttled_request_is_429_error(self):
        with mock.patch.object(PublicReadThrottle, "rate", "2/min"):
            for _ in range(2):
                self.assertEqual(self.client.get(url("stats")).status_code, 200)
            r = self.client.get(url("stats"))
        self.assertEqual(r.status_code, 429)
        self.assertEqual(set(r.json()), {"error"})
        self.assertIn("Retry-After", r)


class CacheTests(PublicAPITestCase):
    @classmethod
    def setUpTestData(cls):
        seed()

    def test_second_request_makes_zero_queries(self):
        for name in ENDPOINTS:
            with self.subTest(endpoint=name):
                with self.assertNumQueries(MISS_QUERIES[name]):
                    first = self.client.get(url(name))
                with self.assertNumQueries(0):
                    second = self.client.get(url(name))
                self.assertEqual(first.json(), second.json())

    def test_headers_are_public_and_cookie_free(self):
        for name in ENDPOINTS:
            for attempt in ("miss", "hit"):
                with self.subTest(endpoint=name, attempt=attempt):
                    r = self.client.get(url(name))
                    self.assertEqual(r["Cache-Control"], "public, s-maxage=60")
                    self.assertNotIn("cookie", r.get("Vary", "").lower())
                    self.assertFalse(r.cookies)

    def test_cache_key_includes_query(self):
        Event.objects.bulk_create(
            [Event(title=f"E{i}", description="d", status="UPCOMING", date=D + dt.timedelta(days=i),
                   start_time=dt.time(10, 0), venue="V", category="Health") for i in range(1, 30)])
        page1 = self.client.get(url("events")).json()
        with self.assertNumQueries(2):  # different page -> different key -> miss
            page2 = self.client.get(url("events"), {"page": 2}).json()
        self.assertNotEqual(page1["results"], page2["results"])
        with self.assertNumQueries(2):  # different filter -> miss
            self.client.get(url("events"), {"status": "LIVE"})

    def test_cached_data_is_served_until_expiry(self):
        self.client.get(url("legends"))
        Legend.objects.create(name="New", org="ITER")
        self.assertEqual(len(self.client.get(url("legends")).json()), 1)  # still cached
        cache.clear()
        self.assertEqual(len(self.client.get(url("legends")).json()), 2)


class PageSizeTests(PublicAPITestCase):
    @classmethod
    def setUpTestData(cls):
        GalleryItem.objects.bulk_create(
            [GalleryItem(title=f"g{i}", category="Health") for i in range(120)])
        Event.objects.bulk_create(
            [Event(title=f"e{i}", description="d", date=D, start_time=dt.time(9, 0), venue="V",
                   category="Health") for i in range(120)])
        Legend.objects.bulk_create([Legend(name=f"l{i}", org="o") for i in range(120)])
        Mission.objects.bulk_create(
            [Mission(title=f"m{i}", description="d", pillar="Health", location="L", start_date=D,
                     end_date=D) for i in range(120)])
        Pledge.objects.bulk_create([Pledge(name=f"p{i}", date=D, pledge="x") for i in range(120)])
        Video.objects.bulk_create([Video(youtube_id=f"abcdefgh{i:03d}", title="v") for i in range(120)])
        SiteStat.objects.bulk_create([SiteStat(key=f"k{i:03d}", value=i) for i in range(120)])

    def test_paginated_default_20_max_100(self):
        for name in PAGINATED:
            with self.subTest(endpoint=name):
                self.assertEqual(len(self.client.get(url(name)).json()["results"]), 20)
                big = self.client.get(url(name), {"pageSize": 500}).json()
                self.assertEqual(len(big["results"]), 100)
                self.assertEqual(big["count"], 120)

    def test_unpaginated_lists_capped_at_100(self):
        for name in ("missions", "videos", "legends", "pledges"):
            with self.subTest(endpoint=name):
                self.assertEqual(len(self.client.get(url(name)).json()), 100)
        self.assertEqual(len(self.client.get(url("stats")).json()), 100)


class EndpointRuleTests(PublicAPITestCase):
    def test_events_order_live_then_upcoming_soonest_then_completed_newest(self):
        make_event(title="done-old", status="COMPLETED", date=D - dt.timedelta(days=30))
        make_event(title="up-late", status="UPCOMING", date=D + dt.timedelta(days=10))
        make_event(title="live", status="LIVE", date=D)
        make_event(title="done-new", status="COMPLETED", date=D - dt.timedelta(days=1))
        make_event(title="up-soon", status="UPCOMING", date=D + dt.timedelta(days=2))
        titles = [e["title"] for e in self.client.get(url("events")).json()["results"]]
        self.assertEqual(titles, ["live", "up-soon", "up-late", "done-new", "done-old"])

    def test_events_status_filter(self):
        make_event(title="live", status="LIVE")
        make_event(title="up", status="UPCOMING")
        make_event(title="done", status="COMPLETED")
        for status in ("LIVE", "UPCOMING", "COMPLETED", "live"):
            with self.subTest(status=status):
                rows = self.client.get(url("events"), {"status": status}).json()["results"]
                self.assertEqual([r["status"] for r in rows], [status.upper()])

    def test_sos_returns_only_the_active_alert(self):
        SOSAlert.objects.create(type="Old", message="old", location="A", active=False)
        SOSAlert.objects.create(type="Resolved", message="r", location="B", active=True,
                                resolved_at=dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc))
        live = SOSAlert.objects.create(type="Blood", message="Need O-", location="SUM")
        body = self.client.get(url("sos")).json()
        self.assertEqual((body["id"], body["active"], body["message"]), (str(live.pk), True, "Need O-"))

    def test_sos_without_active_alert_returns_inactive_object(self):
        SOSAlert.objects.create(type="Old", message="old", location="A", active=False)
        body = self.client.get(url("sos")).json()
        self.assertEqual(body, {"id": None, "active": False, "type": "", "message": "",
                                "location": "", "resolvedAt": None, "respondedCount": 0})

    def test_videos_youtube_only_in_saved_order(self):
        Video.objects.create(youtube_id="BBBBBBBBBBB", title="second", order=2)
        Video.objects.create(youtube_id="AAAAAAAAAAA", title="first", order=1)
        Video.objects.create(youtube_id="bad id!", title="not youtube", order=0)
        rows = self.client.get(url("videos")).json()
        self.assertEqual([v["title"] for v in rows], ["first", "second"])

    def test_legends_in_display_order_without_rank(self):
        Legend.objects.create(name="Zed", org="o", order=1)
        Legend.objects.create(name="Amy", org="o", order=2)
        rows = self.client.get(url("legends")).json()
        self.assertEqual([l["name"] for l in rows], ["Zed", "Amy"])
        self.assertFalse({"rank", "score", "podium"} & set(rows[0]))

    def test_gallery_newest_year_first_untagged_last(self):
        GalleryItem.objects.create(title="untagged", category="c")
        GalleryItem.objects.create(title="2024", category="c", year=2024)
        GalleryItem.objects.create(title="2026", category="c", year=2026)
        rows = self.client.get(url("gallery")).json()["results"]
        self.assertEqual([g["title"] for g in rows], ["2026", "2024", "untagged"])

    def test_gallery_placement_defaults_to_both_and_is_served(self):
        GalleryItem.objects.create(title="everywhere", category="c")
        GalleryItem.objects.create(title="dome only", category="c", placement=GalleryItem.Placement.DOME)
        GalleryItem.objects.create(title="page only", category="c", placement=GalleryItem.Placement.PAGE)
        rows = {g["title"]: g["placement"] for g in self.client.get(url("gallery")).json()["results"]}
        self.assertEqual(rows, {"everywhere": "both", "dome only": "dome", "page only": "page"})

    def test_pledge_relative_time(self):
        from ..serializers import relative_time
        now = dt.datetime(2026, 11, 18, 12, 0, tzinfo=dt.timezone.utc)
        self.assertEqual(relative_time(now - dt.timedelta(hours=2), now), "2 hours ago")
        self.assertEqual(relative_time(now - dt.timedelta(days=1), now), "1 day ago")
        self.assertEqual(relative_time(now - dt.timedelta(seconds=5), now), "just now")
