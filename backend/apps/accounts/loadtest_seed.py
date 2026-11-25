"""Task 1.12 load-test preparation: dummy members for the 100,000-member load test (work plan v3 §4, "Proof").

Used only by `manage.py seed_loadtest_members`. Nothing here is imported by the API.

Safety model (every rule must hold or the command refuses):
  * the target is the database alias "loadtest", configured by LOADTEST_DATABASE_URL (config/settings.py);
  * it must be PostgreSQL, its database NAME must contain "loadtest", and that NAME must differ from the
    name of every other configured database (default, direct), so the development or production database
    can never be the target;
  * production settings (config.settings_prod) are refused outright;
  * a real run needs --confirm-database <that exact database name>; --dry-run needs no confirmation;
  * the live connection is verified (PostgreSQL, right database, tables migrated) before anything is written.
Seeded accounts use the reserved domain `loadtest.invalid`, so they can always be told apart.

Rerun-safe: member number i always has the same e-mail, registration number and attributes. A rerun skips
members that exist and creates only the missing ones. JAAGO IDs are reserved from JaagoIdSequence under its
row lock, exactly as next_jaago_id() does, but in one block.
"""
import random
import re
from dataclasses import dataclass, field
from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.core.management.base import CommandError
from django.db import transaction
from django.utils import timezone

from .models import JaagoIdSequence, MemberProfile, MemberType, Role, User

LOADTEST_ALIAS = "loadtest"
EMAIL_DOMAIN = "loadtest.invalid"  # reserved TLD: can never be a real address
MAX_COUNT = 200_000
DEFAULT_BATCH_SIZE = 1000
MAX_BATCH_SIZE = 5000
REQUIRED_TABLES = {"accounts_user", "accounts_memberprofile", "accounts_jaagoidsequence"}

_FIRST = ["Aarav", "Asha", "Bhavna", "Chirag", "Divya", "Esha", "Farhan", "Gita", "Harsh", "Isha", "Jatin",
          "Kavya", "Lakshmi", "Manoj", "Neha", "Omkar", "Priya", "Rahul", "Sneha", "Tanvi", "Uday", "Vikram"]
_LAST = ["Rao", "Das", "Patel", "Nair", "Singh", "Mishra", "Sahu", "Behera", "Panda", "Mohanty", "Jena", "Dash"]
_COLLEGES = [f"Test College {n}" for n in range(1, 13)]
_BRANCHES = ["CSE", "ECE", "EEE", "Mechanical", "Civil", "IT", "Biotech", "Mathematics"]
_AREAS = ["North Zone", "South Zone", "East Zone", "West Zone", "Central Zone", "Old Town", "New Town"]
_PROFESSIONS = ["Teacher", "Shop owner", "Engineer", "Doctor", "Artist", "Farmer", "Accountant", "Driver"]
_SKILLS = ["Design", "Photography", "Public speaking", "Coding", "Writing", "First aid", "Cooking",
           "Video editing", "Music", "Teaching", "Event planning", "Fundraising"]
_SEMESTER_WEIGHTS = [14, 14, 16, 16, 14, 12, 8, 6]  # semesters 1..8: more juniors than final years
_TYPE_WEIGHTS = {MemberType.STUDENT: 70, MemberType.LOCAL: 15, MemberType.VOLUNTEER: 15}
LEADER_PERCENT = 2


class UnsafeTarget(CommandError):
    """The load-test safety guard refused to continue."""


# --------------------------------------------------------------------------- safety guard
def check_target(databases: dict, settings_module: str) -> dict:
    """Return the load-test database settings, or raise UnsafeTarget. Pure: no connection is made."""
    if str(settings_module).endswith("settings_prod"):
        raise UnsafeTarget("Refusing to run under production settings. Use a development shell with LOADTEST_DATABASE_URL.")
    target = databases.get(LOADTEST_ALIAS)
    if target is None:
        raise UnsafeTarget("No load-test database is configured. Set LOADTEST_DATABASE_URL (a dedicated PostgreSQL database).")
    if target.get("ENGINE") != "django.db.backends.postgresql":
        raise UnsafeTarget("The load-test database must be PostgreSQL.")
    name = str(target.get("NAME") or "")
    if "loadtest" not in re.sub(r"[^a-z0-9]", "", name.lower()):
        raise UnsafeTarget('The load-test database name must contain "loadtest" (for example soajaago_loadtest).')
    for alias, other in databases.items():
        if alias != LOADTEST_ALIAS and str(other.get("NAME") or "") == name:
            raise UnsafeTarget(f"The load-test database has the same name as the {alias!r} database. Refusing.")
    return target


def check_confirmation(target: dict, confirmed_name: str | None) -> None:
    if not confirmed_name or confirmed_name != str(target.get("NAME")):
        raise UnsafeTarget(
            f"Add --confirm-database {target.get('NAME')} to confirm this is the load-test database."
        )


def verify_connection(connection, expected_name: str) -> None:
    """Prove the live connection is the right, migrated PostgreSQL database BEFORE anything is written."""
    if connection.vendor != "postgresql":
        raise UnsafeTarget("The load-test connection is not PostgreSQL.")
    try:
        connection.ensure_connection()
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database()")
            actual = cursor.fetchone()[0]
        tables = set(connection.introspection.table_names())
    except Exception as exc:  # noqa: BLE001 - report the class only; messages can contain credentials
        raise UnsafeTarget(f"Cannot connect to the load-test database ({type(exc).__name__}).") from None
    if actual != expected_name:
        raise UnsafeTarget("The connected database is not the configured load-test database.")
    missing = REQUIRED_TABLES - tables
    if missing:
        raise UnsafeTarget("The load-test database is not migrated (missing tables). Migrate it first; this command never does.")


# --------------------------------------------------------------------------- deterministic member data
def email_for(index: int) -> str:
    return f"member-{index:06d}@{EMAIL_DOMAIN}"


def reg_no_for(index: int) -> str:
    return f"99{index:08d}"  # always exactly 10 ASCII digits (index <= MAX_COUNT < 10**8)


def member_fields(index: int, today=None) -> dict:
    """Everything about member number `index` except the JAAGO ID. The same index always gives the same data."""
    rng = random.Random(f"soajaago-loadtest-{index}")
    today = today or timezone.localdate()
    member_type = rng.choices(list(_TYPE_WEIGHTS), weights=list(_TYPE_WEIGHTS.values()))[0]
    student = member_type == MemberType.STUDENT
    name = f"{rng.choice(_FIRST)} {rng.choice(_LAST)}"
    return {
        "email": email_for(index),
        "reg_no": reg_no_for(index),
        "name": name,
        "name_search": name.lower(),  # bulk_create skips MemberProfile.save(), which normally sets it
        "semester": rng.choices(range(1, 9), weights=_SEMESTER_WEIGHTS)[0],
        "member_type": member_type,
        "age": rng.randint(17, 26) if student else rng.randint(18, 60),
        "profession": "Student" if student else rng.choice(_PROFESSIONS),
        "mobile": f"{rng.choice('6789')}{rng.randrange(10**9):09d}",
        "college": rng.choice(_COLLEGES) if student else "",
        "branch": rng.choice(_BRANCHES) if student else "",
        "area": rng.choice(_AREAS),
        "skills": rng.sample(_SKILLS, rng.randint(0, 3)),
        "is_leader": rng.randrange(100) < LEADER_PERCENT,
        "joined_at": today - timedelta(days=rng.randrange(0, 730)),
    }


# --------------------------------------------------------------------------- seeding
@dataclass
class SeedResult:
    dry_run: bool
    requested: int
    already_present: int
    to_create: int
    year: int
    first_number: int | None = None
    last_number: int | None = None
    created: int = 0
    leaders: int = 0
    by_type: dict = field(default_factory=dict)

    def id_range(self) -> str:
        if not self.to_create:
            return "none"
        return f"JG-{self.year}-{self.first_number:04d} to JG-{self.year}-{self.last_number:04d}"


def _chunks(items, size):
    for start in range(0, len(items), size):
        yield items[start:start + size]


def _plan(alias: str, count: int) -> list[int]:
    """The member numbers (1..count) that do not exist yet. Refuses on any inconsistency or foreign clash."""
    suffix = f"@{EMAIL_DOMAIN}"
    existing = set(User.objects.using(alias).filter(email__endswith=suffix).values_list("email", flat=True))
    with_profile = MemberProfile.objects.using(alias).filter(user__email__endswith=suffix).count()
    if with_profile != len(existing):
        raise CommandError("Some load-test users have no profile (earlier data is inconsistent). Refusing to continue.")
    missing = [i for i in range(1, count + 1) if email_for(i) not in existing]
    for chunk in _chunks(missing, 500):
        if MemberProfile.objects.using(alias).filter(reg_no__in=[reg_no_for(i) for i in chunk]).exists():
            raise CommandError("A registration number this command would use already belongs to another member. Refusing.")
    return missing


def _insert_chunk(alias: str, indexes: list[int], first_number: int, offset: int, year: int, password: str) -> None:
    rows = [member_fields(i) for i in indexes]
    User.objects.using(alias).bulk_create(
        [User(email=r["email"], role=Role.MEMBER, password=password) for r in rows]
    )
    ids = dict(User.objects.using(alias).filter(email__in=[r["email"] for r in rows]).values_list("email", "id"))
    profiles = []
    for k, row in enumerate(rows):
        data = {key: value for key, value in row.items() if key != "email"}
        profiles.append(
            MemberProfile(user_id=ids[row["email"]], jaago_id=f"JG-{year}-{first_number + offset + k:04d}", **data)
        )
    MemberProfile.objects.using(alias).bulk_create(profiles)


def seed_members(alias: str, count: int, *, dry_run: bool = False, batch_size: int = DEFAULT_BATCH_SIZE) -> SeedResult:
    """Create members 1..count that do not exist yet, in ONE transaction (all or nothing)."""
    # Defense in depth: checked before anything else, so no query can ever reach another database.
    if alias != LOADTEST_ALIAS:
        raise UnsafeTarget(f"seed_members only writes to the {LOADTEST_ALIAS!r} database alias.")
    if not 1 <= count <= MAX_COUNT:
        raise CommandError(f"--count must be between 1 and {MAX_COUNT}.")
    if not 1 <= batch_size <= MAX_BATCH_SIZE:
        raise CommandError(f"--batch-size must be between 1 and {MAX_BATCH_SIZE}.")
    year = timezone.localdate().year

    with transaction.atomic(using=alias):
        if dry_run:
            sequence = JaagoIdSequence.objects.using(alias).filter(year=year).first()
            last = sequence.last_number if sequence else 0
        else:
            # Same locking as services.next_jaago_id(): concurrent registrations and reruns are serialised.
            JaagoIdSequence.objects.using(alias).get_or_create(year=year)
            sequence = JaagoIdSequence.objects.using(alias).select_for_update().get(year=year)
            last = sequence.last_number

        missing = _plan(alias, count)
        result = SeedResult(
            dry_run=dry_run, requested=count, already_present=count - len(missing), to_create=len(missing), year=year,
        )
        if missing:
            result.first_number, result.last_number = last + 1, last + len(missing)
        previews = [member_fields(i) for i in missing]
        result.leaders = sum(1 for r in previews if r["is_leader"])
        for row in previews:
            result.by_type[row["member_type"]] = result.by_type.get(row["member_type"], 0) + 1
        if dry_run or not missing:
            return result

        password = make_password(None)  # unusable: members sign in with Google, never with a password
        offset = 0
        for chunk in _chunks(missing, batch_size):
            _insert_chunk(alias, chunk, last + 1, offset, year, password)
            offset += len(chunk)
        sequence.last_number = last + len(missing)
        sequence.save(update_fields=["last_number"])
        result.created = len(missing)
    return result
