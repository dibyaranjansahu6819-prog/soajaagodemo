from datetime import date, timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member, make_event

from .models import Contribution, Donation
from .services import record_activity

TODAY = date.today().isoformat()
DROP = "Khandagiri community centre"


def seed(member, admin):
    """The same six rows as SEED_CONTRIBUTIONS in the frontend."""
    v = dict(status="VERIFIED", verified_by=admin)
    record_activity(member, "mission", title="Bright Minds class", hours=3, pillar="Education", **v)
    record_activity(member, "donation", title="12 storybooks", pillar="Education", **v)
    record_activity(member, "event", title="Blood camp desk", hours=4, pillar="Health", **v)
    record_activity(member, "skill", title="Rally posters", hours=5, pillar="Deliverance from Addiction", **v)
    record_activity(member, "mission", title="Plantation drive", hours=4, pillar="Environment", **v)
    record_activity(member, "donation", title="Winter clothes", pillar="Village Development")  # pending


class ImpactSummaryTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.m = make_member("Asha", semester=3)
        self.admin = make_admin()
        self.c = client_for(self.m.user)

    def test_summary_matches_frontend_stats(self):
        seed(self.m, self.admin)
        r = self.c.get("/api/v1/member/impact/").json()
        self.assertEqual(r["stats"], {"hours": 16.0, "missions": 3, "donations": 1, "skills": 1, "pending": 1})
        self.assertEqual(r["pillarCounts"]["Education"], 2)
        self.assertEqual(r["pillarCounts"]["Health"], 1)
        self.assertEqual(r["pillarCounts"]["Women Empowerment"], 0)
        self.assertEqual(len(r["pillarCounts"]), 8)

    def test_badge_and_goal_come_from_the_server(self):
        seed(self.m, self.admin)
        r = self.c.get("/api/v1/member/impact/").json()
        self.assertEqual((r["badge"]["name"], r["badge"]["semester"], r["badge"]["entrySemester"]), ("Sapling", 3, 3))
        self.assertEqual(r["goal"], {"goal": 8, "attended": 3, "pct": 40, "left": 5})  # the README example

    def test_unverified_items_do_not_count(self):
        record_activity(self.m, "mission", hours=5)  # pending
        record_activity(self.m, "mission", hours=5, status="REJECTED")
        s = self.c.get("/api/v1/member/impact/").json()["stats"]
        self.assertEqual((s["hours"], s["missions"], s["pending"]), (0.0, 0, 1))

    def test_blank_pillar_counts_as_self_refinement(self):
        record_activity(self.m, "skill", status="VERIFIED", verified_by=self.admin)
        self.assertEqual(self.c.get("/api/v1/member/impact/").json()["pillarCounts"]["Self-Refinement"], 1)

    def test_recent_shape_and_verified_by_label(self):
        e = make_event(title="Drive", status="LIVE")
        record_activity(self.m, "event", title="Drive", source="qr", event=e, verified_by=self.admin)
        record_activity(self.m, "donation", title="Books")
        recent = {x["title"]: x for x in self.c.get("/api/v1/member/impact/").json()["recent"]}
        self.assertEqual(recent["Drive"]["verifiedBy"], "Local admin · QR scan")
        self.assertEqual(recent["Drive"]["status"], "verified")
        self.assertNotIn("verifiedBy", recent["Books"])  # pending: nobody has verified it
        self.assertEqual(set(recent["Drive"]), {"id", "type", "title", "date", "hours", "status", "pillar", "verifiedBy"})

    def test_empty_member(self):
        r = self.c.get("/api/v1/member/impact/").json()
        self.assertEqual(r["stats"]["hours"], 0.0)
        self.assertEqual(r["recent"], [])

    def test_uses_few_queries(self):
        seed(self.m, self.admin)
        with self.assertNumQueries(3):  # stats, pillars, recent (session/user lookup is extra with real auth)
            self.c.get("/api/v1/member/impact/")


class IsolationTests(ApiTestCase):
    def test_member_never_sees_another_members_data(self):
        a, b = make_member("Asha"), make_member("Bikram")
        admin = make_admin()
        seed(a, admin)
        rb = client_for(b.user)
        self.assertEqual(rb.get("/api/v1/member/impact/").json()["stats"]["missions"], 0)
        self.assertEqual(rb.get("/api/v1/member/contributions/").json()["count"], 0)
        self.assertEqual(rb.get("/api/v1/member/donations/").json()["count"], 0)

    def test_only_members_may_call(self):
        for u in (make_admin(), make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)):
            c = client_for(u)
            for url in ("impact/", "contributions/", "donations/"):
                self.assertEqual(c.get("/api/v1/member/" + url).status_code, 403)
            self.assertEqual(c.post("/api/v1/member/log-hours/", {}, format="json").status_code, 403)
        self.assertIn(APIClient().get("/api/v1/member/impact/").status_code, (401, 403))


class ContributionsListTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.m = make_member()
        self.c = client_for(self.m.user)
        seed(self.m, make_admin())

    def test_status_filter_and_pagination(self):
        r = self.c.get("/api/v1/member/contributions/?status=pending").json()
        self.assertEqual((r["count"], r["results"][0]["title"]), (1, "Winter clothes"))
        r = self.c.get("/api/v1/member/contributions/?limit=2").json()
        self.assertEqual((r["count"], len(r["results"])), (6, 2))
        self.assertIsNotNone(r["next"])

    def test_limit_is_capped(self):
        Contribution.objects.bulk_create([
            Contribution(member=self.m, kind="skill", title="x", occurred_on=date.today()) for _ in range(150)
        ])
        r = self.c.get("/api/v1/member/contributions/?limit=100000").json()
        self.assertEqual(len(r["results"]), 100)


class LogHoursTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.m = make_member()
        self.c = client_for(self.m.user)

    def post(self, **kw):
        body = {"title": "Tuition class", "hours": "2.5", "date": TODAY, **kw}
        return self.c.post("/api/v1/member/log-hours/", body, format="json")

    def test_creates_a_pending_item(self):
        r = self.post(pillar="Education")
        self.assertEqual(r.status_code, 201)
        row = Contribution.objects.get()
        self.assertEqual((row.status, row.source, row.kind, float(row.hours)), ("PENDING", "self", "mission", 2.5))
        self.assertIsNone(row.verified_by)

    def test_client_cannot_verify_itself(self):
        self.post(status="VERIFIED", source="qr", verified_by=1, kind="mission")
        row = Contribution.objects.get()
        self.assertEqual((row.status, row.source, row.verified_by), ("PENDING", "self", None))

    def test_validation(self):
        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        old = (date.today() - timedelta(days=400)).isoformat()
        for kw in (dict(hours="25"), dict(hours="0"), dict(hours="abc"), dict(date=tomorrow), dict(date=old),
                   dict(pillar="Fun"), dict(title="  "), dict(kind="donation"), dict(kind="event")):
            self.assertEqual(self.post(**kw).status_code, 400, kw)
        self.assertEqual(Contribution.objects.count(), 0)

    def test_skill_kind_allowed(self):
        self.assertEqual(self.post(kind="skill").status_code, 201)

    def test_pending_cap(self):
        for _ in range(20):
            self.assertEqual(self.post().status_code, 201)
        self.assertEqual(self.post().status_code, 429)


class DonationTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.m = make_member()
        self.c = client_for(self.m.user)

    def post(self, **kw):
        body = {"category": "books", "quantity": 12, "dropPoint": DROP, "description": "Class 6 maths", **kw}
        return self.c.post("/api/v1/member/donations/", body, format="json")

    def test_registers_a_pending_donation(self):
        r = self.post()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["title"], "12 × Books — Class 6 maths")  # same title the frontend builds
        row = Contribution.objects.get()
        self.assertEqual((row.kind, row.status, row.source), ("donation", "PENDING", "desk"))
        d = Donation.objects.get()
        self.assertEqual((d.category, d.quantity, d.drop_point), ("books", 12, DROP))

    def test_description_is_optional(self):
        self.assertEqual(self.post(description="").json()["title"], "12 × Books")

    def test_list_shows_status(self):
        self.post()
        rows = self.c.get("/api/v1/member/donations/").json()["results"]
        self.assertEqual((rows[0]["category"], rows[0]["status"], rows[0]["dropPoint"]), ("books", "pending", DROP))

    def test_validation(self):
        for kw in (dict(category="gold"), dict(quantity=0), dict(quantity=501), dict(dropPoint="My house"),
                   dict(description="x" * 81), dict(quantity="many")):
            self.assertEqual(self.post(**kw).status_code, 400, kw)
        self.assertEqual(Donation.objects.count(), 0)

    def test_pending_cap_and_no_orphan_rows(self):
        for _ in range(20):
            self.post()
        self.assertEqual(self.post().status_code, 429)
        self.assertEqual(Contribution.objects.count(), Donation.objects.count(), 20)
