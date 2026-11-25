"""Person 2's content apps and Person 3's impact/attendance apps working together, with no fakes in between:
an event or skill request made through Person 2's admin API is what Person 3's check-in and offers act on, and a
certificate asks Person 3's badge rules (not a stub) what level a member has reached."""
from unittest import mock

from celery import current_app
from django.core.cache import cache
from django.core.files.storage import InMemoryStorage
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member
from apps.attendance.qr import attendance_payload
from apps.audit.models import AuditLog
from apps.content.models import Event, SkillRequest
from apps.impact.models import Contribution, SkillOffer
from apps.impact.services import events_attended
from apps.learning.models import Certificate

EVENT = dict(title="Joint Plantation", description="Plant trees", status="LIVE", date="2027-03-01", startTime="09:00:00",
             venue="SUM Hospital", category="Environment", actionLabel="Register")
SKILL = dict(skill="Coding", title="Export script", org="Tech Cell", mode="Remote")


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.main = client_for(make_admin())  # Person 2's admin API, as the main admin
        self.desk = client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE))
        self.asha = make_member("Asha Rout", semester=3)
        self.me = client_for(self.asha.user)


class EventToCheckInTests(Base):
    def test_an_event_made_by_the_content_admin_is_what_the_desk_checks_people_into(self):
        r = self.main.post("/api/v1/admin/events/", EVENT, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        event = Event.objects.get()
        self.assertEqual(self.client.get("/api/v1/public/events/").status_code, 200)  # public side sees it too

        scan = self.desk.post("/api/v1/attendance/scan/", {"payload": attendance_payload(self.asha)}, format="json")
        self.assertEqual(scan.status_code, 201, scan.content)
        c = Contribution.objects.get()
        self.assertEqual((c.event, c.member, c.status), (event, self.asha, "VERIFIED"))
        self.assertEqual(events_attended(self.asha), 1)
        row = AuditLog.objects.get(action="attendance.scan")  # Person 3's hook now writes into the audit app
        self.assertIn(f"event={event.pk}", row.target)

    def test_an_upcoming_event_cannot_be_scanned_into(self):
        self.main.post("/api/v1/admin/events/", {**EVENT, "status": "UPCOMING"}, format="json")
        scan = self.desk.post("/api/v1/attendance/scan/", {"payload": attendance_payload(self.asha)}, format="json")
        self.assertGreaterEqual(scan.status_code, 400)
        self.assertEqual(Contribution.objects.count(), 0)  # a refused scan leaves nothing behind

    def test_a_member_can_register_for_the_same_event_with_the_same_account(self):
        self.main.post("/api/v1/admin/events/", EVENT, format="json")
        event = Event.objects.get()
        r = self.me.post(f"/api/v1/events/{event.pk}/register/")
        self.assertIn(r.status_code, (200, 201), r.content)

    def test_the_events_team_cannot_use_attendance_or_verification(self):
        events_admin = client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS))
        self.main.post("/api/v1/admin/events/", EVENT, format="json")
        self.assertEqual(events_admin.post("/api/v1/attendance/scan/", {"payload": attendance_payload(self.asha)}, format="json").status_code, 403)
        self.assertEqual(events_admin.get("/api/v1/admin/verification/").status_code, 403)
        self.assertEqual(Contribution.objects.count(), 0)

    def test_the_attendance_team_cannot_edit_landing_content(self):
        r = self.desk.post("/api/v1/admin/events/", EVENT, format="json")
        self.assertIn(r.status_code, (401, 403))
        self.assertEqual(Event.objects.count(), 0)


class SkillRequestTests(Base):
    def test_a_request_added_by_the_content_admin_can_be_offered_to_by_a_member(self):
        r = self.main.post("/api/v1/admin/skill-requests/", SKILL, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        req = SkillRequest.objects.get()
        listed = self.me.get("/api/v1/member/skill-requests/").json()["requests"]
        self.assertEqual([x["id"] for x in listed], [str(req.pk)])
        offer = self.me.post("/api/v1/member/skill-offers/", {"requestId": str(req.pk), "title": "Fake", "org": "Fake"}, format="json")
        self.assertEqual(offer.status_code, 201, offer.content)
        o = SkillOffer.objects.get()
        self.assertEqual((o.title, o.org, o.contribution.status), ("Export script", "Tech Cell", "PENDING"))  # taken from the row, not the client

    def test_a_removed_request_can_no_longer_be_offered(self):
        req = SkillRequest.objects.create(**SKILL)
        req_id = str(req.pk)
        req.delete()
        self.assertEqual(self.me.post("/api/v1/member/skill-offers/", {"requestId": req_id}, format="json").status_code, 404)
        self.assertEqual(SkillOffer.objects.count(), 0)


@override_settings(CELERY_TASK_ALWAYS_EAGER=True)
class CertificateTests(Base):
    def setUp(self):
        super().setUp()
        cache.clear()
        patcher = mock.patch.object(Certificate._meta.get_field("pdf"), "storage", InMemoryStorage())
        patcher.start()
        self.addCleanup(patcher.stop)
        previous = current_app.conf.task_always_eager
        current_app.conf.task_always_eager = True
        self.addCleanup(setattr, current_app.conf, "task_always_eager", previous)

    def test_the_badge_level_comes_from_the_impact_rules_and_the_name_from_the_profile(self):
        # Asha entered at semester 3 and has just joined, so her real badge is level 3 (Sapling).
        r = self.me.post("/api/v1/certificates/request/", {"badgeLevel": 3}, format="json")
        self.assertEqual(r.status_code, 202, r.content)
        cert = Certificate.objects.get()
        self.assertEqual((cert.member, cert.badge_level, cert.status, cert.holder_name), (self.asha.user, 3, "ISSUED", "Asha Rout"))

    def test_a_badge_not_reached_yet_is_refused_and_nothing_is_created(self):
        r = self.me.post("/api/v1/certificates/request/", {"badgeLevel": 4}, format="json")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(Certificate.objects.count(), 0)

    def test_someone_without_a_member_profile_gets_no_certificate(self):
        user = make_admin(Role.MEMBER)  # a member-role user with no profile
        r = client_for(user).post("/api/v1/certificates/request/", {"badgeLevel": 1}, format="json")
        self.assertEqual(r.status_code, 403, r.content)
        self.assertEqual(Certificate.objects.count(), 0)

    def test_anonymous_is_refused(self):
        r = APIClient().post("/api/v1/certificates/request/", {"badgeLevel": 1}, format="json")
        self.assertIn(r.status_code, (401, 403))
