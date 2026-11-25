"""Task 1.11 — the helper every app uses to tell a member something.

    from apps.notifications.services import notify

    notify(profile, "You are in!", "Welcome to SOA JAAGO.")
    notify(request.user, "Certificate requested", "We will tell you when it is ready.")

Arguments
  member  a MemberProfile, or the User of an onboarded member (it is turned into their profile).
          Admins, users who have not finished onboarding and anything else are rejected.
  title   plain text, 1 to 120 characters after trimming.
  body    plain text, 1 to 500 characters after trimming.

The text is stored exactly as given (no HTML is interpreted or removed), so callers must pass text, never
markup, and must not put private data (registration number, mobile number, emergency contact) in it.
The row is written synchronously in the CALLER'S transaction: if the caller rolls back, so does the
notification. Bad input raises NotificationRejected (a ValueError), which is a bug in the calling code.
"""
from apps.accounts.models import MemberProfile, Role, User

from .models import BODY_MAX, TITLE_MAX, Notification


class NotificationRejected(ValueError):
    """notify() was called with something it will not store."""


def _profile_for(member) -> MemberProfile:
    if isinstance(member, MemberProfile):
        if member.pk is None:
            raise NotificationRejected("The member profile has not been saved.")
        return member
    if isinstance(member, User):
        if member.role != Role.MEMBER:
            raise NotificationRejected("Only members can be notified.")
        profile = MemberProfile.objects.filter(user_id=member.pk).first()
        if profile is None:
            raise NotificationRejected("This member has not finished onboarding.")
        return profile
    raise NotificationRejected("member must be a MemberProfile or a member User.")


def _clean(name: str, value, limit: int) -> str:
    if not isinstance(value, str):
        raise NotificationRejected(f"The {name} must be text.")
    value = value.strip()
    if not value:
        raise NotificationRejected(f"The {name} cannot be blank.")
    if len(value) > limit:
        raise NotificationRejected(f"The {name} can be at most {limit} characters.")
    if "\x00" in value:  # PostgreSQL cannot store NUL characters in text
        raise NotificationRejected(f"The {name} contains an invalid character.")
    return value


def notify(member, title, body) -> Notification:
    """Create an unread notification for `member` and return it. See the module docstring."""
    profile = _profile_for(member)
    return Notification.objects.create(
        member=profile, title=_clean("title", title, TITLE_MAX), body=_clean("body", body, BODY_MAX)
    )
