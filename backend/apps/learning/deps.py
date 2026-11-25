"""
The ONLY place the learning app imports Person 1's pieces from (today the stand-ins in apps/accounts and apps/audit).
"""
from apps.accounts.permissions import IsEventAdmin, IsMainAdmin, IsMember  # noqa: F401
from apps.audit.services import log_action  # noqa: F401
