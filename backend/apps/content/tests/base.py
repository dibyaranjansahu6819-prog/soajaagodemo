"""Shared helpers for the admin API tests (task 2.3)."""
import json
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.accounts.testing import client_for, make_role_user
from ..admin_views import AdminDeniedThrottle, AdminReadThrottle, AdminWriteThrottle

# One entry per admin endpoint group.
#   create / update : JSON bodies;  marker / marker2 : text that must show on the public
#   endpoint after create / after update (None public = no public endpoint exists).
EVENT = dict(
    title="ZZ Event", description="Every drop counts", status="UPCOMING", date="2027-03-01",
    startTime="09:00:00", endTime="17:00:00", venue="SUM Hospital", contact="+91 674 272 5113",
    category="Health", actionLabel="Register", actionRoute="/events/1",
    imageUrl="/images/e1.jpg", volunteersCurrent=1, volunteersTotal=10,
)
GROUPS = {
    "events": dict(basename="event", audit="event", public="events", create=EVENT,
                   update={"title": "ZZ Event edited"}, marker="ZZ Event", marker2="ZZ Event edited"),
    "missions": dict(basename="mission", audit="mission", public="missions",
                     create=dict(title="ZZ Mission", description="Plant trees", status="Ongoing",
                                 pillar="Environment", location="Puri", startDate="2027-01-01",
                                 endDate="2027-02-01", volunteersCurrent=1, volunteersTotal=5),
                     update={"title": "ZZ Mission edited"}, marker="ZZ Mission", marker2="ZZ Mission edited"),
    "sos": dict(basename="sos", audit="sos", public="sos",
                create=dict(type="Blood Emergency", message="ZZ SOS message", location="SUM Hospital"),
                update={"message": "ZZ SOS edited"}, marker="ZZ SOS message", marker2="ZZ SOS edited"),
    "gallery": dict(basename="gallery", audit="gallery", public="gallery",
                    create=dict(title="ZZ Photo", category="Health", imageUrl="/images/drift-wall/x.jpg", year=2026),
                    update={"title": "ZZ Photo edited"}, marker="ZZ Photo", marker2="ZZ Photo edited"),
    "legends": dict(basename="legend", audit="legend", public="legends",
                    create=dict(name="ZZ Legend", org="SOA ITER", deptBadge="ITER CSE", hours=300,
                                missions=10, quote="Be the change", order=1),
                    update={"name": "ZZ Legend edited"}, marker="ZZ Legend", marker2="ZZ Legend edited"),
    "videos": dict(basename="video", audit="video", public="videos",
                   create=dict(youtubeUrl="https://youtu.be/dQw4w9WgXcQ", title="ZZ Video"),
                   update={"title": "ZZ Video edited"}, marker="dQw4w9WgXcQ", marker2="ZZ Video edited"),
    "pledges": dict(basename="pledge", audit="pledge", public="pledges",
                    create=dict(name="ZZ Pledger", role="Student", date="2026-11-01", pledge="I will plant a tree"),
                    update={"pledge": "ZZ pledge edited"}, marker="ZZ Pledger", marker2="ZZ pledge edited"),
    "stats": dict(basename="stat", audit="stat", public="stats",
                  create=dict(key="zz-stat", label="ZZ", value=5),
                  update={"value": 987654}, marker="zz-stat", marker2="987654"),
    "campaigns": dict(basename="campaign", audit="campaign", public=None,
                      create=dict(title="ZZ Campaign", cause="Environment", goal="100 items", progress=10,
                                  ends="2027-01-01"),
                      update={"progress": 55}, marker=None, marker2=None),
    "skill-requests": dict(basename="skill-request", audit="skill_request", public=None,
                           create=dict(skill="Coding", title="ZZ Skill", org="Tech Cell", mode="Remote"),
                           update={"title": "ZZ Skill edited"}, marker=None, marker2=None),
}


def admin_url(basename, kind="list", **kwargs):
    return reverse(f"content_admin:{basename}-{kind}", kwargs=kwargs or None)


def public_url(name):
    return reverse(f"content_public:{name}")


def dump(response):
    return json.dumps(response.json())


class AdminTestCase(TestCase):
    def setUp(self):
        cache.clear()  # response cache and throttle history
        # Throttles are tested on their own; keep them out of the way elsewhere.
        for throttle in (AdminReadThrottle, AdminWriteThrottle, AdminDeniedThrottle):
            patcher = mock.patch.object(throttle, "rate", "100000/min")
            patcher.start()
            self.addCleanup(patcher.stop)
        self.users = {role: make_role_user(role) for role in roles.ALL_ROLES}  # real accounts of the four kinds
        self.main = self.users[roles.MAIN_ADMIN]
        self.anon = APIClient()
        self.client_main = self.as_user(self.main)

    def as_user(self, user):
        return client_for(user)  # signed in as that account (the JWT is covered by Person 1's own tests)

    def create(self, group, **overrides):
        """Create one object through the API as main admin; returns the JSON."""
        body = {**GROUPS[group]["create"], **overrides}
        response = self.client_main.post(admin_url(GROUPS[group]["basename"]), body, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()
