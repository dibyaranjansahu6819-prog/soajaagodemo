"""The seam between Person 3's code and Person 1's audit log and notifications (impact/hooks.py)."""
from unittest import mock

from apps.accounts.models import Role
from apps.accounts.testing import ApiTestCase, make_admin, make_member
from apps.audit.models import AuditLog
from apps.notifications.models import Notification
from apps.notifications.services import NotificationRejected

from . import hooks


class AuditHookTests(ApiTestCase):
    def test_it_writes_through_person_1s_log_with_the_actor_and_a_model_target(self):
        admin, member = make_admin(), make_member("Asha")
        hooks.audit(admin, "voices.keep", member, extra={"reason": "checked"})
        row = AuditLog.objects.get()
        self.assertEqual((row.actor, row.actor_email, row.action, row.target, row.extra),
                         (admin, admin.email, "voices.keep", f"accounts.memberprofile:{member.pk}", {"reason": "checked"}))

    def test_a_plain_string_target_is_kept_as_it_is(self):
        hooks.audit(make_admin(), "poll.end", "poll:7")
        self.assertEqual(AuditLog.objects.get().target, "poll:7")

    def test_a_failed_audit_write_is_never_swallowed(self):
        # Person 1's rule: the audit row and the change stand or fall together, so the error must reach the caller
        with mock.patch("apps.impact.hooks.log_action", side_effect=RuntimeError("audit down")):
            with self.assertRaises(RuntimeError):
                hooks.audit(make_admin(), "x.y", "z")
        self.assertFalse(AuditLog.objects.exists())

    def test_secrets_never_reach_the_log(self):
        hooks.audit(make_admin(), "x.y", "z", extra={"password": "hunter2", "note": "fine"})
        self.assertEqual(AuditLog.objects.get().extra, {"password": "[redacted]", "note": "fine"})

    def test_a_bad_action_name_is_a_bug_and_raises(self):
        with self.assertRaises(ValueError):
            hooks.audit(make_admin(), "", "z")


class NotifyHookTests(ApiTestCase):
    def test_a_member_is_told(self):
        m = make_member("Asha")
        hooks.notify(m, "Contribution verified", "Plantation drive")
        n = Notification.objects.get()
        self.assertEqual((n.member, n.title, n.body, n.read_at), (m, "Contribution verified", "Plantation drive", None))

    def test_a_missing_body_repeats_the_title(self):
        m = make_member("Asha")
        hooks.notify(m, "You were vouched for")
        self.assertEqual(Notification.objects.get().body, "You were vouched for")

    def test_a_member_user_works_too(self):
        m = make_member("Asha")
        hooks.notify(m.user, "Hello", "World")
        self.assertEqual(Notification.objects.get().member, m)

    def test_someone_who_cannot_be_told_is_skipped_quietly(self):
        self.assertIsNone(hooks.notify(make_admin(), "Hello", "World"))  # an admin has no notifications
        self.assertIsNone(hooks.notify(make_admin(Role.MEMBER), "Hello", "World"))  # a member who has not finished onboarding
        self.assertFalse(Notification.objects.exists())

    def test_any_other_mistake_is_a_bug_and_raises(self):
        m = make_member("Asha")
        with self.assertRaises(NotificationRejected):
            hooks.notify(m, "x" * 121, "too long a title")
        with self.assertRaises(NotificationRejected):
            hooks.notify("not a member", "Hello", "World")
        self.assertFalse(Notification.objects.exists())
