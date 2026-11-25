from rest_framework.permissions import BasePermission

from apps.accounts.models import Role


class IsVoicesMember(BasePermission):
    """A signed-in member, or the main admin (who posts as a member, if they have a profile). Local admins do not take
    part in Voices.

    Being allowed in is not being allowed to post: that is decided by access.evaluate() on every post."""

    def has_permission(self, request, view):
        u = request.user
        return bool(
            u and u.is_authenticated and u.is_active
            and u.role in (Role.MEMBER, Role.MAIN_ADMIN) and hasattr(u, "member_profile")
            and not getattr(u, "must_change_password", False)
        )
