"""Shared fixtures for the registrations tests (task 2.6)."""
import datetime as dt
from unittest import mock

from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.accounts.models import User
from apps.accounts.testing import client_for as _client_for, make_role_user
from apps.content.models import Campaign, Event, Mission
from apps.registrations import views

TODAY = dt.date.today()


def make_event(total=2, status=Event.Status.UPCOMING, days=10, title="Camp"):
    return Event.objects.create(
        title=title, description="d", status=status, date=TODAY + dt.timedelta(days=days),
        start_time=dt.time(9, 0), venue="v", category="Health", volunteers_total=total)


def make_mission(total=2, status=Mission.Status.ONGOING, title="Drive"):
    return Mission.objects.create(
        title=title, description="d", status=status, pillar="Environment", location="Puri",
        start_date=TODAY, end_date=TODAY + dt.timedelta(days=30), volunteers_total=total)


def make_campaign(days=30, title="Collect"):
    return Campaign.objects.create(title=title, cause="Environment", goal="100", ends=TODAY + dt.timedelta(days=days))


def make_member(name, role=roles.MEMBER):
    """A member account named `name` (its e-mail is name@example.com). Registrations need only the account, not a profile."""
    if role == roles.MEMBER:
        return User.objects.create_user(f"{name}@example.com")
    return make_role_user(role)


def client_for(user):
    return _client_for(user)


def no_throttle(testcase):
    cache.clear()
    for throttle in (views.IPThrottle, views.DeniedThrottle):
        patcher = mock.patch.object(throttle, "rate", "100000/min")
        patcher.start()
        testcase.addCleanup(patcher.stop)
