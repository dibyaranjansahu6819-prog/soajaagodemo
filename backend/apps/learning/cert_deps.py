"""
THE ONLY FILE that touches other people's code for certificates (task 2.8).

Connected to:
    Person 3: apps.impact.badges.badge_for / badge_name (a badge level 1..8 comes from the server's own rules).
    Person 1 (stand-ins today): apps.accounts.permissions (IsMember, IsMainAdmin), apps.accounts.profiles.get_profile,
        apps.audit.services.log_action, and apps.notifications.services.notify (optional; skipped if absent).
    Celery: config/celery.py, with CELERY_BROKER_URL set (or CELERY_TASK_ALWAYS_EAGER in tests).
Nothing here writes its own badge rules: when a piece is missing, requests answer 503 and grant nothing.
"""
from django.conf import settings

from apps.accounts.permissions import IsMainAdmin  # noqa: F401
from apps.accounts.profiles import IsMemberWithProfile as IsMember  # noqa: F401  (certificates need the profile: semester and join date)
from apps.audit.services import log_action  # noqa: F401

try:
    from apps.accounts.profiles import get_profile
except ImportError:  # Person 1's real app may not offer it yet
    get_profile = None
try:
    from apps.impact import badges as _badges
except ImportError:
    _badges = None
from apps.notifications.services import NotificationRejected
from apps.notifications.services import notify as _notify


def notify(user, message):
    """Person 2's call is notify(user, message). Person 1's helper wants a title and a body, so the message is the
    title. Someone who cannot be notified (not onboarded yet) is skipped: it is not an error for the caller."""
    try:
        _notify(user, message, "Open your JAAGO dashboard for the details.")
    except NotificationRejected:
        return None


def badge_for(semester, joined_at):
    """The badge LEVEL reached (1..8) for a member who entered at `semester` and joined on `joined_at`.
    Person 3's badge_for returns a whole description; the certificate only needs the level."""
    return _badges.badge_for(semester, joined_at)["semester"]


def badge_name(level):
    return _badges.badge_name(level)


if _badges is None:  # pragma: no cover - the impact app is part of this project
    badge_for = badge_name = None


class NotReady(Exception):
    """A dependency owned by someone else is missing or not configured (HTTP 503)."""


def celery_ready():
    return bool(getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False) or getattr(settings, "CELERY_BROKER_URL", ""))


def current_badge_level(user):
    """The member's real badge level from server data (never from the client)."""
    if badge_for is None or get_profile is None or not celery_ready():
        raise NotReady
    profile = get_profile(user)
    if profile is None:
        raise NotReady
    return int(badge_for(profile.semester, profile.joined_at) or 0)


def badge_name_for(level):
    return badge_name(level) if badge_name else f"Level {level}"


def display_name_for(user):
    """Real name only (never the username, which may be an email or registration number)."""
    profile = get_profile(user) if get_profile else None
    name = getattr(profile, "display_name", "") or getattr(profile, "name", "")
    return name or "JAAGO Member"


def tell(user, message):
    if notify:
        notify(user, message)


def enqueue(certificate_id):
    from .tasks import generate_certificate
    generate_certificate.delay(certificate_id)
