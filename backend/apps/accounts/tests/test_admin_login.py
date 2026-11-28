"""Task 1.7 — POST /api/v1/auth/admin/login/, lockout, admin sessions (own cookie + realm) and the
temporary-password change. The captcha provider is mocked at apps.accounts.captcha.verify_captcha; no
network anywhere.

    python manage.py test apps.accounts.tests.test_admin_login
"""
from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.test import APIClient, APIRequestFactory, force_authenticate
from rest_framework.views import APIView
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.accounts import captcha
from apps.accounts.models import Role, Team, User
from apps.accounts.permissions import IsAttendanceAdmin, IsMainAdmin
from apps.accounts.sessions import issue_tokens
from apps.accounts.throttles import AdminLoginRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, make_admin, make_member

LOGIN = "/api/v1/auth/admin/login/"
REFRESH = "/api/v1/auth/admin/refresh/"
LOGOUT = "/api/v1/auth/admin/logout/"
CHANGE = "/api/v1/auth/admin/change-password/"
CSRF = "/api/v1/auth/csrf/"
PASSWORD = "a-long-test-password"  # what helpers.make_admin sets
COOKIE = "jaago_admin_refresh"
GENERIC = "Invalid email or password, or the account is temporarily locked."


@override_settings(PASSWORD_HASHERS=FAST_HASHER, ADMIN_PASSWORD_LOGIN_ENABLED=True)  # the old sign-in is off by default
class AdminTestBase(TestCase):
    def setUp(self):
        cache.clear()
        patch = mock.patch("apps.accounts.captcha.verify_captcha", return_value=None)
        self.captcha = patch.start()
        self.addCleanup(patch.stop)
        rate = mock.patch.object(AdminLoginRateThrottle, "THROTTLE_RATES", {"auth_admin": "1000/min"})
        rate.start()
        self.addCleanup(rate.stop)
        self.client = APIClient(enforce_csrf_checks=True)
        self.main = make_admin("main@example.com")
        self.attendance = make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)
        self.events = make_admin("events@example.com", Role.LOCAL_ADMIN, Team.EVENTS)

    def login(self, email="main@example.com", password=PASSWORD, client=None, **meta):
        body = {"email": email, "password": password, "captchaToken": "captcha-ok"}
        return (client or self.client).post(LOGIN, body, format="json", **meta)  # meta: REMOTE_ADDR=...

    def csrf(self, client=None):
        return {"HTTP_X_CSRFTOKEN": (client or self.client).get(CSRF).json()["csrfToken"]}

    def reload(self, user):
        return User.objects.get(pk=user.pk)


class AdminLoginTests(AdminTestBase):
    def test_each_admin_role_can_sign_in(self):
        for user in (self.main, self.attendance, self.events):
            with self.subTest(email=user.email):
                response = self.login(user.email, client=APIClient())
                self.assertEqual(response.status_code, 200, response.content)
                body = response.json()
                self.assertEqual(body["user"], {"id": user.pk, "email": user.email, "name": "", "role": user.role, "team": user.team})
                self.assertFalse(body["mustChangePassword"])
                self.assertEqual(AccessToken(body["accessToken"])["realm"], "admin")

    def test_admin_session_uses_its_own_cookie_and_never_the_member_cookie(self):
        response = self.login()
        self.assertNotIn("jaago_refresh", response.cookies)
        cookie = response.cookies[COOKIE]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["path"], "/api/v1/auth/admin/")
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertTrue(cookie["max-age"])
        self.assertEqual(RefreshToken(cookie.value)["realm"], "admin")
        self.assertNotIn(cookie.value, response.content.decode())  # never in the body
        self.assertEqual(response["Cache-Control"], "no-store")

    @override_settings(REFRESH_COOKIE_SECURE=True)
    def test_cookie_is_secure_when_configured(self):
        self.assertTrue(self.login().cookies[COOKIE]["secure"])

    def test_the_access_token_works_for_me_and_is_audited(self):
        token = self.login().json()["accessToken"]
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(client.get("/api/v1/auth/me/").json()["role"], "main_admin")
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_login", actor=self.main).exists())

    def test_email_is_case_and_space_insensitive(self):
        self.assertEqual(self.login("  MAIN@Example.COM ").status_code, 200)

    def test_members_cannot_use_the_admin_login_even_with_a_password(self):
        member = make_member("asha@example.com")
        member.set_password(PASSWORD)
        member.save()
        response = self.login("asha@example.com")
        self.assertEqual(response.status_code, 401)
        self.assertNotIn(COOKIE, response.cookies)

    def test_every_failure_gives_the_same_401_so_nothing_can_be_enumerated(self):
        disabled = make_admin("off@example.com", Role.LOCAL_ADMIN, Team.EVENTS)
        User.objects.filter(pk=disabled.pk).update(is_active=False)
        locked = make_admin("locked@example.com")
        User.objects.filter(pk=locked.pk).update(locked_until=timezone.now() + timedelta(minutes=5))
        make_member("asha@example.com")
        cases = {
            "wrong password": ("main@example.com", "wrong-password-1"),
            "unknown email": ("nobody@example.com", PASSWORD),
            "member email": ("asha@example.com", PASSWORD),
            "disabled, right password": ("off@example.com", PASSWORD),
            "locked, right password": ("locked@example.com", PASSWORD),
        }
        for label, (email, password) in cases.items():
            with self.subTest(label):
                response = self.login(email, password)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"error": GENERIC})
                self.assertNotIn(COOKIE, response.cookies)
                self.assertNotIn("accessToken", response.json())

    def test_a_password_hash_is_checked_even_for_unknown_accounts(self):
        with mock.patch("apps.accounts.admin_auth.check_password") as check:
            self.login("nobody@example.com")
        check.assert_called_once()

    def test_a_disabled_account_with_the_right_password_is_refused_and_not_counted(self):
        User.objects.filter(pk=self.events.pk).update(is_active=False)
        self.assertEqual(self.login("events@example.com").status_code, 401)
        self.assertEqual(self.reload(self.events).failed_login_count, 0)

    # ------------------------------------------------------------------ captcha
    def test_captcha_runs_before_credentials_are_looked_at(self):
        order = []
        self.captcha.side_effect = lambda *a, **k: order.append("captcha")
        with mock.patch("apps.accounts.admin_auth.authenticate_admin",
                        side_effect=lambda *a, **k: order.append("auth") or self.main):
            self.login()
        self.assertEqual(order, ["captcha", "auth"])
        self.assertEqual(self.captcha.call_args.args[0], "captcha-ok")

    def test_failed_captcha_is_400_and_no_password_attempt_is_counted(self):
        self.captcha.side_effect = captcha.CaptchaFailed()
        with mock.patch("apps.accounts.admin_auth.authenticate_admin") as authenticate:
            response = self.login(password="wrong-password-1")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": "Captcha verification failed."})
        authenticate.assert_not_called()
        self.assertEqual(self.reload(self.main).failed_login_count, 0)

    def test_missing_captcha_token_is_400_through_the_real_verifier(self):
        with mock.patch("apps.accounts.captcha.verify_captcha", wraps=REAL_VERIFY), \
                mock.patch("apps.accounts.captcha.requests.post") as post, \
                override_settings(TURNSTILE_SECRET="s", CAPTCHA_PROVIDER="turnstile", CAPTCHA_DEV_BYPASS=False):
            response = self.client.post(LOGIN, {"email": "main@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(response.status_code, 400)
        post.assert_not_called()

    def test_unavailable_captcha_is_503(self):
        self.captcha.side_effect = captcha.CaptchaUnavailable()
        self.assertEqual(self.login().status_code, 503)

    # ------------------------------------------------------------------ input and abuse
    def test_bad_input_is_400_and_never_checks_the_captcha(self):
        for body in ({}, {"email": "a@b.co"}, {"password": "x"}, {"email": "", "password": "x"},
                     {"email": "a@b.co", "password": ""}, {"email": "x" * 300, "password": "x"},
                     {"email": "a@b.co", "password": "x" * 129}, {"email": ["a"], "password": "x"},
                     {"email": "a@b.co", "password": None}):
            with self.subTest(body=str(body)[:40]):
                self.assertEqual(self.client.post(LOGIN, body, format="json").status_code, 400)
        self.captcha.assert_not_called()

    def test_only_post_is_allowed(self):
        for method in ("get", "put", "patch", "delete"):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(LOGIN).status_code, 405)

    def test_login_is_throttled_per_ip(self):
        with mock.patch.object(AdminLoginRateThrottle, "THROTTLE_RATES", {"auth_admin": "3/min"}):
            codes = [self.login(password="wrong-password-1").status_code for _ in range(4)]
            other_ip = self.login(password="wrong-password-1", REMOTE_ADDR="10.9.9.9").status_code
        self.assertEqual(codes, [401, 401, 401, 429])
        self.assertEqual(other_ip, 401)

    def test_passwords_and_tokens_never_reach_logs_audit_or_responses(self):
        secret = "S3cret-Typed-Password"
        with self.assertLogs(level="DEBUG") as logs:
            import logging

            logging.getLogger("apps.accounts").info("probe")
            wrong = self.login(password=secret)
            ok = self.login()
        joined = "\n".join(logs.output) + wrong.content.decode()
        self.assertNotIn(secret, joined)
        self.assertNotIn(PASSWORD, "\n".join(logs.output))
        for record in AuditLog.objects.all():
            self.assertNotIn(secret, f"{record.target} {record.extra}")
            self.assertNotIn(PASSWORD, f"{record.target} {record.extra}")
        self.assertNotIn(PASSWORD, ok.content.decode())


REAL_VERIFY = captcha.verify_captcha


class LockoutTests(AdminTestBase):
    def bad_logins(self, times, email="events@example.com"):
        return [self.login(email, "wrong-password-1").status_code for _ in range(times)]

    def test_four_failures_do_not_lock(self):
        self.assertEqual(self.bad_logins(4), [401] * 4)
        self.assertEqual(self.login("events@example.com").status_code, 200)

    def test_the_fifth_failure_locks_for_15_minutes_even_against_the_right_password(self):
        self.assertEqual(self.bad_logins(5), [401] * 5)
        user = self.reload(self.events)
        self.assertGreater(user.locked_until, timezone.now() + timedelta(minutes=14))
        self.assertLess(user.locked_until, timezone.now() + timedelta(minutes=16))
        response = self.login("events@example.com")  # correct password, locked
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json(), {"error": GENERIC})
        self.assertNotIn(COOKIE, response.cookies)

    def test_locked_attempts_do_not_extend_the_lock(self):
        self.bad_logins(5)
        before = self.reload(self.events).locked_until
        self.bad_logins(3)
        self.assertEqual(self.reload(self.events).locked_until, before)

    def test_lock_expires_by_itself_and_login_works_again(self):
        self.bad_logins(5)
        User.objects.filter(pk=self.events.pk).update(locked_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.login("events@example.com").status_code, 200)
        user = self.reload(self.events)
        self.assertIsNone(user.locked_until)
        self.assertEqual(user.failed_login_count, 0)

    def test_after_a_lock_runs_out_there_is_a_fresh_allowance(self):
        self.bad_logins(5)
        User.objects.filter(pk=self.events.pk).update(locked_until=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.bad_logins(4), [401] * 4)  # 4 failures after the lock ran out: not locked again
        user = self.reload(self.events)
        self.assertFalse(user.locked_until and user.locked_until > timezone.now())
        self.assertEqual(self.login("events@example.com").status_code, 200)

    def test_a_success_resets_the_counter(self):
        self.bad_logins(4)
        self.assertEqual(self.reload(self.events).failed_login_count, 4)
        self.assertEqual(self.login("events@example.com").status_code, 200)
        self.assertEqual(self.reload(self.events).failed_login_count, 0)
        self.bad_logins(4)
        self.assertIsNone(self.reload(self.events).locked_until)  # 4 + 4 failures were never "5 in a row"

    def test_lockout_is_per_account_not_global(self):
        self.bad_logins(5)
        self.assertEqual(self.login("scan@example.com").status_code, 200)
        self.assertEqual(self.login("main@example.com").status_code, 200)

    def test_lockout_is_stored_in_the_database_not_in_the_client_or_process(self):
        self.bad_logins(5)
        fresh_client = APIClient()
        self.assertEqual(self.login("events@example.com", client=fresh_client).status_code, 401)
        self.assertIsNotNone(self.reload(self.events).locked_until)

    def test_unknown_emails_create_no_state_and_do_not_lock_anyone(self):
        for _ in range(10):
            self.login("nobody@example.com", "wrong-password-1")
        self.assertEqual(User.objects.filter(locked_until__isnull=False).count(), 0)

    def test_lockouts_and_failures_are_audited_without_passwords(self):
        self.bad_logins(5)
        self.login("events@example.com")  # blocked while locked
        actions = list(AuditLog.objects.order_by("id").values_list("action", flat=True))
        self.assertEqual(actions.count("auth.admin_login_failed"), 5)
        self.assertEqual(actions.count("auth.admin_locked"), 1)
        self.assertEqual(actions.count("auth.admin_login_blocked"), 1)
        locked = AuditLog.objects.get(action="auth.admin_locked")
        self.assertEqual(locked.target, f"accounts.user:{self.events.pk}")
        self.assertIsNotNone(locked.ip_address)
        self.assertNotIn("wrong-password-1", str([r.extra for r in AuditLog.objects.all()]))

    @override_settings(ADMIN_LOGIN_MAX_FAILURES=2, ADMIN_LOCKOUT_MINUTES=1)
    def test_limits_come_from_settings(self):
        self.bad_logins(2)
        user = self.reload(self.events)
        self.assertLess(user.locked_until, timezone.now() + timedelta(minutes=2))


class AdminSessionTests(AdminTestBase):
    def sign_in(self, user=None):
        user = user or self.attendance
        response = self.login(user.email)
        self.assertEqual(response.status_code, 200)
        return response.cookies[COOKIE].value

    def test_admin_refresh_rotates_and_the_old_token_dies(self):
        old = self.sign_in()
        response = self.client.post(REFRESH, **self.csrf())
        self.assertEqual(response.status_code, 200, response.content)
        new = response.cookies[COOKIE]
        self.assertNotEqual(new.value, old)
        self.assertEqual(new["path"], "/api/v1/auth/admin/")
        self.assertTrue(new["httponly"])
        self.assertEqual(RefreshToken(new.value)["realm"], "admin")
        self.assertEqual(AccessToken(response.json()["accessToken"])["realm"], "admin")
        self.client.cookies[COOKIE] = old
        self.assertEqual(self.client.post(REFRESH, **self.csrf()).status_code, 401)  # single use

    def test_admin_refresh_and_logout_need_csrf(self):
        self.sign_in()
        self.assertEqual(self.client.post(REFRESH).status_code, 403)
        self.assertEqual(self.client.post(LOGOUT).status_code, 403)
        self.assertEqual(BlacklistedToken.objects.count(), 0)

    def test_admin_logout_invalidates_the_refresh_token_and_clears_the_admin_cookie(self):
        old = self.sign_in()
        response = self.client.post(LOGOUT, **self.csrf())
        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.cookies[COOKIE].value, "")
        self.assertEqual(response.cookies[COOKIE]["path"], "/api/v1/auth/admin/")
        self.assertTrue(AuditLog.objects.filter(action="auth.logout", actor=self.attendance).exists())
        self.client.cookies[COOKIE] = old
        self.assertEqual(self.client.post(REFRESH, **self.csrf()).status_code, 401)

    def test_a_member_refresh_token_does_not_work_on_the_admin_endpoint(self):
        _, member_refresh = issue_tokens(make_member("asha@example.com"))
        self.client.cookies[COOKIE] = member_refresh
        self.assertEqual(self.client.post(REFRESH, **self.csrf()).status_code, 401)
        self.assertEqual(BlacklistedToken.objects.count(), 0)

    def test_an_admin_refresh_token_does_not_work_on_the_member_endpoint(self):
        self.sign_in()
        self.client.cookies["jaago_refresh"] = self.client.cookies[COOKIE].value
        self.assertEqual(self.client.post("/api/v1/auth/refresh/", **self.csrf()).status_code, 401)

    def test_member_logout_endpoint_does_not_touch_the_admin_session(self):
        self.sign_in()
        self.assertEqual(self.client.post("/api/v1/auth/logout/", **self.csrf()).status_code, 204)
        self.assertEqual(BlacklistedToken.objects.count(), 0)

    def test_disabled_admin_cannot_refresh(self):
        self.sign_in()
        User.objects.filter(pk=self.attendance.pk).update(is_active=False)
        self.assertEqual(self.client.post(REFRESH, **self.csrf()).status_code, 401)

    def test_member_access_tokens_are_refused_by_admin_pinned_endpoints(self):
        member = make_member("asha@example.com")
        access, _ = issue_tokens(member)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        for url in ("/api/v1/admin/local-admins/", "/api/v1/admin/members/"):
            with self.subTest(url=url):
                self.assertEqual(client.get(url).status_code, 401)

    def test_admin_access_tokens_never_open_member_endpoints(self):
        access, _ = issue_tokens(self.main)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(client.get("/api/v1/member/profile/").status_code, 403)
        self.assertEqual(client.post("/api/v1/member/onboarding/", {}, format="json").status_code, 403)

    def test_the_admin_cookie_path_covers_every_admin_session_endpoint(self):
        from django.conf import settings

        path = settings.ADMIN_REFRESH_COOKIE_PATH
        self.assertEqual(path, "/api/v1/auth/admin/")
        for url in (LOGIN, REFRESH, LOGOUT, CHANGE):
            self.assertTrue(url.startswith(path), url)
        self.assertNotEqual(settings.ADMIN_REFRESH_COOKIE_NAME, settings.REFRESH_COOKIE_NAME)


class PasswordChangeTests(AdminTestBase):
    NEW = "A-brand-new-passphrase-42"

    def temp_admin(self):
        """A local admin on a temporary password, exactly as the main admin's appointment creates one."""
        user = make_admin("temp@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)
        User.objects.filter(pk=user.pk).update(must_change_password=True)
        return user

    def bearer(self, token):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        return client

    def test_login_reports_that_a_change_is_required(self):
        self.temp_admin()
        self.assertTrue(self.login("temp@example.com").json()["mustChangePassword"])

    def test_until_changed_the_admin_may_only_change_the_password_see_me_and_sign_out(self):
        self.temp_admin()
        login = self.login("temp@example.com")
        client = self.bearer(login.json()["accessToken"])
        self.assertEqual(client.get("/api/v1/auth/me/").status_code, 200)
        self.assertTrue(client.get("/api/v1/auth/me/").json()["mustChangePassword"])
        self.assertEqual(self.client.post(LOGOUT, **self.csrf()).status_code, 204)

    def test_every_other_admin_class_refuses_a_flagged_admin_but_marked_views_stay_open(self):
        flagged = self.temp_admin()
        flagged.refresh_from_db()

        def make_view(allow):
            class V(APIView):
                permission_classes = [IsAttendanceAdmin]
                allow_pending_password_change = allow

                def get(self, request):
                    return Response({"ok": True})

            return V.as_view()

        request = APIRequestFactory().get("/")
        force_authenticate(request, user=flagged)
        response = make_view(False)(request)
        self.assertEqual(response.status_code, 403)
        self.assertIn("temporary password", response.data["error"])
        request = APIRequestFactory().get("/")
        force_authenticate(request, user=flagged)
        self.assertEqual(make_view(True)(request).status_code, 200)

    def test_a_flagged_main_admin_is_also_locked_out_of_management_endpoints(self):
        User.objects.filter(pk=self.main.pk).update(must_change_password=True)
        client = self.bearer(self.login().json()["accessToken"])
        self.assertEqual(client.get("/api/v1/admin/local-admins/").status_code, 403)
        self.assertEqual(client.get("/api/v1/admin/members/").status_code, 403)

    def test_changing_the_password_clears_the_flag_and_starts_a_fresh_session(self):
        self.temp_admin()
        login = self.login("temp@example.com")
        old_refresh = login.cookies[COOKIE].value
        client = self.bearer(login.json()["accessToken"])
        response = client.post(CHANGE, {"currentPassword": PASSWORD, "newPassword": self.NEW}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertFalse(body["mustChangePassword"])
        self.assertEqual(AccessToken(body["accessToken"])["realm"], "admin")
        new_cookie = response.cookies[COOKIE]
        self.assertNotEqual(new_cookie.value, old_refresh)
        self.assertEqual(new_cookie["path"], "/api/v1/auth/admin/")
        user = User.objects.get(email="temp@example.com")
        self.assertFalse(user.must_change_password)
        self.assertTrue(user.check_password(self.NEW))
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(old_refresh, verify=False)["jti"]).exists())
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_password_changed", actor=user).exists())
        self.assertNotIn(self.NEW, str([r.extra for r in AuditLog.objects.all()]))

    def test_the_temporary_password_stops_working_and_the_new_one_logs_in(self):
        self.temp_admin()
        client = self.bearer(self.login("temp@example.com").json()["accessToken"])
        client.post(CHANGE, {"currentPassword": PASSWORD, "newPassword": self.NEW}, format="json")
        self.assertEqual(self.login("temp@example.com", PASSWORD).status_code, 401)
        ok = self.login("temp@example.com", self.NEW)
        self.assertEqual(ok.status_code, 200)
        self.assertFalse(ok.json()["mustChangePassword"])

    def test_after_the_change_normal_endpoints_open_up(self):
        user = self.temp_admin()
        User.objects.filter(pk=user.pk).update(role=Role.MAIN_ADMIN, team=None)  # any admin role will do here
        client = self.bearer(self.login("temp@example.com").json()["accessToken"])
        self.assertEqual(client.get("/api/v1/admin/members/").status_code, 403)
        new = client.post(CHANGE, {"currentPassword": PASSWORD, "newPassword": self.NEW}, format="json").json()
        self.assertEqual(self.bearer(new["accessToken"]).get("/api/v1/admin/members/").status_code, 200)

    def test_weak_same_or_oversized_new_passwords_are_400(self):
        self.temp_admin()
        client = self.bearer(self.login("temp@example.com").json()["accessToken"])
        for new in ("short", "1234567890", "password123", PASSWORD, "x" * 129, "", None):
            with self.subTest(new=str(new)[:20]):
                response = client.post(CHANGE, {"currentPassword": PASSWORD, "newPassword": new}, format="json")
                self.assertEqual(response.status_code, 400, response.content)
        self.assertTrue(User.objects.get(email="temp@example.com").must_change_password)

    def test_wrong_current_password_is_400_and_counts_toward_the_lockout(self):
        self.temp_admin()
        client = self.bearer(self.login("temp@example.com").json()["accessToken"])
        response = client.post(CHANGE, {"currentPassword": "not-it-at-all", "newPassword": self.NEW}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("current password", response.json()["error"].lower())
        self.assertEqual(User.objects.get(email="temp@example.com").failed_login_count, 1)

    def test_five_wrong_current_passwords_lock_the_account_and_end_its_sessions(self):
        self.temp_admin()
        login = self.login("temp@example.com")
        refresh = login.cookies[COOKIE].value
        client = self.bearer(login.json()["accessToken"])
        codes = [client.post(CHANGE, {"currentPassword": "not-it-at-all", "newPassword": self.NEW}, format="json").status_code
                 for _ in range(5)]
        self.assertEqual(codes, [400, 400, 400, 400, 403])
        self.assertIsNotNone(User.objects.get(email="temp@example.com").locked_until)
        self.assertEqual(self.login("temp@example.com").status_code, 401)  # locked
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(refresh, verify=False)["jti"]).exists())

    def test_requires_an_admin_access_token(self):
        body = {"currentPassword": PASSWORD, "newPassword": self.NEW}
        self.assertEqual(APIClient().post(CHANGE, body, format="json").status_code, 401)
        member_access, _ = issue_tokens(make_member("asha@example.com"))
        self.assertEqual(self.bearer(member_access).post(CHANGE, body, format="json").status_code, 401)

    def test_clients_cannot_clear_the_flag_by_other_means(self):
        self.temp_admin()
        client = self.bearer(self.login("temp@example.com").json()["accessToken"])
        client.post(CHANGE, {"currentPassword": "not-it-at-all", "newPassword": self.NEW, "mustChangePassword": False},
                    format="json")
        self.assertTrue(User.objects.get(email="temp@example.com").must_change_password)


class DefaultAdminAuthSettingsTests(TestCase):
    def test_permission_classes_still_allow_the_unflagged_admin(self):
        user = make_admin("m@example.com")
        request = APIRequestFactory().get("/")
        force_authenticate(request, user=user)

        class V(APIView):
            permission_classes = [IsMainAdmin]

            def get(self, request):
                return Response({"ok": True})

        self.assertEqual(V.as_view()(request).status_code, 200)
