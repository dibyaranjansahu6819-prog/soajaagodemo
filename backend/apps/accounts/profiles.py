"""Small helpers other apps use to read an account (Person 3; Person 2's certificates use get_profile).

Nothing here reads a private field (registration number, mobile) except through the profile the caller already has.
"""
from .models import Role
from .permissions import IsOnboardedMember


def get_profile(user):
    """The member's MemberProfile (has .semester, .joined_at, .name), or None for anyone who has none."""
    return getattr(user, "member_profile", None)


def avatar_url(profile) -> str:
    """The member's photo as a URL (a relative /media/... path in development, the CDN address in production), or ''."""
    avatar = getattr(profile, "avatar", None)
    if not avatar:
        return ""
    try:
        return avatar.url
    except ValueError:
        return ""


def display_name(user) -> str:
    """A name that is safe to show another admin or member. Never an e-mail address, which is a login."""
    if user is None:
        return ""
    if user.role == Role.MAIN_ADMIN:
        return "Main admin"
    if user.role == Role.LOCAL_ADMIN:
        admin = getattr(user, "admin_profile", None)  # select_related("admin_profile") keeps a list free of one query per row
        return (admin.name if admin is not None and admin.name else "") or "Local admin"
    profile = getattr(user, "member_profile", None)
    return profile.name if profile is not None and profile.name else "Member"


class IsMemberWithProfile(IsOnboardedMember):
    """Person 1's IsOnboardedMember, with the same rules, but it loads the profile ONCE and leaves it on the user, so
    `request.user.member_profile` in the view costs no second query. Person 3's member views use this."""

    def _allowed(self, user):
        return getattr(user, "role", None) == Role.MEMBER and hasattr(user, "member_profile")
