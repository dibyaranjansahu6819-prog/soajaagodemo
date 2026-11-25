"""Task 1.6 — POST /api/v1/member/onboarding/. The captcha provider is mocked at
apps.accounts.captcha.verify_captcha (its own behaviour is proven in test_captcha.py); one test
runs the real function with requests.post mocked to prove the wiring. No network anywhere.

    python manage.py test apps.accounts.tests.test_onboarding
"""
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts import captcha
from apps.accounts.models import MemberProfile, Role, Team, User
from apps.accounts.throttles import OnboardingRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, client_for, make_admin, make_member

REAL_VERIFY = captcha.verify_captcha  # captured before setUp replaces it with a mock
URL = "/api/v1/member/onboarding/"
BODY = {
    "type": "student", "name": "Asha Rao", "age": 20, "profession": "Student", "mobile": "98765 43210",
    "college": "SOA University", "branch": "CSE", "semester": 3, "regNo": "2301010042",
    "captchaToken": "captcha-ok",
}


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class OnboardingTests(TestCase):
    def setUp(self):
        cache.clear()
        patch = mock.patch("apps.accounts.captcha.verify_captcha", return_value=None)
        self.captcha = patch.start()
        self.addCleanup(patch.stop)
        # The real limit (10/hour) is exercised in test_attempts_are_throttled_per_member only.
        rate = mock.patch.object(OnboardingRateThrottle, "THROTTLE_RATES", {"onboarding": "1000/min"})
        rate.start()
        self.addCleanup(rate.stop)
        self.user = make_member("asha@example.com", profile=False)
        self.client = client_for(self.user)

    def post(self, client=None, **overrides):
        body = {**BODY, **overrides}
        for key in [k for k, v in overrides.items() if v is ...]:
            body.pop(key)  # `field=...` removes the field from the request
        return (client or self.client).post(URL, body, format="json")

    # ------------------------------------------------------------------ success
    def test_member_is_onboarded_and_gets_their_profile(self):
        response = self.post()
        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertRegex(body["jaagoId"], r"^JG-\d{4}-\d{4,}$")
        self.assertEqual(
            {k: body[k] for k in ("type", "name", "age", "profession", "mobile", "college", "branch", "semester", "regNo", "email")},
            {"type": "student", "name": "Asha Rao", "age": 20, "profession": "Student", "mobile": "9876543210",
             "college": "SOA University", "branch": "CSE", "semester": 3, "regNo": "2301010042", "email": "asha@example.com"},
        )
        profile = MemberProfile.objects.get(user=self.user)
        self.assertEqual((profile.member_type, profile.age, profile.profession), ("student", 20, "Student"))
        self.assertEqual(profile.jaago_id, body["jaagoId"])
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_non_students_do_not_need_college_or_branch(self):
        response = self.post(type="volunteer", profession="Teacher", college=..., branch=...)
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(MemberProfile.objects.get().college, "")

    def test_after_onboarding_me_says_no_onboarding_needed_and_profile_is_readable(self):
        self.post()
        me = self.client.get("/api/v1/auth/me/").json()
        self.assertFalse(me["needsOnboarding"])
        self.assertEqual(me["jaagoId"], MemberProfile.objects.get().jaago_id)
        self.assertEqual(self.client.get("/api/v1/member/profile/").status_code, 200)

    def test_onboarding_is_audited_without_private_data(self):
        self.post()
        record = AuditLog.objects.get(action="member.onboarding")
        self.assertEqual(record.actor, self.user)
        text = f"{record.target} {record.extra}"
        for private in ("2301010042", "9876543210", "captcha-ok"):
            self.assertNotIn(private, text)

    def test_no_points_or_scores_are_created_or_returned(self):
        body = self.post().json()
        for key in ("score", "points", "profileBonusClaimed", "bonus"):
            self.assertNotIn(key, body)

    # ------------------------------------------------------------------ server-owned fields
    def test_clients_cannot_set_server_owned_fields(self):
        evil = {"role": "main_admin", "team": "events", "status": "approved", "isActive": False,
                "jaagoId": "JG-1999-0001", "joinedAt": "1999-01-01", "email": "boss@example.com",
                "userId": 999, "id": 999, "user": 999, "isLeader": True, "score": 500}
        response = self.post(**evil)
        self.assertEqual(response.status_code, 201)
        profile = MemberProfile.objects.get()
        self.assertNotEqual(profile.jaago_id, "JG-1999-0001")
        self.assertNotEqual(str(profile.joined_at), "1999-01-01")
        self.assertEqual(profile.user, self.user)
        self.user.refresh_from_db()
        self.assertEqual((self.user.role, self.user.team, self.user.email, self.user.is_active),
                         (Role.MEMBER, None, "asha@example.com", True))
        self.assertEqual(User.objects.count(), 1)

    # ------------------------------------------------------------------ authentication / roles
    def test_unauthenticated_is_401(self):
        response = APIClient().post(URL, BODY, format="json")
        self.assertEqual(response.status_code, 401)
        self.captcha.assert_not_called()

    def test_all_admin_roles_are_403_and_nothing_is_created(self):
        for admin in (make_admin("m@example.com"),
                      make_admin("a@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE),
                      make_admin("e@example.com", Role.LOCAL_ADMIN, Team.EVENTS)):
            with self.subTest(role=admin.role, team=admin.team):
                self.assertEqual(self.post(client_for(admin)).status_code, 403)
        self.assertEqual(MemberProfile.objects.count(), 0)
        self.captcha.assert_not_called()

    def test_disabled_member_is_refused(self):
        client = client_for(self.user)
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.post(client).status_code, 401)
        self.assertEqual(MemberProfile.objects.count(), 0)

    def test_only_post_is_allowed(self):
        for method in ("get", "put", "patch", "delete"):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(URL).status_code, 405)

    # ------------------------------------------------------------------ captcha
    def test_the_captcha_function_receives_the_token_and_the_request(self):
        self.post()
        self.captcha.assert_called_once()
        self.assertEqual(self.captcha.call_args.args[0], "captcha-ok")
        self.assertIsNotNone(self.captcha.call_args.args[1])

    def test_failed_captcha_is_400_and_nothing_is_created(self):
        self.captcha.side_effect = captcha.CaptchaFailed()
        response = self.post()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": "Captcha verification failed."})
        self.assertEqual(MemberProfile.objects.count(), 0)

    def test_missing_captcha_token_is_400_through_the_real_verifier(self):
        self.captcha.side_effect = None
        with mock.patch("apps.accounts.captcha.verify_captcha", wraps=REAL_VERIFY), \
                mock.patch("apps.accounts.captcha.requests.post") as post, \
                override_settings(TURNSTILE_SECRET="s", CAPTCHA_PROVIDER="turnstile", CAPTCHA_DEV_BYPASS=False):
            for body in ({"captchaToken": ...}, {"captchaToken": ""}, {"captchaToken": "  "}):
                with self.subTest(body=str(body)):
                    response = self.post(**body)
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json(), {"error": "Captcha verification failed."})
            post.assert_not_called()
        self.assertEqual(MemberProfile.objects.count(), 0)

    def test_real_verifier_with_a_provider_rejection_is_400_and_acceptance_is_201(self):
        reject = mock.Mock(status_code=200, json=lambda: {"success": False, "error-codes": ["invalid-input-response"]})
        accept = mock.Mock(status_code=200, json=lambda: {"success": True})
        with mock.patch("apps.accounts.captcha.verify_captcha", wraps=REAL_VERIFY), \
                override_settings(TURNSTILE_SECRET="s", CAPTCHA_PROVIDER="turnstile", CAPTCHA_DEV_BYPASS=False):
            with mock.patch("apps.accounts.captcha.requests.post", return_value=reject):
                self.assertEqual(self.post().status_code, 400)
            with mock.patch("apps.accounts.captcha.requests.post", return_value=accept):
                self.assertEqual(self.post().status_code, 201)

    def test_provider_unavailable_is_503_and_nothing_is_created(self):
        self.captcha.side_effect = captcha.CaptchaUnavailable()
        response = self.post()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(MemberProfile.objects.count(), 0)

    def test_invalid_input_never_spends_a_captcha_check(self):
        self.assertEqual(self.post(semester=9).status_code, 400)
        self.captcha.assert_not_called()

    def test_captcha_runs_before_the_regno_uniqueness_check(self):
        make_member("other@example.com", reg_no="2301010042", mobile="9000000000")
        self.captcha.side_effect = captcha.CaptchaFailed()
        self.assertEqual(self.post().status_code, 400)  # not 409: a bot learns nothing about taken regNos

    # ------------------------------------------------------------------ field validation
    def test_invalid_fields_are_400_with_per_field_messages(self):
        cases = {
            "type": ["teacher", "", None, "STUDENT", 1],
            "name": [..., "", " ", "A", "x" * 121, None],
            "age": [..., 12, 101, -5, 0, "abc", None, 20.5, True],
            "profession": [..., "", " ", "x" * 101, None],
            "mobile": [..., "", "12345", "1" * 16, "98765abcde", "+", None],
            "semester": [..., 0, 9, -1, "x", None, 3.5],
            "regNo": [..., "", "2301-010042", "٢٣٠١٠١٠٠٤٢", "2301 010042", "x" * 65, None],
        }
        for field, values in cases.items():
            for value in values:
                with self.subTest(field=field, value=repr(value)[:25]):
                    response = self.post(**{field: value})
                    self.assertEqual(response.status_code, 400, response.content)
                    body = response.json()
                    self.assertIn("error", body)
                    self.assertIn(field, body["fields"])
        self.assertEqual(MemberProfile.objects.count(), 0)
        self.captcha.assert_not_called()

    def test_semester_1_to_8_and_age_13_to_100_boundaries_are_accepted(self):
        for index, (semester, age) in enumerate(((1, 13), (8, 100))):
            with self.subTest(semester=semester, age=age):
                user = make_member(f"b{index}@example.com", profile=False)
                response = self.post(client_for(user), semester=semester, age=age, regNo=f"23010100{index}0", mobile=f"90000000{index}0")
                self.assertEqual(response.status_code, 201, response.content)

    def test_students_must_give_college_and_branch(self):
        for field in ("college", "branch"):
            for value in (..., "", "   "):
                with self.subTest(field=field, value=repr(value)):
                    response = self.post(**{field: value})
                    self.assertEqual(response.status_code, 400)
                    self.assertIn(field, response.json()["fields"])

    def test_mobile_is_normalised_and_regno_is_trimmed(self):
        response = self.post(mobile="+91 98765-43210", regNo=" 2301010042 ")
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["mobile"], "+919876543210")
        self.assertEqual(response.json()["regNo"], "2301010042")

    def test_malformed_bodies_are_400_not_500(self):
        for payload in ([], "text", 5, None):
            with self.subTest(payload=repr(payload)):
                self.assertEqual(self.client.post(URL, payload, format="json").status_code, 400)

    # ------------------------------------------------------------------ duplicates
    def test_duplicate_regno_is_409_and_creates_nothing(self):
        make_member("other@example.com", reg_no="2301010042", mobile="9000000000")
        response = self.post()
        self.assertEqual(response.status_code, 409)
        self.assertIn("registration number", response.json()["error"].lower())
        self.assertFalse(MemberProfile.objects.filter(user=self.user).exists())
        self.assertNotIn("other@example.com", response.content.decode())  # the owner is never revealed

    def test_a_failed_attempt_does_not_burn_a_jaago_id(self):
        make_member("other@example.com", reg_no="2301010042", mobile="9000000000")
        self.post()  # 409
        ok = self.post(regNo="2301010099")
        self.assertEqual(ok.status_code, 201)
        ids = sorted(MemberProfile.objects.values_list("jaago_id", flat=True))
        self.assertEqual(ids[-1].split("-")[-1], "0002")  # contiguous: 0001 (other) then 0002

    def test_repeat_onboarding_is_409_and_keeps_the_original_profile(self):
        self.assertEqual(self.post().status_code, 201)
        original = MemberProfile.objects.get()
        response = self.post(name="Someone Else", regNo="2301010077")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json(), {"error": "You have already completed onboarding."})
        self.assertEqual(MemberProfile.objects.count(), 1)
        refreshed = MemberProfile.objects.get()
        self.assertEqual((refreshed.name, refreshed.reg_no, refreshed.jaago_id),
                         (original.name, original.reg_no, original.jaago_id))

    def test_repeat_onboarding_does_not_spend_a_captcha_check(self):
        self.post()
        self.captcha.reset_mock()
        self.post()
        self.captcha.assert_not_called()

    def test_a_member_with_an_existing_profile_from_elsewhere_cannot_onboard(self):
        member = make_member("done@example.com")  # profile created by services directly
        self.assertEqual(self.post(client_for(member), regNo="2301010088").status_code, 409)

    # ------------------------------------------------------------------ abuse / privacy
    def test_attempts_are_throttled_per_member(self):
        with mock.patch.object(OnboardingRateThrottle, "THROTTLE_RATES", {"onboarding": "3/min"}):
            codes = [self.post(semester=9).status_code for _ in range(4)]
            other = self.post(client_for(make_member("x@example.com", profile=False)), semester=9).status_code
        self.assertEqual(codes, [400, 400, 400, 429])
        self.assertEqual(other, 400)  # another member is unaffected

    def test_private_values_and_tokens_are_not_written_to_the_logs(self):
        with self.assertLogs(level="DEBUG") as logs:
            import logging

            logging.getLogger("apps.accounts").info("probe")
            self.post()
            self.post()  # 409
        joined = "\n".join(logs.output)
        for private in ("2301010042", "9876543210", "captcha-ok"):
            self.assertNotIn(private, joined)

    def test_another_member_cannot_read_the_new_profiles_private_fields(self):
        self.post()
        profile = MemberProfile.objects.get()
        stranger = client_for(make_member("stranger@example.com", reg_no="2301010055", mobile="9111111111"))
        self.assertEqual(stranger.get(f"/api/v1/members/{profile.pk}/profile/").status_code, 403)
