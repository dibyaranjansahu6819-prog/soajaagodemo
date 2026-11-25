"""Task 1.12 load-test preparation: sign-in tokens for the SEEDED load-test members (`mint_loadtest_tokens`).

Real Google login and the captcha are never bypassed: tokens come from the ordinary `sessions.issue_tokens`,
signed with this environment's SECRET_KEY, for members that `seed_loadtest_members` created.

Where everything is read and written
  * Users and profiles are read with `.using(alias)`.
  * `issue_tokens` -> `RefreshToken.for_user` also stores an OutstandingToken row (token_blacklist app) through
    the DEFAULT manager, i.e. it would land in the normal database. `pinned_database(alias)` routes every ORM
    read and write made inside the block to the load-test alias, so nothing can reach another database.
  * All of it runs in one transaction on that alias: either every token row exists or none does.

The token file holds live bearer credentials. It is written only inside backend/load_tests/tokens/ (git- and
docker-ignored), with owner-only permissions where the OS supports them. Tokens are never printed or logged.
"""
import json
import os
import re
import tempfile
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from django.conf import settings
from django.core.management.base import CommandError
from django.db import router, transaction
from django.utils import timezone

from . import loadtest_seed as seed
from .models import Role, User
from .sessions import issue_tokens

MAX_USERS = 5000  # one account per simulated user; 2x the PDF's 1,500-user peak is 3,000
FILE_VERSION = 1
DEFAULT_FILE_NAME = "loadtest_tokens.json"
_FILE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.json$")


def token_dir() -> Path:
    return Path(settings.BASE_DIR) / "load_tests" / "tokens"


class _PinnedRouter:
    """Sends every read and write to one alias, whatever the code inside asks for."""

    def __init__(self, alias: str):
        self.alias = alias

    def db_for_read(self, model, **hints):
        return self.alias

    db_for_write = db_for_read

    def allow_relation(self, obj1, obj2, **hints):
        return True

    def allow_migrate(self, db, app_label, model_name=None, **hints):
        return None


@contextmanager
def pinned_database(alias: str):
    """Route ALL ORM traffic to `alias` for the duration of the block, then restore the previous routing."""
    marker = object()
    previous = router.__dict__.get("routers", marker)  # `routers` is a cached_property on the router instance
    router.__dict__["routers"] = [_PinnedRouter(alias)]
    try:
        yield
    finally:
        if previous is marker:
            router.__dict__.pop("routers", None)
        else:
            router.__dict__["routers"] = previous


@dataclass
class MintResult:
    database: str
    members_found: int
    minted: int
    path: Path
    dry_run: bool
    population: int = 0
    first_number: int = 0
    last_number: int = 0


def output_path(file_name: str) -> Path:
    """The token file can only live inside load_tests/tokens/ (so the ignore rules always cover it)."""
    if not _FILE_NAME_RE.match(file_name or ""):
        raise CommandError("--output-name must be a plain file name ending in .json (letters, digits, . _ -).")
    return token_dir() / file_name


def spread_indexes(count: int, population: int) -> list[int]:
    """`count` seeded-member numbers spread EVENLY over 1..population (not just the first `count`).

    Strictly increasing, always inside 1..population, and the same inputs always give the same members, so the
    token file and `seed_loadtest_activity` can agree on who was selected.
    """
    if not 1 <= count <= population:
        raise CommandError(f"Cannot select {count} members out of {population} seeded members.")
    return [(k * population) // count + 1 for k in range(count)]


def population_of(alias: str) -> int:
    """How many seeded load-test members exist (they are always numbered 1..that count)."""
    return User.objects.using(alias).filter(
        email__endswith="@" + seed.EMAIL_DOMAIN, member_profile__isnull=False
    ).count()


def resolve_selection(alias: str, users: int, population: int | None) -> tuple[list[int], int]:
    """(member numbers, population) for `users` members; population defaults to every seeded member."""
    population = population_of(alias) if population is None else population
    if not 1 <= population <= seed.MAX_COUNT:
        raise CommandError(f"The seeded population must be between 1 and {seed.MAX_COUNT} (found {population}).")
    if users > population:
        raise CommandError(f"--users ({users}) is more than the {population} seeded members. Seed more first.")
    return spread_indexes(users, population), population


def _load_members(alias: str, indexes: list[int]) -> list:
    emails = [seed.email_for(i) for i in indexes]
    found = {}
    for start in range(0, len(emails), 500):
        chunk = emails[start:start + 500]
        for user in User.objects.using(alias).select_related("member_profile").filter(email__in=chunk):
            found[user.email] = user
    ordered = []
    for number, email in zip(indexes, emails):
        user = found.get(email)
        if user is None:
            raise CommandError(
                f"Seeded member {number} does not exist. Run seed_loadtest_members --count {max(indexes)} (or more) first."
            )
        if user.role != Role.MEMBER or not user.is_active or getattr(user, "member_profile", None) is None:
            raise CommandError(f"Seeded member {number} is not an active member with a profile. Refusing.")
        ordered.append(user)
    return ordered


def _write_private(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temp_name = tempfile.mkstemp(dir=path.parent, prefix=".tmp-", suffix=".json")
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            json.dump(payload, handle)
        try:
            os.chmod(temp_name, 0o600)  # owner only (a no-op on Windows)
        except OSError:
            pass
        os.replace(temp_name, path)
    except BaseException:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def mint_tokens(alias: str, users: int, *, database_name: str, path: Path, dry_run=False, overwrite=False,
                population: int | None = None) -> MintResult:
    """Issue tokens for `users` seeded members spread across the whole seeded population and write the token file.
    Nothing else is created."""
    if alias != seed.LOADTEST_ALIAS:  # defense in depth, before any query
        raise seed.UnsafeTarget(f"Tokens are only minted on the {seed.LOADTEST_ALIAS!r} database alias.")
    if not 1 <= users <= MAX_USERS:
        raise CommandError(f"--users must be between 1 and {MAX_USERS}.")
    if path.exists() and not overwrite and not dry_run:
        raise CommandError("The token file already exists. Use --overwrite to replace it (old tokens stop being used).")

    with pinned_database(alias), transaction.atomic(using=alias):
        indexes, population = resolve_selection(alias, users, population)
        members = _load_members(alias, indexes)
        spread = dict(population=population, first_number=indexes[0], last_number=indexes[-1])
        if dry_run:
            return MintResult(database_name, len(members), 0, path, True, **spread)
        entries = []
        for number, user in zip(indexes, members):
            access, refresh = issue_tokens(user)  # also stores the OutstandingToken row, on `alias` (pinned)
            entries.append({
                "number": number,
                "email": user.email,
                "userId": user.pk,
                "profileId": user.member_profile.pk,
                "access": access,
                "refresh": refresh,
            })
        payload = {
            "version": FILE_VERSION,
            "database": database_name,
            "population": population,
            "createdAt": timezone.now().isoformat(),
            "users": entries,
        }
        _write_private(path, payload)  # inside the transaction: a failed write rolls the token rows back too
    return MintResult(database_name, len(members), len(entries), path, False, **spread)
