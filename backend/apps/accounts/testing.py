"""Test helpers shared by every app, built on Person 1's real models and services (no stand-ins)."""
import datetime as dt
import itertools

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from . import roles
from .models import MemberProfile, Role, Team, TrustRecord, User
from .services import create_member_profile

_n = itertools.count(1)
_PROFILE_FIELDS = {"college", "branch", "area", "skills", "member_type", "age", "profession", "reg_no", "mobile"}


class ApiTestCase(TestCase):
    """Clears the cache before each test. Throttle counters live in the cache and are keyed by user id, which repeats
    between tests because the database rolls back, so they would otherwise bleed."""

    def setUp(self):
        super().setUp()
        cache.clear()


def make_member(name="Rohan Das", semester=3, *, avatar="", **extra):
    """A member with a real profile (JAAGO ID from Person 1's counter). Anything create_member_profile does not take
    (qr_epoch, blood_group, joined_at ...) is written straight to the row afterwards."""
    n = next(_n)
    user = User.objects.create_user(f"member{n}@example.com")  # no password: members sign in with Google
    fields = {"name": name, "semester": semester, "reg_no": f"23{n:08d}", "mobile": f"98{n:08d}", "member_type": "student"}
    direct = {k: extra.pop(k) for k in list(extra) if k not in _PROFILE_FIELDS}
    fields.update(extra)
    profile = create_member_profile(user, **fields)
    if avatar:
        direct["avatar"] = avatar
    if direct:
        MemberProfile.objects.filter(pk=profile.pk).update(**direct)
        profile.refresh_from_db()
    return profile


def make_admin(role=Role.MAIN_ADMIN, team=None):
    """An admin account (or, with role=MEMBER, a member account with no profile)."""
    n = next(_n)
    return User.objects.create_user(f"admin{n}@example.com", None, role=role, team=team or None)


def make_trusted(profile, vouched_by=None, note="Founding trusted member"):
    """Make a member trusted the way the founding seed does: a record vouched by a main admin (or by another User)."""
    return TrustRecord.objects.create(member=profile, vouched_by=vouched_by or make_admin(), note=note)


def accept_disclaimer(profile):
    """The member accepts the CURRENT disclaimer, through Person 1's service (the same row the endpoint writes)."""
    from . import disclaimer
    return disclaimer.accept(profile, disclaimer.current_version())[0]


def make_event(title="Drive", status="LIVE", **extra):
    """An event with every required field filled in (Person 2's Event needs a date and a start time)."""
    from apps.content.models import Event
    fields = dict(title=title, description="d", status=status, date=dt.date.today(), start_time=dt.time(9, 0),
                  venue="SUM Hospital", category="Health")
    fields.update(extra)
    return Event.objects.create(**fields)


def make_role_user(role_name):
    """A user of one of the four kinds Person 2's tests name (apps.accounts.roles)."""
    if role_name == roles.MAIN_ADMIN:
        return make_admin()
    if role_name == roles.ATTENDANCE_ADMIN:
        return make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)
    if role_name == roles.EVENT_ADMIN:
        return make_admin(Role.LOCAL_ADMIN, Team.EVENTS)
    return make_member("Member").user


def client_for(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def clear_audit():
    """Empty the audit log between steps of a test. TESTS ONLY: Person 1's log is append-only (its queryset refuses
    delete()), so this goes round it with the raw delete the ORM keeps for internal use."""
    from apps.audit.models import AuditLog
    AuditLog.objects.all()._raw_delete(AuditLog.objects.db)
