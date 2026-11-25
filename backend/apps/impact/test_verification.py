from datetime import date
from unittest import mock

from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member, make_event

from .models import Contribution, Donation
from .services import record_activity

Q = "/api/v1/admin/verification/"


class QueueBase(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.admin_user = make_admin()
        self.admin = client_for(self.admin_user)
        self.asha, self.bikram = make_member("Asha Rout"), make_member("Bikram Das")
        # oldest first: hours (Asha), donation (Bikram), pledge proof (Asha), skill hours (Bikram)
        self.hours = record_activity(self.asha, "mission", title="Teach & Mentor (Sundarpada)", hours=6, pillar="Education")
        self.don = record_activity(self.bikram, "donation", title="12 × Books", source="desk")
        Donation.objects.create(contribution=self.don, category="books", quantity=12, drop_point="ITER desk")
        self.proof = record_activity(self.asha, "campaign", title="Plastic-free pledge", source="pledge")
        self.skill = record_activity(self.bikram, "skill", title="Rally posters", hours=5)

    def ids(self, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return [r["id"] for r in self.admin.get(f"{Q}?{qs}").json()["results"]]


class PermissionTests(QueueBase):
    def test_only_the_main_admin_may_use_the_queue(self):
        outsiders = [client_for(self.asha.user),
                     client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)),
                     client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)),
                     APIClient()]
        for c in outsiders:
            for url in (Q, Q + "summary/"):
                self.assertIn(c.get(url).status_code, (401, 403), url)
            for url in (f"{Q}{self.hours.pk}/approve/", f"{Q}{self.hours.pk}/reject/", Q + "batch/"):
                self.assertIn(c.post(url, {"ids": [self.hours.pk], "action": "approve"}, format="json").status_code, (401, 403), url)
        self.hours.refresh_from_db()
        self.assertEqual(self.hours.status, "PENDING")  # nothing changed

    def test_a_disabled_admin_is_refused(self):
        self.admin_user.is_active = False
        self.admin_user.save()
        self.assertEqual(client_for(self.admin_user).get(Q).status_code, 403)


class ListTests(QueueBase):
    def test_default_is_pending_oldest_first(self):
        self.assertEqual(self.ids(), [self.hours.pk, self.don.pk, self.proof.pk, self.skill.pk])

    def test_qr_checkins_never_wait_in_the_queue(self):
        e = make_event(title="Drive", status="LIVE")
        record_activity(self.asha, "event", source="qr", event=e, verified_by=self.admin_user)
        self.assertEqual(len(self.ids()), 4)

    def test_item_shape_matches_the_admin_screen(self):
        row = self.admin.get(Q).json()["results"][0]
        self.assertEqual(row["type"], "hours")
        self.assertEqual(row["title"], "Teach & Mentor (Sundarpada)")
        self.assertEqual(row["details"], "6 hrs @ Teach & Mentor (Sundarpada)")
        self.assertEqual((row["submittedBy"], row["status"]), ("Asha Rout", "PENDING"))
        self.assertEqual(set(row), {"id", "type", "kind", "title", "details", "submittedBy", "memberId", "submittedOn",
                                    "date", "hours", "pillar", "status"})

    def test_donation_details_show_item_and_drop_point(self):
        d = next(r for r in self.admin.get(Q).json()["results"] if r["type"] == "donation")
        self.assertEqual(d["details"], "12 × Books · ITER desk")

    def test_filter_by_type(self):
        self.assertEqual(self.ids(type="donation"), [self.don.pk])
        self.assertEqual(self.ids(type="photo"), [self.proof.pk])
        self.assertEqual(self.ids(type="hours"), [self.hours.pk, self.skill.pk])
        self.assertEqual(self.admin.get(Q + "?type=poster").status_code, 400)

    def test_search_by_name_id_or_title(self):
        self.assertEqual(self.ids(q="bikram"), [self.don.pk, self.skill.pk])
        self.assertEqual(self.ids(q=self.asha.jaago_id.lower()), [self.hours.pk, self.proof.pk])
        self.assertEqual(self.ids(q="posters"), [self.skill.pk])
        self.assertEqual(self.ids(q="nobody"), [])

    def test_status_filter_and_decided_items_show_review_info(self):
        self.admin.post(f"{Q}{self.hours.pk}/reject/", {"note": "Hours do not match the roster"}, format="json")
        self.assertEqual(self.ids(status="REJECTED"), [self.hours.pk])
        row = self.admin.get(Q + "?status=rejected").json()["results"][0]
        self.assertEqual(row["reviewNote"], "Hours do not match the roster")
        self.assertIsNotNone(row["reviewedOn"])
        self.assertEqual(self.admin.get(Q + "?status=DONE").status_code, 400)

    def test_pagination_is_capped(self):
        Contribution.objects.bulk_create([
            Contribution(member=self.asha, kind="skill", title="x", occurred_on=date.today()) for _ in range(130)
        ])
        r = self.admin.get(Q + "?limit=100000").json()
        self.assertEqual((len(r["results"]), r["count"]), (100, 134))

    def test_list_uses_few_queries(self):
        with self.assertNumQueries(2):  # the count and the page (members and donations are joined in)
            self.admin.get(Q)

    def test_summary_feeds_the_sidebar_badge(self):
        self.assertEqual(self.admin.get(Q + "summary/").json(), {"pending": 4, "byType": {"hours": 2, "donation": 1, "photo": 1}})
        self.admin.post(f"{Q}{self.don.pk}/approve/")
        self.assertEqual(self.admin.get(Q + "summary/").json()["pending"], 3)


class DecideTests(QueueBase):
    def test_approve_verifies_and_counts_for_the_member(self):
        r = self.admin.post(f"{Q}{self.hours.pk}/approve/")
        self.assertEqual((r.status_code, r.json()), (200, {"id": self.hours.pk, "status": "VERIFIED"}))
        self.hours.refresh_from_db()
        self.assertEqual((self.hours.status, self.hours.verified_by, self.hours.review_note), ("VERIFIED", self.admin_user, ""))
        self.assertIsNotNone(self.hours.verified_at)
        stats = client_for(self.asha.user).get("/api/v1/member/impact/").json()["stats"]
        self.assertEqual((stats["hours"], stats["missions"], stats["pending"]), (6.0, 1, 1))

    def test_reject_never_counts(self):
        self.admin.post(f"{Q}{self.hours.pk}/reject/")
        stats = client_for(self.asha.user).get("/api/v1/member/impact/").json()["stats"]
        self.assertEqual((stats["hours"], stats["missions"]), (0.0, 0))

    def test_an_item_is_decided_only_once(self):
        self.assertEqual(self.admin.post(f"{Q}{self.hours.pk}/approve/").status_code, 200)
        self.assertEqual(self.admin.post(f"{Q}{self.hours.pk}/approve/").status_code, 409)
        self.assertEqual(self.admin.post(f"{Q}{self.hours.pk}/reject/").status_code, 409)  # cannot flip it later
        self.hours.refresh_from_db()
        self.assertEqual(self.hours.status, "VERIFIED")

    def test_unknown_item(self):
        self.assertEqual(self.admin.post(f"{Q}99999/approve/").status_code, 404)

    def test_note_is_limited_and_only_kept_on_reject(self):
        self.assertEqual(self.admin.post(f"{Q}{self.hours.pk}/reject/", {"note": "x" * 201}, format="json").status_code, 400)
        self.admin.post(f"{Q}{self.don.pk}/approve/", {"note": "ignored"}, format="json")
        self.don.refresh_from_db()
        self.assertEqual(self.don.review_note, "")

    def test_audit_and_member_notification_are_called_once_per_decision(self):
        with mock.patch("apps.impact.verification.audit") as audit, mock.patch("apps.impact.verification.notify") as notify:
            self.admin.post(f"{Q}{self.hours.pk}/approve/")
            self.admin.post(f"{Q}{self.hours.pk}/approve/")  # repeat: nothing new to record
        audit.assert_called_once_with(self.admin_user, "verify.approve", f"contributions=[{self.hours.pk}]")
        notify.assert_called_once()
        self.assertEqual(notify.call_args.args[0], self.asha)


class BatchTests(QueueBase):
    def post(self, **body):
        return self.admin.post(Q + "batch/", body, format="json")

    def test_approve_several_and_report_skipped(self):
        self.admin.post(f"{Q}{self.skill.pk}/reject/")  # already decided
        r = self.post(ids=[self.hours.pk, self.don.pk, self.skill.pk, 99999], action="approve")
        self.assertEqual(r.json(), {"decided": [self.hours.pk, self.don.pk], "skipped": [self.skill.pk, 99999]})
        self.skill.refresh_from_db()
        self.assertEqual(self.skill.status, "REJECTED")  # the earlier decision stands

    def test_batch_reject_with_note(self):
        self.post(ids=[self.hours.pk, self.proof.pk], action="reject", note="Not enough proof")
        self.assertEqual(set(Contribution.objects.filter(review_note="Not enough proof").values_list("pk", flat=True)),
                         {self.hours.pk, self.proof.pk})

    def test_repeated_ids_count_once(self):
        r = self.post(ids=[self.hours.pk, self.hours.pk], action="approve")
        self.assertEqual(r.json(), {"decided": [self.hours.pk], "skipped": []})

    def test_limits_and_bad_input(self):
        self.assertEqual(self.post(ids=list(range(1, 102)), action="approve").status_code, 400)  # more than 100
        for body in (dict(ids=[], action="approve"), dict(ids=[1], action="delete"), dict(ids=["a"], action="approve"),
                     dict(ids=[0], action="approve"), dict(action="approve"), dict(ids=[1])):
            self.assertEqual(self.post(**body).status_code, 400, body)
        self.assertEqual(Contribution.objects.filter(status="PENDING").count(), 4)

    def test_exactly_one_hundred_is_allowed(self):
        self.assertEqual(self.post(ids=list(range(1, 101)), action="approve").status_code, 200)
