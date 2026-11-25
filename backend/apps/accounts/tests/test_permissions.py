"""Task 1.2 — each permission class has allowed and forbidden cases.

Needs Django:  python manage.py test apps.accounts
"""
from django.test import TestCase, override_settings
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from apps.accounts.models import Role, Team, User
from apps.accounts.permissions import IsAttendanceAdmin, IsEventAdmin, IsMainAdmin, IsMember

FAST_HASHER = ["django.contrib.auth.hashers.MD5PasswordHasher"]


def view_for(*permissions):
    class ProtectedView(APIView):
        permission_classes = list(permissions)

        def get(self, request):
            return Response({"ok": True})

    return ProtectedView.as_view()


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class PermissionClassTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.member = User.objects.create_user("member@example.com", "pw")
        cls.main_admin = User.objects.create_superuser("main@example.com", "pw")
        cls.attendance = User.objects.create_user("scan@example.com", "pw", role=Role.LOCAL_ADMIN, team=Team.ATTENDANCE)
        cls.events = User.objects.create_user("events@example.com", "pw", role=Role.LOCAL_ADMIN, team=Team.EVENTS)

    def status_for(self, permission, user=None):
        request = APIRequestFactory().get("/")
        if user is not None:
            force_authenticate(request, user=user)
        return view_for(permission)(request).status_code

    # ---- IsMember
    def test_is_member_allows_a_member(self):
        self.assertEqual(self.status_for(IsMember, self.member), 200)

    def test_is_member_forbids_admins_and_anonymous(self):
        for admin in (self.main_admin, self.attendance, self.events):
            self.assertEqual(self.status_for(IsMember, admin), 403)
        self.assertEqual(self.status_for(IsMember), 401)

    # ---- IsMainAdmin
    def test_is_main_admin_allows_only_the_main_admin(self):
        self.assertEqual(self.status_for(IsMainAdmin, self.main_admin), 200)

    def test_is_main_admin_forbids_members_local_admins_and_anonymous(self):
        for user in (self.member, self.attendance, self.events):
            self.assertEqual(self.status_for(IsMainAdmin, user), 403)
        self.assertEqual(self.status_for(IsMainAdmin), 401)

    # ---- IsAttendanceAdmin
    def test_is_attendance_admin_allows_only_the_attendance_team(self):
        self.assertEqual(self.status_for(IsAttendanceAdmin, self.attendance), 200)

    def test_is_attendance_admin_forbids_everyone_else_including_main_admin(self):
        for user in (self.member, self.main_admin, self.events):
            self.assertEqual(self.status_for(IsAttendanceAdmin, user), 403)
        self.assertEqual(self.status_for(IsAttendanceAdmin), 401)

    # ---- IsEventAdmin
    def test_is_event_admin_allows_only_the_event_team(self):
        self.assertEqual(self.status_for(IsEventAdmin, self.events), 200)

    def test_is_event_admin_forbids_everyone_else_including_main_admin(self):
        for user in (self.member, self.main_admin, self.attendance):
            self.assertEqual(self.status_for(IsEventAdmin, user), 403)
        self.assertEqual(self.status_for(IsEventAdmin), 401)

    # ---- shared rules
    def test_disabled_accounts_are_refused_by_every_class(self):
        for user, permission in (
            (self.member, IsMember),
            (self.main_admin, IsMainAdmin),
            (self.attendance, IsAttendanceAdmin),
            (self.events, IsEventAdmin),
        ):
            user.is_active = False
            try:
                self.assertEqual(self.status_for(permission, user), 403)
            finally:
                user.is_active = True

    def test_classes_can_be_combined_for_the_attendance_scan(self):
        combined = IsAttendanceAdmin | IsMainAdmin
        self.assertEqual(self.status_for(combined, self.attendance), 200)
        self.assertEqual(self.status_for(combined, self.main_admin), 200)
        self.assertEqual(self.status_for(combined, self.events), 403)
        self.assertEqual(self.status_for(combined, self.member), 403)

    def test_a_view_that_forgets_its_permission_class_is_denied(self):
        class Forgetful(APIView):
            def get(self, request):
                return Response({"ok": True})

        request = APIRequestFactory().get("/")
        force_authenticate(request, user=self.main_admin)
        self.assertEqual(Forgetful.as_view()(request).status_code, 403)
