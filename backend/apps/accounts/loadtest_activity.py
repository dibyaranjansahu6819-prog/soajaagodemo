"""Task 1.12 load-test preparation: realistic notifications and a valid trust chain for the SELECTED test members
(`seed_loadtest_activity`). Loadtest-only data: it touches only seeded `@loadtest.invalid` members and one inert root
admin, and only through the guarded `loadtest` alias.

Why: seeded members have no notifications and no trust records, so `member/notifications/` would only ever read empty
lists and `member/trust/` would never walk a chain. That makes the latency numbers optimistic.

Who is selected: the SAME members `mint_loadtest_tokens` selects for the same `--users` / `--population`
(`loadtest_tokens.spread_indexes`), so every member that gets a token also has realistic data.

What it creates (all in one transaction on the load-test alias; nothing is ever updated or deleted)
  * Notifications: each selected member gets 0, 1, 3, 6 or 12 synthetic notices (fixed pattern per member), the
    older ones marked read. Rows are marked by the title prefix "Load test notice".
  * Trust chain: `--trusted-percent` of the selected members become trusted, spread evenly over the selection.
    The first few ("founders") are vouched by ONE inert root admin account (`loadtest-admin@loadtest.invalid`: role
    main_admin, unusable password, so nobody can sign in as it). Every other trusted member is vouched by an
    EARLIER trusted member (a tree with 3 children each), so every chain is several links long and ends at that
    main admin. Records go through TrustRecord's own validation (the chain rule is enforced on every insert).
Rerun-safe: members that already have the data are skipped.
"""
import random
from dataclasses import dataclass

from django.core.management.base import CommandError
from django.db import transaction
from django.utils import timezone

from apps.notifications.models import Notification

from . import loadtest_seed as seed
from . import loadtest_tokens as tokens
from .models import MemberProfile, Role, TrustRecord, User

ROOT_EMAIL = f"loadtest-admin@{seed.EMAIL_DOMAIN}"
TITLE_PREFIX = "Load test notice"
TRUST_NOTE = "Synthetic load-test vouch."
NOTICE_COUNTS = [0, 1, 3, 6, 12]
NOTICE_WEIGHTS = [20, 20, 25, 20, 15]
CHILDREN_PER_VOUCHER = 3
MAX_FOUNDERS = 100  # same ceiling as the real founding-seed endpoint


@dataclass
class ActivityResult:
    database: str
    dry_run: bool
    selected: int
    notifications_created: int = 0
    members_with_notifications: int = 0
    trusted_total: int = 0
    trust_records_created: int = 0
    founders: int = 0
    root_admin_created: bool = False
    max_depth: int = 0


def notice_count(number: int) -> int:
    """How many notices seeded member `number` gets (always the same for the same member)."""
    return random.Random(f"soajaago-loadtest-notices-{number}").choices(NOTICE_COUNTS, weights=NOTICE_WEIGHTS)[0]


def trust_plan(selected: int, percent: int, founders: int) -> tuple[list[int], int]:
    """(positions in the selection that are trusted, founder count). Positions are spread evenly."""
    trusted = round(selected * percent / 100)
    if trusted == 0:
        return [], 0
    positions = [(k * selected) // trusted for k in range(trusted)]
    return positions, min(max(founders, 1), trusted)


def _voucher_position(k: int, founders: int) -> int | None:
    """Position (within the trusted list) of whoever vouches for the k-th trusted member; None = the root admin."""
    return None if k < founders else (k - founders) // CHILDREN_PER_VOUCHER


def _in_chunks(queryset_for, values, size=500):
    """Run `queryset_for(chunk)` over `values` in pieces (keeps every IN list small) and yield all rows."""
    for start in range(0, len(values), size):
        yield from queryset_for(values[start:start + size])


def _root_admin(alias: str, *, create: bool):
    user = User.objects.using(alias).filter(email=ROOT_EMAIL).first()
    if user is None:
        return None if not create else User.objects.create_superuser(ROOT_EMAIL, None)  # no password: cannot sign in
    if user.role != Role.MAIN_ADMIN or not user.is_active or user.has_usable_password():
        raise CommandError("The load-test root admin account exists but is not the expected inert main admin. Refusing.")
    return user


def seed_activity(alias: str, users: int, *, database_name: str, population: int | None = None,
                  trusted_percent: int = 20, founders: int = 10, dry_run: bool = False) -> ActivityResult:
    if alias != seed.LOADTEST_ALIAS:  # defense in depth, before any query
        raise seed.UnsafeTarget(f"Activity is only seeded on the {seed.LOADTEST_ALIAS!r} database alias.")
    if not 1 <= users <= tokens.MAX_USERS:
        raise CommandError(f"--users must be between 1 and {tokens.MAX_USERS}.")
    if not 0 <= trusted_percent <= 100:
        raise CommandError("--trusted-percent must be between 0 and 100.")
    if not 1 <= founders <= MAX_FOUNDERS:
        raise CommandError(f"--founders must be between 1 and {MAX_FOUNDERS}.")

    with tokens.pinned_database(alias), transaction.atomic(using=alias):
        indexes, population = tokens.resolve_selection(alias, users, population)
        profiles = {
            p.user.email: p
            for p in _in_chunks(
                lambda chunk: MemberProfile.objects.using(alias).select_related("user").filter(user__email__in=chunk),
                [seed.email_for(i) for i in indexes],
            )
        }
        selected = []
        for number in indexes:
            profile = profiles.get(seed.email_for(number))
            if profile is None:
                raise CommandError(f"Seeded member {number} does not exist. Seed members first.")
            selected.append((number, profile))
        result = ActivityResult(database_name, dry_run, len(selected))

        # ---------------------------------------------------------------- notifications
        already = set(_in_chunks(
            lambda chunk: Notification.objects.using(alias).filter(
                member_id__in=chunk, title__startswith=TITLE_PREFIX
            ).values_list("member_id", flat=True).distinct(),
            [p.pk for _n, p in selected],
        ))
        rows = []
        for number, profile in selected:
            count = notice_count(number)
            if count == 0 or profile.pk in already:
                continue
            result.members_with_notifications += 1
            read_until = int(count * 0.6)  # the older notices were read, the newest ones are still unread
            now = timezone.now()
            for j in range(1, count + 1):
                rows.append(Notification(
                    member=profile,
                    title=f"{TITLE_PREFIX} {j}",
                    body=f"Synthetic load-test notification {j} for seeded member {number}.",
                    read_at=now if j <= read_until else None,
                ))
        result.notifications_created = len(rows)

        # ---------------------------------------------------------------- trust chain
        positions, founder_count = trust_plan(len(selected), trusted_percent, founders)
        trusted = [selected[p][1] for p in positions]
        result.trusted_total, result.founders = len(trusted), founder_count
        has_record = set(_in_chunks(
            lambda chunk: TrustRecord.objects.using(alias).filter(member_id__in=chunk).values_list("member_id", flat=True),
            [p.pk for p in trusted],
        ))
        root = _root_admin(alias, create=False)
        pending = [(k, profile) for k, profile in enumerate(trusted) if profile.pk not in has_record]
        result.trust_records_created = len(pending)
        result.root_admin_created = bool(pending) and root is None
        depth = {}
        for k, profile in enumerate(trusted):
            parent = _voucher_position(k, founder_count)
            depth[k] = 1 if parent is None else depth[parent] + 1
        result.max_depth = max(depth.values(), default=0)

        if dry_run:
            return result

        if rows:
            Notification.objects.using(alias).bulk_create(rows, batch_size=1000)
        if pending:
            if root is None:
                root = _root_admin(alias, create=True)
            records = []
            for k, profile in pending:
                parent = _voucher_position(k, founder_count)
                voucher = root if parent is None else trusted[parent].user
                records.append(TrustRecord(member=profile, vouched_by=voucher, note=TRUST_NOTE))
            # Validated one by one, in order (a voucher is always created before the members it vouches for), inside
            # this transaction: a record that breaks the chain rule rejects everything.
            TrustRecord.objects.using(alias).bulk_create(records)
    return result
