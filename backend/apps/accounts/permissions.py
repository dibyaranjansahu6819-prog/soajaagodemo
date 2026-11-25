"""Task 1.2 — the four explicit permission classes every view must choose from.

Authorization is default-deny (config.api.permissions.DenyAll is the project default), so a view
only opens up by naming one of these on purpose. Each class requires an authenticated, ACTIVE
user with exactly the right role (and team for local admins):

  IsMember           role member
  IsMainAdmin        role main_admin
  IsAttendanceAdmin  role local_admin AND team attendance   (strictly the team)
  IsEventAdmin       role local_admin AND team events

Roles never imply each other: a main admin is not a member, and a local admin never gets the
other team's powers. To allow several roles combine classes, e.g. the attendance scan endpoint
uses  permission_classes = [IsAttendanceAdmin | IsMainAdmin].

Object-level checks (a member reading only their own data) stay in each view/queryset.
An admin whose `must_change_password` flag is set (temporary password) is refused by every class
here until the password is changed (Task 1.7), except on views marked `allow_pending_password_change`.
Separation of member and admin TOKENS (audience, cookie) is added with the session endpoints
in Task 1.5; these classes check the user's role only.
"""
from rest_framework.permissions import BasePermission

from .models import MemberProfile, Role, Team, TrustRecord


class _RolePermission(BasePermission):
    message = "You do not have permission to perform this action."

    def _allowed(self, user) -> bool:  # pragma: no cover - overridden
        raise NotImplementedError

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if user is None or not user.is_authenticated or not getattr(user, "is_active", False):
            return False
        if not self._allowed(user):
            return False
        # Task 1.7: an admin on a temporary password may do nothing but change it (and log out / see
        # who they are). Views that must stay reachable set `allow_pending_password_change = True`.
        if getattr(user, "must_change_password", False) and not getattr(view, "allow_pending_password_change", False):
            self.message = "You must change your temporary password before continuing."
            return False
        return True


class IsMember(_RolePermission):
    def _allowed(self, user):
        return getattr(user, "role", None) == Role.MEMBER


class IsMainAdmin(_RolePermission):
    def _allowed(self, user):
        return getattr(user, "role", None) == Role.MAIN_ADMIN


class IsAttendanceAdmin(_RolePermission):
    def _allowed(self, user):
        return getattr(user, "role", None) == Role.LOCAL_ADMIN and getattr(user, "team", None) == Team.ATTENDANCE


class IsEventAdmin(_RolePermission):
    def _allowed(self, user):
        return getattr(user, "role", None) == Role.LOCAL_ADMIN and getattr(user, "team", None) == Team.EVENTS


class IsTrustedMember(_RolePermission):
    """Task 1.9: a member who has a trust record (founding or vouched). Everyone else gets 403."""

    message = "Only trusted members can vouch for others."

    def _allowed(self, user):
        return getattr(user, "role", None) == Role.MEMBER and TrustRecord.objects.filter(member__user_id=user.pk).exists()


class IsOnboardedMember(_RolePermission):
    """Task 1.10: a member who has finished onboarding (has a MemberProfile)."""

    message = "Complete onboarding first."

    def _allowed(self, user):
        return getattr(user, "role", None) == Role.MEMBER and MemberProfile.objects.filter(user_id=user.pk).exists()
