"""
The ONLY place the posters app imports Person 1's pieces from (same idea as apps/content/admin_deps.py).
Today these are the stand-ins in apps/accounts and apps/audit.
"""
from apps.accounts.permissions import IsEventAdmin, IsMainAdmin  # noqa: F401
from apps.audit.services import log_action  # noqa: F401
