"""Task 1.2 — the custom User. Needs Django:  python manage.py test apps.accounts"""
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings

from apps.accounts.models import Role, Team, User

FAST_HASHER = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # speed only; see PasswordHashingTests


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class UserModelTests(TestCase):
    def test_roles_and_teams_are_exactly_the_agreed_ones(self):
        self.assertEqual(set(Role.values), {"member", "main_admin", "local_admin"})  # no teacher, no leader
        self.assertEqual(set(Team.values), {"attendance", "events"})

    def test_login_field_is_email_and_it_is_normalised(self):
        user = User.objects.create_user("  Asha.Rao@Example.COM ", "pw-for-tests")
        self.assertEqual(User.USERNAME_FIELD, "email")
        self.assertEqual(user.email, "asha.rao@example.com")
        self.assertEqual(user.role, Role.MEMBER)
        self.assertIsNone(user.team)
        self.assertTrue(user.is_active)

    def test_email_is_unique_ignoring_case(self):
        User.objects.create_user("a@example.com", "pw")
        with self.assertRaises(ValidationError):
            User.objects.create_user("A@Example.com", "pw")

    def test_email_is_required(self):
        with self.assertRaises(ValueError):
            User.objects.create_user("", "pw")

    def test_member_without_password_has_no_usable_password(self):
        user = User.objects.create_user("g@example.com")  # Google members have no password
        self.assertFalse(user.has_usable_password())

    def test_local_admin_needs_a_valid_team(self):
        admin = User.objects.create_user("scan@example.com", "pw", role=Role.LOCAL_ADMIN, team=Team.ATTENDANCE)
        self.assertTrue(admin.is_attendance_admin)
        self.assertFalse(admin.is_event_admin)
        with self.assertRaises(ValidationError):
            User.objects.create_user("noteam@example.com", "pw", role=Role.LOCAL_ADMIN)
        with self.assertRaises(ValidationError):
            User.objects.create_user("badteam@example.com", "pw", role=Role.LOCAL_ADMIN, team="finance")

    def test_members_and_main_admin_cannot_have_a_team(self):
        with self.assertRaises(ValidationError):
            User.objects.create_user("m@example.com", "pw", team=Team.EVENTS)
        with self.assertRaises(ValidationError):
            User.objects.create_user("x@example.com", "pw", role=Role.MAIN_ADMIN, team=Team.EVENTS)

    def test_teacher_role_does_not_exist(self):
        with self.assertRaises(ValidationError):
            User.objects.create_user("t@example.com", "pw", role="teacher")

    def test_database_itself_rejects_a_local_admin_without_team(self):
        # Bypasses full_clean on purpose: the DB constraint is the last line of defence.
        with self.assertRaises(IntegrityError), transaction.atomic():
            User(email="raw@example.com", role=Role.LOCAL_ADMIN, team=None).save()

    def test_database_itself_rejects_an_unknown_role(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            User(email="raw2@example.com", role="teacher").save()

    def test_createsuperuser_makes_the_main_admin(self):
        user = User.objects.create_superuser("boss@example.com", "pw", role=Role.MEMBER, team=Team.EVENTS)
        self.assertEqual(user.role, Role.MAIN_ADMIN)  # role cannot be overridden
        self.assertIsNone(user.team)
        self.assertTrue(user.is_main_admin)


class PasswordHashingTests(TestCase):
    """Runs with the project's real hashers."""

    def test_passwords_are_stored_with_argon2(self):
        user = User.objects.create_user("secure@example.com", "a-long-test-passphrase")
        self.assertTrue(user.password.startswith("argon2$"))
        self.assertTrue(user.check_password("a-long-test-passphrase"))
        self.assertFalse(user.check_password("wrong"))
