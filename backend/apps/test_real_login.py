"""Person 1's real sign-in (JWT access tokens) in front of Person 2's and Person 3's endpoints, with NO force_authenticate:
every request here carries a real `Authorization: Bearer ...` header and goes through the whole stack (authentication,
the realm check, default-deny permissions, the parsers and renderers). It is what the frontend will actually do."""
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import Role, Team
from apps.accounts.sessions import issue_tokens
from apps.accounts.testing import accept_disclaimer, make_admin, make_event, make_member, make_trusted
from apps.attendance.qr import attendance_payload
from apps.community.models import Post
from apps.impact.models import Contribution


def bearer(user, token=None):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token or issue_tokens(user)[0]}")
    return client


class RealLoginTests(TestCase):
    def setUp(self):
        cache.clear()
        self.main = make_admin()
        self.desk = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)
        self.events = make_admin(Role.LOCAL_ADMIN, Team.EVENTS)
        self.asha = make_member("Asha Rout", college="SOA ITER", avatar="avatars/asha.jpg")

    # ------------------------------------------------------------------ Person 3's endpoints with a real token
    def test_a_member_token_reads_the_members_impact_and_logs_hours(self):
        c = bearer(self.asha.user)
        self.assertEqual(c.get("/api/v1/member/impact/").status_code, 200)
        r = c.post("/api/v1/member/log-hours/", {"title": "Teach", "pillar": "Education", "hours": 2, "date": "2026-11-20"}, format="json")
        self.assertIn(r.status_code, (200, 201), r.content)  # a camelCase body is read as written
        self.assertEqual(Contribution.objects.filter(member=self.asha).count(), 1)

    def test_the_scan_flow_with_real_tokens_end_to_end(self):
        event = make_event("Plantation drive")
        card = bearer(self.asha.user).get("/api/v1/member/qr/")  # the phone gets the member's secret and works the code out itself
        self.assertEqual(card.status_code, 200, card.content)
        self.assertEqual((card.json()["jaagoId"], card.json()["stepSeconds"]), (self.asha.jaago_id, 15))
        payload = attendance_payload(self.asha)
        scan = bearer(self.desk).post("/api/v1/attendance/scan/", {"payload": payload}, format="json")
        self.assertEqual(scan.status_code, 201, scan.content)
        self.assertEqual((scan.json()["name"], scan.json()["avatar"]), ("Asha Rout", "/media/avatars/asha.jpg"))
        self.assertEqual(Contribution.objects.get().event, event)
        # the same member scanned twice is a clean 409, not a second row
        again = bearer(self.desk).post("/api/v1/attendance/scan/", {"payload": payload}, format="json")
        self.assertEqual(again.status_code, 409)
        self.assertEqual(Contribution.objects.count(), 1)

    def test_the_main_admin_may_scan_too_and_the_events_team_may_not(self):
        make_event("Drive")
        payload = attendance_payload(self.asha)
        self.assertEqual(bearer(self.events).post("/api/v1/attendance/scan/", {"payload": payload}, format="json").status_code, 403)
        self.assertEqual(bearer(self.main).post("/api/v1/attendance/scan/", {"payload": payload}, format="json").status_code, 201)

    def test_roles_are_kept_apart_on_the_admin_endpoints(self):
        for who, expected in ((self.main, 200), (self.desk, 403), (self.events, 403), (self.asha.user, 403)):
            self.assertEqual(bearer(who).get("/api/v1/admin/verification/").status_code, expected, who.role)
        self.assertEqual(APIClient().get("/api/v1/admin/verification/").status_code, 401)

    # ------------------------------------------------------------------ Person 2's endpoints with a real token
    def test_person_2s_admin_api_takes_person_1s_token(self):
        body = dict(title="Joint Plantation", description="Plant trees", status="LIVE", date="2027-03-01", startTime="09:00:00",
                    venue="SUM Hospital", category="Environment", actionLabel="Register")
        self.assertEqual(bearer(self.main).post("/api/v1/admin/events/", body, format="json").status_code, 201)
        for who in (self.desk, self.events, self.asha.user):
            self.assertEqual(bearer(who).post("/api/v1/admin/events/", body, format="json").status_code, 403)
        self.assertEqual(APIClient().post("/api/v1/admin/events/", body, format="json").status_code, 401)

    def test_a_member_registers_with_a_real_token(self):
        event = make_event("Drive", "UPCOMING")
        r = bearer(self.asha.user).post(f"/api/v1/events/{event.pk}/register/")
        self.assertIn(r.status_code, (200, 201), r.content)

    # ------------------------------------------------------------------ Person 1's own endpoints beside them
    def test_person_1s_auth_me_is_camel_cased_and_mine_is_not_rewritten(self):
        me = bearer(self.asha.user).get("/api/v1/auth/me/").json()
        self.assertEqual((me["jaagoId"], me["needsOnboarding"], me["role"]), (self.asha.jaago_id, False, "member"))  # Person 1: snake -> camel
        impact = bearer(self.asha.user).get("/api/v1/member/impact/").json()
        self.assertTrue(all("_" not in k for k in impact), list(impact))  # Person 3: camelCase as written

    # ------------------------------------------------------------------ bad tokens
    def test_a_missing_garbled_or_wrong_realm_token_is_refused(self):
        url = "/api/v1/member/impact/"
        self.assertEqual(APIClient().get(url).status_code, 401)
        self.assertEqual(bearer(self.asha.user, token="not-a-token").get(url).status_code, 401)
        # a refresh token is never accepted as an access token
        self.assertEqual(bearer(self.asha.user, token=issue_tokens(self.asha.user)[1]).get(url).status_code, 401)
        # an admin's token does not open a member endpoint
        self.assertEqual(bearer(self.main).get(url).status_code, 403)

    def test_a_disabled_account_loses_access_at_once(self):
        token = issue_tokens(self.asha.user)[0]
        self.asha.user.is_active = False
        self.asha.user.save()
        self.assertEqual(bearer(self.asha.user, token=token).get("/api/v1/member/impact/").status_code, 401)

    # ------------------------------------------------------------------ Voices on Person 1's trust and disclaimer, end to end
    def test_the_whole_voices_path_from_founding_seed_to_a_post(self):
        m = self.asha
        # 1. the main admin seeds the founding member (Person 1's endpoint)
        r = bearer(self.main).post("/api/v1/admin/trust/founding/", {"jaagoIds": [m.jaago_id], "note": "Founder"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        # 2. the member accepts the disclaimer (Person 1's endpoint)
        r = bearer(m.user).post("/api/v1/member/disclaimer/", {"version": 1, "guidelines": True, "privacyPolicy": True, "recordsKept": True}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        # 3. access is now "trusted" (Person 3 reads both)
        access = bearer(m.user).get("/api/v1/community/access/").json()
        self.assertEqual((access["level"], access["canPost"]), ("trusted", True), access)
        # 4. and they can post
        r = bearer(m.user).post("/api/v1/community/posts/", {"kind": "Discussion", "theme": "Education", "title": "Hello Voices", "excerpt": "A first post."}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Post.objects.count(), 1)

    def test_a_vouched_member_is_pending_until_activities_then_posts(self):
        founder = make_member("Founder", college="SOA ITER", avatar="avatars/f.jpg")
        make_trusted(founder, self.main)
        accept_disclaimer(founder)
        newcomer = make_member("Newcomer", college="SOA ITER", avatar="avatars/n.jpg")
        accept_disclaimer(newcomer)
        r = bearer(founder.user).post("/api/v1/member/vouch/", {"jaagoId": newcomer.jaago_id, "regNo": newcomer.reg_no, "note": "Same class"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(bearer(newcomer.user).get("/api/v1/community/access/").json()["level"], "pending")
