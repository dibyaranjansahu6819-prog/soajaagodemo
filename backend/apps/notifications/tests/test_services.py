"""Task 1.11 — the notify() helper.

    python manage.py test apps.notifications.tests.test_services
"""
from django.contrib.auth.models import AnonymousUser
from django.db import transaction
from django.test import TestCase, override_settings

from apps.accounts.models import Role, Team
from apps.accounts.tests.helpers import FAST_HASHER, make_admin, make_member
from apps.audit.models import AuditLog
from apps.notifications.models import BODY_MAX, TITLE_MAX, Notification
from apps.notifications.services import NotificationRejected, notify


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class NotifyTests(TestCase):
    def setUp(self):
        self.member = make_member("asha@example.com")
        self.profile = self.member.member_profile

    def test_other_apps_import_it_from_the_services_module(self):
        from apps.notifications.services import notify as imported  # the documented import path

        self.assertIs(imported, notify)

    def test_notify_a_member_profile(self):
        row = notify(self.profile, "You are in!", "Welcome to SOA JAAGO.")
        self.assertIsInstance(row, Notification)
        self.assertEqual((row.member, row.title, row.body), (self.profile, "You are in!", "Welcome to SOA JAAGO."))
        self.assertIsNone(row.read_at)  # unread
        self.assertIsNotNone(row.created_at)  # set by the server
        self.assertEqual(Notification.objects.count(), 1)

    def test_notify_an_onboarded_member_user_normalises_to_the_profile(self):
        row = notify(self.member, "Certificate requested", "We will tell you when it is ready.")
        self.assertEqual(row.member, self.profile)

    def test_text_is_trimmed(self):
        row = notify(self.profile, "  Hello  \n", "\t body text \r\n")
        self.assertEqual((row.title, row.body), ("Hello", "body text"))

    def test_text_is_stored_exactly_as_plain_text(self):
        row = notify(self.profile, "<b>Hi</b> & welcome", "<script>alert(1)</script> हिन्दी")
        row.refresh_from_db()
        self.assertEqual(row.title, "<b>Hi</b> & welcome")  # not escaped, not stripped: the client shows it as text
        self.assertEqual(row.body, "<script>alert(1)</script> हिन्दी")

    def test_limits_are_inclusive(self):
        row = notify(self.profile, "t" * TITLE_MAX, "b" * BODY_MAX)
        self.assertEqual((len(row.title), len(row.body)), (TITLE_MAX, BODY_MAX))
        padded = notify(self.profile, " " + "t" * TITLE_MAX + " ", " " + "b" * BODY_MAX + " ")  # the limit applies after trimming
        self.assertEqual((len(padded.title), len(padded.body)), (TITLE_MAX, BODY_MAX))

    def test_text_over_the_limit_is_rejected_not_truncated(self):
        for title, body in (("t" * (TITLE_MAX + 1), "ok"), ("ok", "b" * (BODY_MAX + 1))):
            with self.subTest(title=len(title), body=len(body)):
                with self.assertRaises(NotificationRejected):
                    notify(self.profile, title, body)
        self.assertFalse(Notification.objects.exists())

    def test_blank_and_non_text_values_are_rejected(self):
        bad = ["", "   ", "\n\t", None, 5, b"bytes", ["x"], {"a": 1}]
        for value in bad:
            with self.subTest(value=repr(value)):
                with self.assertRaises(NotificationRejected):
                    notify(self.profile, value, "ok")
                with self.assertRaises(NotificationRejected):
                    notify(self.profile, "ok", value)
        self.assertFalse(Notification.objects.exists())

    def test_nul_characters_are_rejected(self):
        with self.assertRaises(NotificationRejected):
            notify(self.profile, "bad\x00title", "ok")
        with self.assertRaises(NotificationRejected):
            notify(self.profile, "ok", "bad\x00body")

    def test_admins_are_rejected(self):
        for role, team in ((Role.MAIN_ADMIN, None), (Role.LOCAL_ADMIN, Team.ATTENDANCE), (Role.LOCAL_ADMIN, Team.EVENTS)):
            admin = make_admin(f"{role}{team}@example.com", role, team)
            with self.subTest(role=role, team=team):
                with self.assertRaises(NotificationRejected):
                    notify(admin, "Hi", "there")
        self.assertFalse(Notification.objects.exists())

    def test_a_user_without_a_profile_is_rejected(self):
        newcomer = make_member("new@example.com", profile=False)
        with self.assertRaises(NotificationRejected):
            notify(newcomer, "Hi", "there")
        self.assertFalse(Notification.objects.exists())

    def test_other_kinds_of_member_argument_are_rejected(self):
        for value in (None, AnonymousUser(), 1, "asha@example.com", object(), self.profile.pk):
            with self.subTest(value=repr(value)[:30]):
                with self.assertRaises(NotificationRejected):
                    notify(value, "Hi", "there")

    def test_an_unsaved_profile_is_rejected(self):
        from apps.accounts.models import MemberProfile

        with self.assertRaises(NotificationRejected):
            notify(MemberProfile(name="x"), "Hi", "there")

    def test_the_notification_rolls_back_with_the_callers_transaction(self):
        with self.assertRaises(RuntimeError):
            with transaction.atomic():
                notify(self.profile, "Hi", "there")
                self.assertEqual(Notification.objects.count(), 1)
                raise RuntimeError("the caller's own write failed")
        self.assertFalse(Notification.objects.exists())

    def test_the_notification_commits_with_the_callers_transaction(self):
        with transaction.atomic():
            notify(self.profile, "Hi", "there")
        self.assertEqual(Notification.objects.count(), 1)

    def test_it_is_synchronous_and_writes_no_audit_entry(self):
        notify(self.profile, "Hi", "there")
        self.assertFalse(AuditLog.objects.exists())

    def test_deleting_a_member_profile_deletes_their_notifications(self):
        notify(self.profile, "Hi", "there")
        other = make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das")
        notify(other, "Hi", "there")
        self.member.delete()
        self.assertEqual(Notification.objects.count(), 1)
