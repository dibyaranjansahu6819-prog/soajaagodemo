"""Task 1.7 — the main admin's local-admin management: appoint (temporary password), list, disable,
enable, unlock, SOFT remove. Every endpoint has allowed and forbidden cases.

    python manage.py test apps.accounts.tests.test_local_admins
"""
from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import AdminProfile, Role, Team, User
from apps.accounts.sessions import issue_tokens
from apps.accounts.throttles import AdminLoginRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, client_for, make_admin, make_member

BASE = "/api/v1/admin/local-admins/"
LOGIN = "/api/v1/auth/admin/login/"
PASSWORD = "a-long-test-password"
NEW = {"name": "Attendance Desk", "email": "Desk@Example.com", "team": "attendance"}


@override_settings(PASSWORD_HASHERS=FAST_HASHER, ADMIN_PASSWORD_LOGIN_ENABLED=True)  # the old sign-in is off by default
class LocalAdminTests(TestCase):
    def setUp(self):
        cache.clear()
        for patcher in (
            mock.patch("apps.accounts.captcha.verify_captcha", return_value=None),
            mock.patch.object(AdminLoginRateThrottle, "THROTTLE_RATES", {"auth_admin": "1000/min"}),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.main = make_admin("main@example.com")
        self.client = client_for(self.main)

    def create(self, **overrides):
        return self.client.post(BASE, {**NEW, **overrides}, format="json")

    def sign_in(self, email, password):
        return APIClient().post(LOGIN, {"email": email, "password": password, "captchaToken": "x"}, format="json")

    # ------------------------------------------------------------------ appoint
    def test_main_admin_appoints_a_local_admin_with_a_temporary_password(self):
        response = self.create()
        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        password = body.pop("temporaryPassword")
        self.assertGreaterEqual(len(password), 12)
        self.assertEqual(body, {"id": mock.ANY, "name": "Attendance Desk", "email": "desk@example.com",
                                "team": "attendance", "active": True, "locked": False,
                                "mustChangePassword": True, "addedOn": timezone.localdate().isoformat()})
        user = User.objects.get(email="desk@example.com")
        self.assertEqual((user.role, user.team, user.is_active, user.must_change_password),
                         (Role.LOCAL_ADMIN, Team.ATTENDANCE, True, True))
        self.assertTrue(user.check_password(password))
        self.assertEqual(AdminProfile.objects.get(user=user).created_by, self.main)
        self.assertEqual(AdminProfile.objects.get(user=user).name, "Attendance Desk")
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_the_password_is_shown_once_and_stored_only_as_a_hash(self):
        password = self.create().json()["temporaryPassword"]
        user = User.objects.get(email="desk@example.com")
        self.assertNotIn(password, user.password)
        self.assertNotIn("temporaryPassword", str(self.client.get(BASE).json()))
        self.assertNotIn(password, str([(r.target, r.extra) for r in AuditLog.objects.all()]))
        record = AuditLog.objects.get(action="local_admin.create")
        self.assertEqual((record.actor, record.target, record.extra), (self.main, f"accounts.user:{user.pk}", {"team": "attendance"}))

    def test_each_appointment_gets_a_different_random_password(self):
        passwords = {self.create(email=f"a{i}@example.com").json()["temporaryPassword"] for i in range(5)}
        self.assertEqual(len(passwords), 5)

    def test_the_new_admin_can_sign_in_with_it_and_must_change_it(self):
        password = self.create().json()["temporaryPassword"]
        response = self.sign_in("desk@example.com", password)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.json()["mustChangePassword"])
        self.assertEqual(response.json()["user"]["team"], "attendance")
        self.assertEqual(response.json()["user"]["name"], "Attendance Desk")

    def test_both_teams_can_be_appointed(self):
        self.assertEqual(self.create(team="events", email="e@example.com").status_code, 201)
        self.assertEqual(User.objects.get(email="e@example.com").team, Team.EVENTS)

    def test_invalid_input_is_400(self):
        for field, values in {"name": ["", " ", "A", "x" * 121, None], "email": ["", "nope", "a@", None, "x" * 250 + "@a.co"],
                              "team": ["", "main", "leader", "attendance ", None]}.items():
            for value in values:
                with self.subTest(field=field, value=str(value)[:20]):
                    response = self.create(**{field: value})
                    self.assertEqual(response.status_code, 400, response.content)
                    self.assertIn(field, response.json()["fields"])
        self.assertEqual(User.objects.filter(role=Role.LOCAL_ADMIN).count(), 0)

    def test_duplicate_email_is_409_ignoring_case_and_nothing_is_created(self):
        self.assertEqual(self.create().status_code, 201)
        for email in ("desk@example.com", "DESK@EXAMPLE.COM", "main@example.com"):
            with self.subTest(email=email):
                self.assertEqual(self.create(email=email).status_code, 409)
        self.assertEqual(User.objects.filter(role=Role.LOCAL_ADMIN).count(), 1)
        self.assertEqual(AdminProfile.objects.count(), 1)

    def test_a_member_email_is_also_a_409(self):
        make_member("asha@example.com")
        self.assertEqual(self.create(email="asha@example.com").status_code, 409)

    def test_clients_cannot_choose_role_or_flags(self):
        response = self.create(role="main_admin", isActive=False, mustChangePassword=False, isLeader=True,
                               password="my-own-password-123", team="events")
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(email="desk@example.com")
        self.assertEqual((user.role, user.team, user.is_active, user.must_change_password),
                         (Role.LOCAL_ADMIN, Team.EVENTS, True, True))
        self.assertFalse(user.check_password("my-own-password-123"))

    # ------------------------------------------------------------------ list
    def test_list_shows_only_local_admins_paginated(self):
        make_member("asha@example.com")
        make_admin("other-main@example.com")
        for i in range(3):
            self.create(email=f"a{i}@example.com", team="events" if i else "attendance")
        response = self.client.get(BASE)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["count"], 3)
        self.assertEqual([r["email"] for r in body["results"]], ["a2@example.com", "a1@example.com", "a0@example.com"])
        for row in body["results"]:
            self.assertEqual(set(row), {"id", "name", "email", "team", "active", "locked", "mustChangePassword", "addedOn"})

    def test_list_is_capped_at_100_rows_and_filters_by_team(self):
        for i in range(3):
            self.create(email=f"a{i}@example.com", team="events" if i else "attendance")
        self.assertLessEqual(len(self.client.get(BASE, {"pageSize": 500}).json()["results"]), 100)
        events = self.client.get(BASE, {"team": "events"}).json()
        self.assertEqual({r["team"] for r in events["results"]}, {"events"})
        self.assertEqual(self.client.get(BASE, {"team": "main"}).status_code, 400)

    def test_list_marks_a_locked_account(self):
        user = User.objects.get(pk=make_admin("l@example.com", Role.LOCAL_ADMIN, Team.EVENTS).pk)
        User.objects.filter(pk=user.pk).update(locked_until=timezone.now() + timedelta(minutes=5))
        row = [r for r in self.client.get(BASE).json()["results"] if r["email"] == "l@example.com"][0]
        self.assertTrue(row["locked"])

    # ------------------------------------------------------------------ disable / enable
    def appoint(self, email="desk@example.com", team="attendance"):
        data = self.create(email=email, team=team).json()
        return User.objects.get(pk=data["id"]), data["temporaryPassword"]

    def test_disable_blocks_login_ends_sessions_and_enable_restores_it(self):
        user, password = self.appoint()
        User.objects.filter(pk=user.pk).update(must_change_password=False)
        login = self.sign_in(user.email, password)
        refresh = login.cookies["jaago_admin_refresh"].value
        access = login.json()["accessToken"]

        response = self.client.post(f"{BASE}{user.pk}/disable/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["active"])
        self.assertFalse(User.objects.get(pk=user.pk).is_active)
        self.assertEqual(self.sign_in(user.email, password).status_code, 401)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(refresh, verify=False)["jti"]).exists())
        stale = APIClient()
        stale.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(stale.get("/api/v1/auth/me/").status_code, 401)

        response = self.client.post(f"{BASE}{user.pk}/enable/")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["active"])
        self.assertEqual(self.sign_in(user.email, password).status_code, 200)
        actions = list(AuditLog.objects.filter(actor=self.main).order_by("id").values_list("action", flat=True))
        self.assertEqual(actions, ["local_admin.create", "local_admin.disable", "local_admin.enable"])

    # ------------------------------------------------------------------ unlock
    def test_main_admin_can_unlock_a_locked_local_admin_early(self):
        user, password = self.appoint()
        for _ in range(5):
            self.sign_in(user.email, "wrong-password-1")
        self.assertEqual(self.sign_in(user.email, password).status_code, 401)  # locked
        self.assertTrue(self.client.get(BASE).json()["results"][0]["locked"])

        response = self.client.post(f"{BASE}{user.pk}/unlock/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["locked"])
        refreshed = User.objects.get(pk=user.pk)
        self.assertEqual((refreshed.failed_login_count, refreshed.locked_until), (0, None))
        self.assertEqual(self.sign_in(user.email, password).status_code, 200)
        self.assertEqual(AuditLog.objects.filter(action="local_admin.unlock", actor=self.main).count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="auth.admin_locked").count(), 1)  # the lock itself was audited too

    # ------------------------------------------------------------------ soft removal
    def test_remove_is_a_soft_removal_that_keeps_the_account_and_ends_access(self):
        user, password = self.appoint()
        User.objects.filter(pk=user.pk).update(must_change_password=False)
        login = self.sign_in(user.email, password)
        refresh = login.cookies["jaago_admin_refresh"].value
        before = (User.objects.count(), AdminProfile.objects.count())

        response = self.client.delete(f"{BASE}{user.pk}/")
        self.assertEqual(response.status_code, 204)
        self.assertEqual((User.objects.count(), AdminProfile.objects.count()), before)  # nothing deleted
        kept = User.objects.get(pk=user.pk)
        self.assertFalse(kept.is_active)
        self.assertIsNotNone(kept.admin_profile.removed_at)
        self.assertEqual(kept.admin_profile.created_by, self.main)
        self.assertEqual(self.sign_in(user.email, password).status_code, 401)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(refresh, verify=False)["jti"]).exists())
        self.assertEqual(AuditLog.objects.filter(action="local_admin.remove", actor=self.main).count(), 1)

    def test_removed_accounts_are_hidden_and_cannot_be_acted_on_or_re_enabled(self):
        user, _ = self.appoint()
        keep, _ = self.appoint("keep@example.com", "events")
        self.client.delete(f"{BASE}{user.pk}/")
        emails = [r["email"] for r in self.client.get(BASE).json()["results"]]
        self.assertEqual(emails, ["keep@example.com"])
        self.assertEqual(self.client.get(BASE).json()["count"], 1)
        for method, url in (("post", "enable/"), ("post", "disable/"), ("post", "unlock/"), ("delete", "")):
            with self.subTest(url=url or "remove again"):
                self.assertEqual(getattr(self.client, method)(f"{BASE}{user.pk}/{url}").status_code, 404)
        self.assertFalse(User.objects.get(pk=user.pk).is_active)  # still removed, never re-enabled
        self.assertTrue(User.objects.get(pk=keep.pk).is_active)

    def test_a_removed_account_keeps_its_audit_history_and_its_email(self):
        user, password = self.appoint()
        User.objects.filter(pk=user.pk).update(must_change_password=False)
        self.sign_in(user.email, password)
        self.client.delete(f"{BASE}{user.pk}/")
        self.assertTrue(AuditLog.objects.filter(actor=user, action="auth.admin_login").exists())
        self.assertTrue(User.objects.filter(email="desk@example.com").exists())
        # a new appointment needs a NEW account / email: the removed one is not recycled
        self.assertEqual(self.create(email="desk@example.com").status_code, 409)
        self.assertEqual(self.create(email="desk2@example.com").status_code, 201)

    def test_a_legacy_local_admin_without_a_profile_can_still_be_managed_and_removed(self):
        legacy = make_admin("legacy@example.com", Role.LOCAL_ADMIN, Team.EVENTS)
        self.assertFalse(hasattr(legacy, "admin_profile"))
        self.assertEqual(self.client.get(BASE).json()["count"], 1)
        self.assertEqual(self.client.delete(f"{BASE}{legacy.pk}/").status_code, 204)
        self.assertIsNotNone(AdminProfile.objects.get(user=legacy).removed_at)
        self.assertEqual(self.client.get(BASE).json()["count"], 0)

    # ------------------------------------------------------------------ only local admins are touched
    def test_main_admins_members_and_unknown_ids_are_404_for_every_action(self):
        other_main = make_admin("other-main@example.com")
        member = make_member("asha@example.com")
        for target in (self.main, other_main, member):
            for method, suffix in (("post", "disable/"), ("post", "enable/"), ("post", "unlock/"), ("delete", "")):
                with self.subTest(target=target.email, action=suffix or "remove"):
                    self.assertEqual(getattr(self.client, method)(f"{BASE}{target.pk}/{suffix}").status_code, 404)
        self.assertEqual(self.client.post(f"{BASE}999999/disable/").status_code, 404)
        self.assertTrue(User.objects.get(pk=self.main.pk).is_active)
        self.assertTrue(User.objects.get(pk=other_main.pk).is_active)
        self.assertTrue(User.objects.get(pk=member.pk).is_active)

    # ------------------------------------------------------------------ forbidden
    def test_nobody_but_the_main_admin_can_use_any_endpoint(self):
        local, _ = self.appoint()
        callers = {
            "attendance admin": client_for(make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)),
            "events admin": client_for(make_admin("ev@example.com", Role.LOCAL_ADMIN, Team.EVENTS)),
            "member": client_for(make_member("asha@example.com")),
            "anonymous": APIClient(),
        }
        calls = [("get", BASE), ("post", BASE), ("delete", f"{BASE}{local.pk}/"), ("post", f"{BASE}{local.pk}/disable/"),
                 ("post", f"{BASE}{local.pk}/enable/"), ("post", f"{BASE}{local.pk}/unlock/")]
        for who, client in callers.items():
            for method, url in calls:
                with self.subTest(who=who, call=f"{method} {url}"):
                    response = getattr(client, method)(url, NEW if method == "post" and url == BASE else None, format="json")
                    self.assertEqual(response.status_code, 401 if who in ("anonymous", "member") else 403)
        # nothing changed
        local.refresh_from_db()
        self.assertTrue(local.is_active)
        self.assertEqual(User.objects.filter(role=Role.LOCAL_ADMIN).count(), 3)  # local, scan, ev

    def test_a_local_admin_cannot_appoint_another_local_admin_or_promote_themselves(self):
        local_client = client_for(make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE))
        self.assertEqual(local_client.post(BASE, {**NEW, "role": "main_admin"}, format="json").status_code, 403)
        self.assertEqual(User.objects.get(email="scan@example.com").role, Role.LOCAL_ADMIN)

    def test_a_disabled_main_admin_loses_access(self):
        client = client_for(self.main)
        User.objects.filter(pk=self.main.pk).update(is_active=False)
        self.assertEqual(client.get(BASE).status_code, 401)

    def test_every_management_write_is_audited_with_the_acting_admin(self):
        user, _ = self.appoint()
        self.client.post(f"{BASE}{user.pk}/disable/")
        self.client.post(f"{BASE}{user.pk}/enable/")
        self.client.post(f"{BASE}{user.pk}/unlock/")
        self.client.delete(f"{BASE}{user.pk}/")
        rows = AuditLog.objects.filter(actor=self.main).order_by("id")
        self.assertEqual([r.action for r in rows],
                         ["local_admin.create", "local_admin.disable", "local_admin.enable", "local_admin.unlock", "local_admin.remove"])
        for row in rows:
            self.assertEqual(row.target, f"accounts.user:{user.pk}")
            self.assertIsNotNone(row.ip_address)
