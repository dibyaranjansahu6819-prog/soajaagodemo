"""Task 1.2 — AuditLog and log_action(). Needs Django:  python manage.py test apps.audit"""
import datetime

from django.contrib.auth.models import AnonymousUser
from django.test import RequestFactory, TestCase, override_settings

from apps.accounts.models import Role, Team, User
from apps.audit.models import AuditLog, AuditLogImmutableError
from apps.audit.services import log_action

FAST_HASHER = ["django.contrib.auth.hashers.MD5PasswordHasher"]


def with_proxies(n):
    from django.conf import settings

    return override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": n})


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class LogActionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser("main@example.com", "pw")
        cls.local = User.objects.create_user("scan@example.com", "pw", role=Role.LOCAL_ADMIN, team=Team.ATTENDANCE)

    def test_records_who_what_and_target(self):
        entry = log_action(self.admin, "local_admin.disable", "user:7")
        entry.refresh_from_db()
        self.assertEqual(entry.actor, self.admin)
        self.assertEqual(entry.actor_email, "main@example.com")
        self.assertEqual(entry.action, "local_admin.disable")
        self.assertEqual(entry.target, "user:7")
        self.assertIsNone(entry.ip_address)
        self.assertEqual(entry.extra, {})
        self.assertIsNotNone(entry.created_at)

    def test_a_model_instance_target_is_stored_as_app_model_pk(self):
        entry = log_action(self.admin, "local_admin.remove", self.local)
        self.assertEqual(entry.target, f"accounts.user:{self.local.pk}")

    def test_ip_is_recorded_when_a_request_is_given(self):
        request = RequestFactory().post("/", REMOTE_ADDR="203.0.113.7")
        self.assertEqual(log_action(self.admin, "x.y", "t", request=request).ip_address, "203.0.113.7")

    def test_forwarded_header_is_ignored_unless_proxies_are_trusted(self):
        request = RequestFactory().post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_FORWARDED_FOR="6.6.6.6")
        self.assertEqual(log_action(self.admin, "x.y", "t", request=request).ip_address, "10.0.0.1")

    @with_proxies(1)
    def test_forwarded_header_is_used_when_one_proxy_is_trusted(self):
        request = RequestFactory().post("/", REMOTE_ADDR="10.0.0.1", HTTP_X_FORWARDED_FOR="6.6.6.6, 198.51.100.9")
        self.assertEqual(log_action(self.admin, "x.y", "t", request=request).ip_address, "198.51.100.9")

    def test_actor_defaults_to_request_user(self):
        request = RequestFactory().post("/", REMOTE_ADDR="203.0.113.7")
        request.user = self.local
        self.assertEqual(log_action(None, "scan.open", "event:1", request=request).actor, self.local)

    def test_anonymous_or_missing_user_is_recorded_without_actor(self):
        self.assertIsNone(log_action(AnonymousUser(), "admin_login.failed", "main@example.com").actor)
        self.assertIsNone(log_action(None, "admin_login.failed", "main@example.com").actor)

    def test_extra_is_stored_but_secrets_are_scrubbed(self):
        entry = log_action(
            self.admin,
            "voices.remove",
            "post:3",
            extra={"voucherContacted": True, "password": "hunter2", "when": datetime.datetime(2026, 11, 18, 9, 0)},
        )
        entry.refresh_from_db()
        self.assertEqual(entry.extra["voucherContacted"], True)
        self.assertEqual(entry.extra["password"], "[redacted]")
        self.assertIsInstance(entry.extra["when"], str)  # datetimes become strings, never crash

    def test_bad_arguments_are_rejected(self):
        with self.assertRaises(ValueError):
            log_action(self.admin, "", "t")
        with self.assertRaises(ValueError):
            log_action(self.admin, "a" * 101, "t")
        with self.assertRaises(TypeError):
            log_action(self.admin, "x.y", "t", extra=["not", "a", "dict"])

    def test_very_long_target_is_truncated_not_fatal(self):
        self.assertEqual(len(log_action(self.admin, "x.y", "t" * 1000).target), 255)

    def test_history_survives_when_the_actor_is_deleted(self):
        entry = log_action(self.local, "scan.open", "event:1")
        self.local.delete()
        entry.refresh_from_db()
        self.assertIsNone(entry.actor)
        self.assertEqual(entry.actor_email, "scan@example.com")


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class AuditLogImmutabilityTests(TestCase):
    def setUp(self):
        self.entry = log_action(None, "x.y", "t")

    def test_rows_cannot_be_edited(self):
        self.entry.action = "changed"
        with self.assertRaises(AuditLogImmutableError):
            self.entry.save()

    def test_rows_cannot_be_deleted(self):
        with self.assertRaises(AuditLogImmutableError):
            self.entry.delete()
        with self.assertRaises(AuditLogImmutableError):
            AuditLog.objects.all().delete()

    def test_rows_cannot_be_bulk_updated(self):
        with self.assertRaises(AuditLogImmutableError):
            AuditLog.objects.all().update(action="changed")
        self.assertEqual(AuditLog.objects.get(pk=self.entry.pk).action, "x.y")
