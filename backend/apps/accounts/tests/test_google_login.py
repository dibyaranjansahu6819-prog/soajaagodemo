"""Task 1.4 — POST /api/v1/auth/google/ end to end, with Google's verification mocked at the
apps.accounts.google boundary (no live credentials, no network). The signature / expiry / audience
checks themselves are proven in test_google_verification.py.

    python manage.py test apps.accounts.tests.test_google_login
"""
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts import captcha, google
from apps.accounts.google import GoogleClaims
from apps.accounts.models import GoogleIdentity, MemberProfile, Role, Team, User
from apps.accounts.throttles import GoogleLoginRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, make_admin, make_member

URL = "/api/v1/auth/google/"
BODY = {"idToken": "SECRET-ID-TOKEN-VALUE", "captchaToken": "captcha-ok"}
CLAIMS = GoogleClaims(sub="g-sub-1", email="asha@example.com", name="Asha Rao")


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class GoogleLoginTests(TestCase):
    def setUp(self):
        cache.clear()
        captcha_patch = mock.patch("apps.accounts.captcha.verify_captcha", return_value=None)
        self.captcha = captcha_patch.start()
        self.addCleanup(captcha_patch.stop)
        self.client = APIClient()

    def login(self, claims=CLAIMS, body=None, **extra):
        """POST with Google verification mocked to return `claims` (or raise, if it is an exception)."""
        kwargs = {"side_effect": claims} if isinstance(claims, Exception) else {"return_value": claims}
        with mock.patch("apps.accounts.google.verify_google_id_token", **kwargs) as verify:
            self.verify = verify
            return self.client.post(URL, BODY if body is None else body, format="json", **extra)

    # ------------------------------------------------------------------ new member
    def test_new_member_is_created_and_needs_onboarding(self):
        response = self.login()
        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertTrue(body["needsOnboarding"])
        self.assertTrue(body["accessToken"])
        self.assertEqual(body["user"], {"id": mock.ANY, "email": "asha@example.com", "name": "Asha Rao", "role": "member"})
        user = User.objects.get(email="asha@example.com")
        self.assertEqual(user.role, Role.MEMBER)
        self.assertIsNone(user.team)
        self.assertTrue(user.is_active)
        self.assertFalse(user.has_usable_password())  # Google members have no password at all
        self.assertEqual(user.google_identity.sub, "g-sub-1")
        self.assertFalse(MemberProfile.objects.filter(user=user).exists())

    def test_name_email_and_role_come_only_from_the_verified_token(self):
        body = {**BODY, "email": "admin@example.com", "name": "Evil Admin", "role": "main_admin",
                "team": "events", "sub": "attacker-sub", "isActive": True, "emailVerified": True}
        response = self.login(body=body)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(User.objects.count(), 1)
        user = User.objects.get()
        self.assertEqual((user.email, user.role, user.team), ("asha@example.com", Role.MEMBER, None))
        self.assertEqual(user.google_identity.sub, "g-sub-1")
        self.assertEqual(user.google_identity.name, "Asha Rao")

    def test_the_verifier_receives_exactly_the_id_token_from_the_request(self):
        self.login()
        self.verify.assert_called_once_with("SECRET-ID-TOKEN-VALUE")

    # ------------------------------------------------------------------ session handling
    def test_access_token_is_in_the_body_and_works_for_authenticated_calls(self):
        token = self.login().json()["accessToken"]
        authed = APIClient()
        authed.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        response = authed.get("/api/v1/member/profile/")
        self.assertEqual(response.status_code, 404)  # authenticated as a member who has not onboarded yet
        self.assertIn("onboarding", response.json()["error"])

    def test_refresh_token_is_only_in_an_httponly_cookie_never_in_the_body(self):
        response = self.login()
        self.assertNotIn("refresh", response.content.decode().lower())
        cookie = response.cookies["jaago_refresh"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["path"], "/api/v1/auth/")
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertTrue(cookie["max-age"])
        refresh = RefreshToken(cookie.value)  # a genuine, verifiable refresh token...
        self.assertEqual(str(refresh["user_id"]), str(User.objects.get().pk))
        self.assertTrue(OutstandingToken.objects.filter(user=User.objects.get()).exists())  # ...tracked server-side

    @override_settings(REFRESH_COOKIE_SECURE=True)
    def test_cookie_is_marked_secure_when_configured(self):
        self.assertTrue(self.login().cookies["jaago_refresh"]["secure"])

    def test_response_is_not_cacheable(self):
        self.assertEqual(self.login()["Cache-Control"], "no-store")

    def test_a_stale_or_bogus_authorization_header_does_not_break_login(self):
        self.assertEqual(self.login(HTTP_AUTHORIZATION="Bearer garbage.token.here").status_code, 201)

    # ------------------------------------------------------------------ existing member
    def test_existing_member_signs_in_without_creating_a_second_account(self):
        first = self.login()
        again = self.login()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(GoogleIdentity.objects.count(), 1)
        self.assertEqual(first.json()["user"]["id"], again.json()["user"]["id"])
        self.assertTrue(again.json()["needsOnboarding"])  # still no profile

    def test_onboarded_member_gets_needs_onboarding_false(self):
        user = make_member("asha@example.com", name="Asha Rao")
        GoogleIdentity.objects.create(user=user, sub="g-sub-1", name="Asha Rao")
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["needsOnboarding"])
        self.assertEqual(response.json()["user"]["name"], "Asha Rao")

    def test_account_is_matched_by_sub_even_if_the_google_email_changed(self):
        self.login()
        response = self.login(GoogleClaims(sub="g-sub-1", email="asha.new@example.com", name="Asha"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(User.objects.get().email, "asha@example.com")  # login id is not silently rewritten

    def test_same_email_but_different_sub_does_not_take_over_an_existing_account(self):
        self.login()
        response = self.login(GoogleClaims(sub="a-different-google-account", email="asha@example.com", name="Mallory"))
        self.assertEqual(response.status_code, 409)
        self.assertNotIn("accessToken", response.json())
        self.assertNotIn("jaago_refresh", response.cookies)
        self.assertEqual(GoogleIdentity.objects.count(), 1)

    def test_existing_member_without_a_google_link_is_not_auto_linked(self):
        make_member("asha@example.com")  # e.g. an account created some other way
        response = self.login(GoogleClaims(sub="new-sub", email="asha@example.com", name="X"))
        self.assertEqual(response.status_code, 409)

    def test_disabled_member_cannot_sign_in(self):
        self.login()
        User.objects.update(is_active=False)
        response = self.login()
        self.assertEqual(response.status_code, 403)
        self.assertNotIn("jaago_refresh", response.cookies)
        self.assertNotIn("accessToken", response.json())

    # ------------------------------------------------------------------ admins
    def test_admin_accounts_can_never_sign_in_through_google(self):
        cases = [
            make_admin("main@example.com"),
            make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE),
            make_admin("events@example.com", Role.LOCAL_ADMIN, Team.EVENTS),
        ]
        for admin in cases:
            with self.subTest(admin=admin.email):
                before = (User.objects.count(), GoogleIdentity.objects.count())
                response = self.login(GoogleClaims(sub=f"sub-{admin.pk}", email=admin.email, name="Admin"))
                self.assertEqual(response.status_code, 403)
                self.assertIn("Admin accounts cannot sign in with Google", response.json()["error"])
                self.assertNotIn("accessToken", response.json())
                self.assertNotIn("jaago_refresh", response.cookies)
                self.assertEqual((User.objects.count(), GoogleIdentity.objects.count()), before)
                self.assertFalse(GoogleIdentity.objects.filter(user=admin).exists())  # never linked either
        self.assertEqual(AuditLog.objects.filter(action="auth.google_login_refused").count(), 3)

    def test_an_admin_with_a_google_identity_row_is_still_refused(self):
        admin = make_admin("main@example.com")
        GoogleIdentity.objects.create(user=admin, sub="g-admin", name="Boss")  # e.g. a member who was promoted
        response = self.login(GoogleClaims(sub="g-admin", email="main@example.com", name="Boss"))
        self.assertEqual(response.status_code, 403)
        self.assertNotIn("accessToken", response.json())

    # ------------------------------------------------------------------ rejected tokens
    def test_forged_expired_wrong_audience_and_unverified_tokens_are_all_401(self):
        # google.verify_google_id_token maps each of those causes to GoogleTokenInvalid
        # (proven with real signatures in test_google_verification.py).
        for _cause in ("forged", "expired", "wrong audience", "unverified email"):
            with self.subTest(cause=_cause):
                response = self.login(google.GoogleTokenInvalid())
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"error": "Google sign-in could not be verified. Please try again."})
                self.assertNotIn("jaago_refresh", response.cookies)
        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(OutstandingToken.objects.count(), 0)

    def test_rejection_does_not_reveal_why_and_does_not_echo_the_token(self):
        response = self.login(google.GoogleTokenInvalid("audience mismatch SECRET-ID-TOKEN-VALUE"))
        self.assertNotIn("SECRET-ID-TOKEN-VALUE", response.content.decode())
        self.assertNotIn("audience", response.content.decode().lower())

    def test_tokens_and_secrets_are_not_written_to_the_logs(self):
        with self.assertLogs(level="DEBUG") as logs:
            self.login(google.GoogleTokenInvalid("SECRET-ID-TOKEN-VALUE inside the library message"))
            self.login()
        joined = "\n".join(logs.output)
        self.assertNotIn("SECRET-ID-TOKEN-VALUE", joined)
        self.assertNotIn("captcha-ok", joined)
        for record in AuditLog.objects.all():
            self.assertNotIn("SECRET-ID-TOKEN-VALUE", str(record.extra))

    def test_google_being_unreachable_is_503_not_401(self):
        response = self.login(google.GoogleUnavailable())
        self.assertEqual(response.status_code, 503)
        self.assertEqual(User.objects.count(), 0)

    def test_missing_google_client_id_is_503_and_nothing_is_verified(self):
        with override_settings(GOOGLE_CLIENT_ID=""), mock.patch.object(google.google_id_token, "verify_oauth2_token") as library:
            response = self.client.post(URL, BODY, format="json")  # the REAL verify function, no mock
        self.assertEqual(response.status_code, 503)
        library.assert_not_called()
        self.assertEqual(User.objects.count(), 0)

    # ------------------------------------------------------------------ request validation
    def test_missing_blank_or_oversized_id_token_is_400_and_never_verified(self):
        for body in ({}, {"captchaToken": "x"}, {"idToken": ""}, {"idToken": "   "}, {"idToken": "x" * 5000},
                     {"idToken": None}, {"idToken": ["a"]}, {"idToken": {"a": 1}}):
            with self.subTest(body=str(body)[:40]):
                response = self.login(body=body)
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json())
                self.verify.assert_not_called()

    def test_only_post_is_allowed(self):
        for method in ("get", "put", "patch", "delete"):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(URL).status_code, 405)

    # ------------------------------------------------------------------ captcha integration point
    def test_captcha_is_checked_before_the_google_token(self):
        order = []
        self.captcha.side_effect = lambda *a, **k: order.append("captcha")
        with mock.patch("apps.accounts.google.verify_google_id_token", side_effect=lambda t: order.append("google") or CLAIMS):
            self.client.post(URL, BODY, format="json")
        self.assertEqual(order, ["captcha", "google"])
        self.captcha.assert_called_once()
        self.assertEqual(self.captcha.call_args.args[0], "captcha-ok")

    def test_failed_captcha_is_400_and_google_is_never_contacted(self):
        self.captcha.side_effect = captcha.CaptchaFailed()
        response = self.login()
        self.assertEqual(response.status_code, 400)
        self.verify.assert_not_called()
        self.assertEqual(User.objects.count(), 0)

    def test_unavailable_captcha_is_503_and_google_is_never_contacted(self):
        self.captcha.side_effect = captcha.CaptchaUnavailable()
        response = self.login()
        self.assertEqual(response.status_code, 503)
        self.verify.assert_not_called()

    def test_captcha_token_may_be_omitted_from_the_request_the_captcha_module_decides(self):
        self.login(body={"idToken": "t"})
        self.assertEqual(self.captcha.call_args.args[0], "")

    # ------------------------------------------------------------------ throttling
    def test_sign_in_is_throttled_per_ip_including_failed_attempts(self):
        with mock.patch.object(GoogleLoginRateThrottle, "THROTTLE_RATES", {"auth_google": "3/min"}):
            codes = [self.login(google.GoogleTokenInvalid()).status_code for _ in range(4)]
            other_ip = self.login(google.GoogleTokenInvalid(), REMOTE_ADDR="10.9.9.9").status_code
        self.assertEqual(codes, [401, 401, 401, 429])
        self.assertEqual(other_ip, 401)  # a different client is unaffected

    def test_throttled_response_uses_the_standard_error_shape(self):
        with mock.patch.object(GoogleLoginRateThrottle, "THROTTLE_RATES", {"auth_google": "1/min"}):
            self.login()
            response = self.login()
        self.assertEqual(response.status_code, 429)
        self.assertIn("Too many requests", response.json()["error"])

    # ------------------------------------------------------------------ audit trail
    def test_signup_and_login_are_audited_without_secrets(self):
        self.login()
        self.login()
        actions = list(AuditLog.objects.order_by("id").values_list("action", flat=True))
        self.assertEqual(actions, ["auth.google_signup", "auth.google_login"])


class GoogleLoginCaptchaGateTests(TestCase):
    """The real captcha module (NOT mocked): Day 2 must fail closed."""

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        # Hermetic: no secret configured (whatever the developer's .env holds) and no network call.
        override = override_settings(CAPTCHA_PROVIDER="turnstile", TURNSTILE_SECRET="", RECAPTCHA_SECRET="")
        override.enable()
        self.addCleanup(override.disable)
        post_patch = mock.patch("apps.accounts.captcha.requests.post", side_effect=AssertionError("no network in tests"))
        post_patch.start()
        self.addCleanup(post_patch.stop)

    def post_with_valid_google_token(self):
        with mock.patch("apps.accounts.google.verify_google_id_token", return_value=CLAIMS):
            return self.client.post(URL, BODY, format="json")

    def test_without_the_dev_bypass_and_without_a_secret_login_is_refused(self):
        response = self.post_with_valid_google_token()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(User.objects.count(), 0)

    @override_settings(CAPTCHA_DEV_BYPASS=True)  # DEBUG is False in the test runner
    def test_bypass_is_ignored_when_debug_is_off(self):
        self.assertEqual(self.post_with_valid_google_token().status_code, 503)
        self.assertEqual(User.objects.count(), 0)

    @override_settings(CAPTCHA_DEV_BYPASS=True, DEBUG=True)
    def test_bypass_works_only_in_local_development(self):
        with self.assertLogs("apps.accounts.captcha", level="WARNING") as logs:
            response = self.post_with_valid_google_token()
        self.assertEqual(response.status_code, 201)
        self.assertIn("NOT BEING VERIFIED", logs.output[0])  # loud, never silent

    @override_settings(CAPTCHA_DEV_BYPASS=False, DEBUG=True)
    def test_debug_alone_does_not_skip_the_captcha(self):
        self.assertEqual(self.post_with_valid_google_token().status_code, 503)

    def test_verify_captcha_never_reports_success_on_its_own(self):
        with self.assertRaises(captcha.CaptchaUnavailable):
            captcha.verify_captcha("any-token-at-all")
        with self.assertRaises(captcha.CaptchaFailed):  # a missing token is a 400 (work plan 1.6), not a pass
            captcha.verify_captcha("")
