"""Calls into Person 1's apps, kept in one place so Person 3's code has one seam.

* audit()  -> apps.audit.services.log_action(user, action, target, request=None, extra=None)
* notify() -> apps.notifications.services.notify(member, title, body)

audit() is NOT optional and does not swallow errors: Person 1's rule is that the audit row is written in the SAME
transaction as the change, so a failed audit entry rolls the change back. Call it inside the `with transaction.atomic()`
block of an admin write. notify() takes a MemberProfile (or a member User), a title of 1 to 120 and a body of 1 to 500
characters, and also writes in the caller's transaction.
"""
from apps.audit.services import log_action
from apps.notifications.services import NotificationRejected, notify as _notify


def audit(user, action, target="", request=None, extra=None):
    return log_action(user, action, target, request=request, extra=extra)


def notify(member, title, body=""):
    """Tell a member something. A person who cannot be notified (an admin, or someone who has not finished onboarding)
    is skipped; every other mistake is a bug and raises."""
    try:
        return _notify(member, title, body or title)
    except NotificationRejected as exc:
        if "finished onboarding" in str(exc) or "Only members" in str(exc):
            return None
        raise
