"""Task 1.5 — auth/csrf/, auth/refresh/, auth/logout/, auth/me/ and the member / admin token realms.

    python manage.py test apps.accounts.tests.test_sessions_api

The client is created with enforce_csrf_checks=True: Django's test client otherwise skips CSRF.
"""
from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.request import Request
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.accounts.authentication import AdminAccessTokenAuthentication, MemberAccessTokenAuthentication
from apps.accounts.models import Role, Team, User
from apps.accounts.sessions import REALM_CLAIM, Realm, issue_tokens
from apps.accounts.throttles import SessionRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, make_admin, make_member

CSRF = "/api/v1/auth/csrf/"
REFRESH = "/api/v1/auth/refresh/"
LOGOUT = "/api/v1/auth/logout/"
ME = "/api/v1/auth/me/"
COOKIE = "jaago_refresh"


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class SessionTestBase(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient(enforce_csrf_checks=True)

    def sign_in(self, user=None, *, cookie_realm_user=None):
        """Put a genuine refresh cookie in the client, as login would. Returns the refresh string."""
        user = user or make_member()
        _access, refresh = issue_tokens(cookie_realm_user or user)
        self.client.cookies[COOKIE] = refresh
        return refresh

    def csrf_headers(self):
        token = self.client.get(CSRF).json()["csrfToken"]
        return {"HTTP_X_CSRFTOKEN": token}

    def refresh(self, **extra):
        return self.client.post(REFRESH, **{**self.csrf_headers(), **extra})

    def logout(self, **extra):
        return self.client.post(LOGOUT, **{**self.csrf_headers(), **extra})


class CsrfEndpointTests(SessionTestBase):
    def test_returns_a_token_and_sets_an_httponly_cookie(self):
        response = self.client.get(CSRF)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["csrfToken"])
        cookie = response.cookies["jaago_csrf"]
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["path"], "/api/")
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_only_get_is_allowed(self):
        self.assertEqual(self.client.post(CSRF).status_code, 405)


class RefreshTests(SessionTestBase):
    def test_refresh_without_csrf_is_403_and_the_token_is_untouched(self):
        refresh = self.sign_in()
        response = self.client.post(REFRESH)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json(), {"error": "CSRF verification failed."})
        self.assertEqual(BlacklistedToken.objects.count(), 0)
        RefreshToken(refresh)  # still valid

    def test_refresh_with_a_wrong_csrf_token_is_403(self):
        self.sign_in()
        self.client.get(CSRF)
        response = self.client.post(REFRESH, HTTP_X_CSRFTOKEN="not-the-token")
        self.assertEqual(response.status_code, 403)

    def test_refresh_from_an_untrusted_origin_is_403(self):
        self.sign_in()
        response = self.client.post(REFRESH, **self.csrf_headers(), HTTP_ORIGIN="https://evil.example")
        self.assertEqual(response.status_code, 403)

    def test_refresh_rotates_the_token_and_returns_a_working_access_token(self):
        user = make_member()
        old = self.sign_in(user)
        response = self.refresh()
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["user"], {"id": user.pk, "email": user.email, "role": "member"})
        new = response.cookies[COOKIE]
        self.assertNotEqual(new.value, old)
        self.assertTrue(new["httponly"])
        self.assertEqual(new["path"], "/api/v1/auth/")
        self.assertNotIn(new.value, response.content.decode())  # the refresh token is never in the body
        self.assertEqual(response["Cache-Control"], "no-store")
        # old token is blacklisted, new one is tracked
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(old, verify=False)["jti"]).exists())
        # the new access token authenticates
        fresh = APIClient()
        fresh.credentials(HTTP_AUTHORIZATION=f"Bearer {body['accessToken']}")
        self.assertEqual(fresh.get(ME).status_code, 200)

    def test_a_refresh_token_works_only_once(self):
        old = self.sign_in()
        self.assertEqual(self.refresh().status_code, 200)
        self.client.cookies[COOKIE] = old  # replay the retired token
        response = self.refresh()
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.cookies[COOKIE].value, "")  # cookie cleared
        self.assertEqual(response.cookies[COOKIE]["max-age"], 0)

    def test_the_rotated_token_keeps_working(self):
        self.sign_in()
        first = self.refresh()
        self.client.cookies[COOKIE] = first.cookies[COOKIE].value
        self.assertEqual(self.refresh().status_code, 200)

    def test_missing_garbage_and_expired_cookies_are_401(self):
        user = make_member()
        expired = RefreshToken.for_user(user)
        expired[REALM_CLAIM] = Realm.MEMBER
        expired.set_exp(lifetime=-timedelta(seconds=30))
        for label, value in (("missing", None), ("garbage", "not.a.jwt"), ("expired", str(expired))):
            with self.subTest(label):
                client = APIClient(enforce_csrf_checks=True)
                if value:
                    client.cookies[COOKIE] = value
                token = client.get(CSRF).json()["csrfToken"]
                response = client.post(REFRESH, HTTP_X_CSRFTOKEN=token)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"error": "Your session has expired. Please sign in again."})

    def test_an_access_token_cannot_be_used_as_a_refresh_cookie(self):
        access, _ = issue_tokens(make_member())
        self.client.cookies[COOKIE] = access
        self.assertEqual(self.refresh().status_code, 401)

    def test_a_token_without_a_realm_claim_is_refused(self):
        user = make_member()
        self.client.cookies[COOKIE] = str(RefreshToken.for_user(user))  # e.g. issued before Task 1.5
        self.assertEqual(self.refresh().status_code, 401)

    def test_an_admin_refresh_token_does_not_work_on_the_member_endpoint(self):
        admin = make_admin()
        self.sign_in(admin)  # cookie holds an admin-realm refresh token
        self.assertEqual(self.refresh().status_code, 401)
        self.assertEqual(BlacklistedToken.objects.count(), 0)

    def test_a_disabled_account_cannot_refresh(self):
        user = make_member()
        self.sign_in(user)
        User.objects.filter(pk=user.pk).update(is_active=False)
        self.assertEqual(self.refresh().status_code, 401)

    def test_a_deleted_account_cannot_refresh(self):
        user = make_member()
        self.sign_in(user)
        User.objects.filter(pk=user.pk).delete()
        self.assertEqual(self.refresh().status_code, 401)

    def test_an_account_whose_role_changed_cannot_refresh_with_the_old_realm(self):
        user = make_member()
        self.sign_in(user)
        User.objects.filter(pk=user.pk).update(role=Role.MAIN_ADMIN)  # promoted after the token was issued
        self.assertEqual(self.refresh().status_code, 401)

    def test_only_post_is_allowed(self):
        for method in ("get", "put", "patch", "delete"):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(REFRESH).status_code, 405)

    def test_failures_do_not_leak_the_token_into_logs_or_responses(self):
        self.client.cookies[COOKIE] = "SECRET.REFRESH.VALUE"
        with self.assertLogs(level="DEBUG") as logs:
            import logging

            logging.getLogger("apps.accounts").info("probe")  # assertLogs needs at least one record
            response = self.refresh()
        self.assertNotIn("SECRET.REFRESH.VALUE", response.content.decode())
        self.assertNotIn("SECRET.REFRESH.VALUE", "\n".join(logs.output))

    def test_refresh_is_throttled_per_ip(self):
        self.sign_in()
        with mock.patch.object(SessionRateThrottle, "THROTTLE_RATES", {"auth_session": "3/min"}):
            codes = [self.client.get(CSRF).status_code for _ in range(4)]
        self.assertEqual(codes, [200, 200, 200, 429])


class LogoutTests(SessionTestBase):
    def test_logout_without_csrf_is_403_and_nothing_is_revoked(self):
        self.sign_in()
        self.assertEqual(self.client.post(LOGOUT).status_code, 403)
        self.assertEqual(BlacklistedToken.objects.count(), 0)

    def test_logout_blacklists_the_refresh_token_and_clears_the_cookie(self):
        user = make_member()
        refresh = self.sign_in(user)
        response = self.logout()
        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.cookies[COOKIE].value, "")
        self.assertEqual(response.cookies[COOKIE]["max-age"], 0)
        self.assertEqual(response.cookies[COOKIE]["path"], "/api/v1/auth/")
        self.assertEqual(response["Cache-Control"], "no-store")
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(refresh, verify=False)["jti"]).exists())
        self.assertTrue(AuditLog.objects.filter(action="auth.logout", actor=user).exists())

    def test_the_old_refresh_token_cannot_be_used_after_logout(self):
        refresh = self.sign_in()
        self.assertEqual(self.logout().status_code, 204)
        self.client.cookies[COOKIE] = refresh  # a copy of the cookie someone kept
        self.assertEqual(self.refresh().status_code, 401)

    def test_logout_is_idempotent_and_works_without_a_valid_cookie(self):
        self.assertEqual(self.logout().status_code, 204)  # no cookie at all
        self.client.cookies[COOKIE] = "garbage"
        self.assertEqual(self.logout().status_code, 204)
        self.sign_in()
        self.assertEqual(self.logout().status_code, 204)
        self.assertEqual(self.logout().status_code, 204)  # the cookie was cleared: nothing to revoke
        self.client.cookies[COOKIE] = issue_tokens(User.objects.get())[1]
        self.assertEqual(self.logout().status_code, 204)
        self.client.cookies[COOKIE] = RefreshToken.for_user(User.objects.get())  # not realm-tagged, never revoked
        self.assertEqual(self.logout().status_code, 204)

    def test_logout_ignores_a_token_from_the_other_realm(self):
        self.sign_in(make_admin())
        self.assertEqual(self.logout().status_code, 204)
        self.assertEqual(BlacklistedToken.objects.count(), 0)  # the admin session is not touched here

    def test_logout_only_revokes_the_callers_own_token(self):
        other = make_member("other@example.com", reg_no="2301010043")
        _, other_refresh = issue_tokens(other)
        self.sign_in()
        self.logout()
        self.assertFalse(BlacklistedToken.objects.filter(token__user=other).exists())
        RefreshToken(other_refresh)  # untouched


class MeTests(SessionTestBase):
    def authed(self, user):
        access, _ = issue_tokens(user)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        return client

    def test_requires_authentication(self):
        self.assertEqual(APIClient().get(ME).status_code, 401)

    def test_onboarded_member(self):
        user = make_member(name="Asha Rao")
        response = self.authed(user).get(ME)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {"id": user.pk, "email": user.email, "name": "Asha Rao", "role": "member", "team": None,
             "needsOnboarding": False, "jaagoId": user.member_profile.jaago_id, "mustChangePassword": False},
        )
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_member_who_has_not_onboarded(self):
        user = make_member(profile=False)
        body = self.authed(user).get(ME).json()
        self.assertTrue(body["needsOnboarding"])
        self.assertIsNone(body["jaagoId"])

    def test_admins_never_need_onboarding_and_have_no_jaago_id(self):
        for user, team in ((make_admin("m@example.com"), None),
                           (make_admin("a@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE), "attendance"),
                           (make_admin("e@example.com", Role.LOCAL_ADMIN, Team.EVENTS), "events")):
            with self.subTest(role=user.role, team=team):
                body = self.authed(user).get(ME).json()
                self.assertEqual((body["role"], body["team"], body["needsOnboarding"], body["jaagoId"]),
                                 (user.role, team, False, None))

    def test_never_exposes_private_fields(self):
        text = self.authed(make_member()).get(ME).content.decode()
        for private in ("2301010042", "9876543210", "regNo", "mobile", "password"):
            self.assertNotIn(private, text)

    def test_disabled_account_token_is_401(self):
        user = make_member()
        client = self.authed(user)
        User.objects.filter(pk=user.pk).update(is_active=False)
        self.assertEqual(client.get(ME).status_code, 401)

    def test_refresh_token_is_not_accepted_as_a_bearer_token(self):
        _, refresh = issue_tokens(make_member())
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh}")
        self.assertEqual(client.get(ME).status_code, 401)

    def test_token_without_a_realm_claim_is_401(self):
        user = make_member()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
        self.assertEqual(client.get(ME).status_code, 401)

    def test_token_whose_realm_does_not_match_the_account_is_401(self):
        user = make_member()
        forged = AccessToken.for_user(user)
        forged[REALM_CLAIM] = Realm.ADMIN  # a member account carrying an admin-realm token
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {forged}")
        self.assertEqual(client.get(ME).status_code, 401)

    def test_a_role_change_invalidates_existing_access_tokens(self):
        user = make_member()
        client = self.authed(user)
        User.objects.filter(pk=user.pk).update(role=Role.MAIN_ADMIN)
        self.assertEqual(client.get(ME).status_code, 401)


class RealmAuthenticationTests(SessionTestBase):
    """The pinned classes admin endpoints (Task 1.7) will use."""

    def authenticate(self, auth_class, user):
        access, _ = issue_tokens(user)
        request = Request(APIRequestFactory().get("/", HTTP_AUTHORIZATION=f"Bearer {access}"))
        return auth_class().authenticate(request)

    def test_admin_authentication_accepts_only_admin_tokens(self):
        self.assertIsNotNone(self.authenticate(AdminAccessTokenAuthentication, make_admin()))
        with self.assertRaises(InvalidToken):
            self.authenticate(AdminAccessTokenAuthentication, make_member())

    def test_member_authentication_accepts_only_member_tokens(self):
        self.assertIsNotNone(self.authenticate(MemberAccessTokenAuthentication, make_member()))
        with self.assertRaises(InvalidToken):
            self.authenticate(MemberAccessTokenAuthentication, make_admin())

    def test_no_header_means_no_authentication_not_an_error(self):
        self.assertIsNone(AdminAccessTokenAuthentication().authenticate(Request(APIRequestFactory().get("/"))))


class IssueTokensTests(SessionTestBase):
    def test_realm_follows_the_role(self):
        for user, realm in ((make_member(), "member"), (make_admin("a@example.com"), "admin"),
                            (make_admin("l@example.com", Role.LOCAL_ADMIN, Team.EVENTS), "admin")):
            access, refresh = issue_tokens(user)
            self.assertEqual(AccessToken(access)[REALM_CLAIM], realm)
            self.assertEqual(RefreshToken(refresh)[REALM_CLAIM], realm)

    def test_a_mismatched_realm_is_refused_at_issue_time(self):
        with self.assertRaises(ValueError):
            issue_tokens(make_member(), Realm.ADMIN)
        self.assertEqual(OutstandingToken.objects.count(), 0)
