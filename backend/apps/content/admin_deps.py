"""
The ONLY place the content app imports Person 1's pieces from. Today these resolve to the
stand-ins in apps/accounts and apps/audit; when Person 1's real apps land, change these
lines (if their module paths differ) and nothing else.
"""
from apps.accounts.permissions import IsMainAdmin  # noqa: F401
from apps.accounts.profiles import IsMemberWithProfile  # noqa: F401
from apps.audit.models import AuditLog  # noqa: F401  (the admin activity feed reads it)
from apps.audit.services import log_action  # noqa: F401
