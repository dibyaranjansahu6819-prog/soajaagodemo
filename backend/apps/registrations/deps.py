"""
The ONLY place the registrations app imports Person 1's pieces from.

- log_action, IsMember: Person 1's audit service and permission class (today the stand-ins in apps/audit, apps/accounts).
- notify: Person 1's notification service. It does not exist yet (None), so promotions are not announced. When it
  exists it is called as notify(user, message).
"""
from apps.accounts.permissions import IsMember  # noqa: F401
from apps.audit.services import log_action  # noqa: F401

from apps.notifications.services import NotificationRejected
from apps.notifications.services import notify as _notify


def notify(user, message):
    """Person 2's call is notify(user, message). Person 1's helper wants a title and a body, so the message is the
    title. Someone who cannot be notified (not onboarded yet) is skipped: it is not an error for the caller."""
    try:
        _notify(user, message, "Open your JAAGO dashboard for the details.")
    except NotificationRejected:
        return None
