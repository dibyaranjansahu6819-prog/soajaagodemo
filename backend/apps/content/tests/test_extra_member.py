"""Members' endpoints added for the newest frontend: SOS respond, pledge likes, squad briefs, event dispatch, Live Wire,
and the public page-view counter. Each has an allowed test and a forbidden one, and a refused request leaves nothing."""
import datetime as dt
from unittest import mock

from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_event, make_member
from apps.registrations.models import SquadClaim

from ..extra_views import TrackThrottle
from ..models import (
    EventDispatch, Mission, MissionBrief, Pledge, PledgeLike, RouteView, SOSAlert, SOSResponse, WireItem,
)

TODAY = dt.date(2027, 1, 10)


def make_alert(**kw):
    return SOSAlert.objects.create(**{"active": True, "type": "Blood", "message": "O- needed", "location": "SUM", **kw})


def make_pledge(**kw):
    return Pledge.objects.create(**{"name": "Asha", "date": TODAY, "pledge": "I will plant a tree", "initial_likes": 5, **kw})


def make_mission(title="Teach"):
    return Mission.objects.create(title=title, description="d", status="Ongoing", pillar="Education", location="Puri",
                                  start_date=TODAY, end_date=TODAY + dt.timedelta(days=30), volunteers_total=10)


class SOSRespondTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha, self.bikram = make_member("Asha"), make_member("Bikram")
        self.c, self.cb = client_for(self.asha.user), client_for(self.bikram.user)
        self.alert = make_alert()
        self.url = f"/api/v1/sos/{self.alert.pk}/respond/"

    def test_a_member_confirms_and_the_count_goes_up(self):
        r = self.c.post(self.url)
        self.assertEqual((r.status_code, r.json()), (201, {"responded": True, "respondedCount": 1}))
        self.assertEqual(self.cb.post(self.url).json()["respondedCount"], 2)
        self.alert.refresh_from_db()
        self.assertEqual((self.alert.responded_count, SOSResponse.objects.count()), (2, 2))

    def test_the_banner_shows_the_new_count_at_once(self):
        self.assertEqual(APIClient().get("/api/v1/public/sos/").json()["respondedCount"], 0)  # cached now
        self.c.post(self.url)
        self.assertEqual(APIClient().get("/api/v1/public/sos/").json()["respondedCount"], 1)

    def test_once_per_member_per_alert(self):
        self.c.post(self.url)
        r = self.c.post(self.url)
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You have already confirmed you can respond."))
        self.alert.refresh_from_db()
        self.assertEqual((self.alert.responded_count, SOSResponse.objects.count()), (1, 1))  # nothing counted twice

    def test_a_finished_or_unknown_alert_takes_no_response(self):
        SOSAlert.objects.filter(pk=self.alert.pk).update(active=False)
        self.assertEqual(self.c.post(self.url).status_code, 409)
        self.assertEqual(self.c.post("/api/v1/sos/99999/respond/").status_code, 404)
        self.assertEqual((SOSResponse.objects.count(), SOSAlert.objects.get().responded_count), (0, 0))

    def test_only_signed_in_members(self):
        for client in (APIClient(), client_for(make_admin()), client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS))):
            self.assertIn(client.post(self.url).status_code, (401, 403))
        self.assertEqual((SOSResponse.objects.count(), SOSAlert.objects.get().responded_count), (0, 0))

    def test_get_is_not_allowed(self):
        self.assertEqual(self.c.get(self.url).status_code, 405)


class PledgeLikeTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha, self.bikram = make_member("Asha"), make_member("Bikram")
        self.c, self.cb = client_for(self.asha.user), client_for(self.bikram.user)
        self.pledge = make_pledge()
        self.url = f"/api/v1/pledges/{self.pledge.pk}/like/"

    def count(self):
        self.pledge.refresh_from_db()
        return self.pledge.like_count

    def test_like_adds_to_the_starting_number(self):
        r = self.c.post(self.url)
        self.assertEqual((r.status_code, r.json()), (201, {"liked": True, "likes": 6}))
        self.assertEqual(self.cb.post(self.url).json()["likes"], 7)
        self.assertEqual((self.count(), PledgeLike.objects.count()), (2, 2))

    def test_the_public_card_shows_the_total(self):
        self.c.post(self.url)
        cache.clear()
        card = APIClient().get("/api/v1/public/pledges/").json()[0]
        self.assertEqual((card["initialLikes"], card["likes"]), (5, 6))

    def test_a_second_like_is_refused_and_counts_nothing(self):
        self.c.post(self.url)
        r = self.c.post(self.url)
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already liked this pledge."))
        self.assertEqual((self.count(), PledgeLike.objects.count()), (1, 1))

    def test_unlike_takes_it_back_once(self):
        self.c.post(self.url)
        r = self.c.delete(self.url)
        self.assertEqual((r.status_code, r.json()), (200, {"liked": False, "likes": 5}))
        self.assertEqual(self.c.delete(self.url).status_code, 404)
        self.assertEqual((self.count(), PledgeLike.objects.count()), (0, 0))  # never below zero

    def test_someone_elses_like_is_not_mine_to_remove(self):
        self.cb.post(self.url)
        self.assertEqual(self.c.delete(self.url).status_code, 404)
        self.assertEqual((self.count(), PledgeLike.objects.count()), (1, 1))

    def test_unknown_pledge(self):
        self.assertEqual(self.c.post("/api/v1/pledges/99999/like/").status_code, 404)
        self.assertEqual(self.c.delete("/api/v1/pledges/99999/like/").status_code, 404)

    def test_my_likes_are_only_mine(self):
        other = make_pledge(name="Other")
        self.c.post(self.url)
        self.cb.post(f"/api/v1/pledges/{other.pk}/like/")
        self.assertEqual(self.c.get("/api/v1/me/pledge-likes/").json(), {"ids": [self.pledge.pk]})

    def test_only_signed_in_members(self):
        for client in (APIClient(), client_for(make_admin())):
            self.assertIn(client.post(self.url).status_code, (401, 403))
            self.assertIn(client.get("/api/v1/me/pledge-likes/").status_code, (401, 403))
        self.assertEqual((self.count(), PledgeLike.objects.count()), (0, 0))


class MissionBriefTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha, self.bikram = make_member("Asha"), make_member("Bikram")
        self.c, self.cb = client_for(self.asha.user), client_for(self.bikram.user)
        self.mission, self.other = make_mission(), make_mission("Other")
        MissionBrief.objects.create(mission=self.mission, objective="Run a learning circle", meetup="Gate 2", time="5 PM",
                                    route=["Meet", "Teach"], safety=["Stay in pairs"], ready=["Water", "Kit"])
        MissionBrief.objects.create(mission=self.other, objective="Secret plan")
        self.url = f"/api/v1/member/mission-briefs/{self.mission.pk}/"

    def join(self, member, mission=None, status="CLAIMED"):
        SquadClaim.objects.create(member=member.user, mission=mission or self.mission, role="ground", status=status)

    def test_a_squad_member_sees_the_brief_with_an_unticked_checklist(self):
        self.join(self.asha)
        r = self.c.get(self.url)
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual((body["id"], body["objective"], body["meetup"], body["route"]),
                         (str(self.mission.pk), "Run a learning circle", "Gate 2", ["Meet", "Teach"]))
        self.assertEqual(body["ready"], [{"label": "Water", "done": False}, {"label": "Kit", "done": False}])

    def test_someone_who_has_not_joined_gets_nothing(self):
        r = self.cb.get(self.url)
        self.assertEqual((r.status_code, r.json()["error"]), (403, "Join the squad to see the brief."))
        self.assertNotIn("Gate 2", r.content.decode())

    def test_a_waitlisted_or_left_member_gets_nothing(self):
        self.join(self.asha, status="WAITLISTED")
        self.join(self.bikram, status="LEFT")
        self.assertEqual(self.c.get(self.url).status_code, 403)
        self.assertEqual(self.cb.get(self.url).status_code, 403)

    def test_joining_one_mission_does_not_open_another(self):
        self.join(self.asha)
        r = self.c.get(f"/api/v1/member/mission-briefs/{self.other.pk}/")
        self.assertEqual(r.status_code, 403)
        self.assertNotIn("Secret plan", r.content.decode())

    def test_joined_but_no_brief_written_yet(self):
        bare = make_mission("Bare")
        self.join(self.asha, bare)
        self.assertEqual(self.c.get(f"/api/v1/member/mission-briefs/{bare.pk}/").status_code, 404)

    def test_only_signed_in_members(self):
        self.join(self.asha)
        for client in (APIClient(), client_for(make_admin())):
            self.assertIn(client.get(self.url).status_code, (401, 403))


class DispatchAndWireTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.c = client_for(make_member("Asha").user)

    def test_dispatch_is_keyed_by_event_id(self):
        ev = make_event("Drive")
        EventDispatch.objects.create(event=ev, tag="Green drive", verb="Board the bus", note="Bus at 6:30")
        r = self.c.get("/api/v1/member/event-dispatch/")
        self.assertEqual(r.json(), {"dispatch": {str(ev.pk): {"tag": "Green drive", "verb": "Board the bus", "note": "Bus at 6:30"}}})

    def test_live_wire_newest_first_with_a_relative_time(self):
        WireItem.objects.create(kind="win", place="SUM", text="old")
        WireItem.objects.create(kind="field", place="Puri", text="new")
        items = self.c.get("/api/v1/member/live-wire/").json()["items"]
        self.assertEqual([i["text"] for i in items], ["new", "old"])
        self.assertEqual((items[0]["kind"], items[0]["when"]), ("field", "just now"))

    def test_live_wire_is_capped(self):
        WireItem.objects.bulk_create([WireItem(text=f"t{i}") for i in range(45)])
        self.assertEqual(len(self.c.get("/api/v1/member/live-wire/").json()["items"]), 30)

    def test_members_only(self):
        for url in ("/api/v1/member/event-dispatch/", "/api/v1/member/live-wire/"):
            for client in (APIClient(), client_for(make_admin())):
                self.assertIn(client.get(url).status_code, (401, 403), url)


class TrackTests(ApiTestCase):
    URL = "/api/v1/public/track/"

    def test_a_known_page_is_counted_per_day(self):
        anon = APIClient()
        self.assertEqual(anon.post(self.URL, {"route": "events"}, format="json").status_code, 204)
        self.assertEqual(anon.post(self.URL, {"route": "events"}, format="json").status_code, 204)
        anon.post(self.URL, {"route": "about"}, format="json")
        self.assertEqual({r.route: r.views for r in RouteView.objects.all()}, {"events": 2, "about": 1})

    def test_unknown_pages_and_bad_bodies_are_refused_and_store_nothing(self):
        anon = APIClient()
        for body in ({"route": "admin-secret"}, {"route": ""}, {"route": 5}, {"route": ["events"]}, {}, ["events"]):
            self.assertEqual(anon.post(self.URL, body, format="json").status_code, 400, body)
        self.assertEqual(RouteView.objects.count(), 0)

    def test_only_post(self):
        self.assertEqual(APIClient().get(self.URL).status_code, 405)

    def test_it_is_throttled_per_visitor(self):
        with mock.patch.object(TrackThrottle, "rate", "2/min"):
            codes = [APIClient().post(self.URL, {"route": "events"}, format="json").status_code for _ in range(3)]
        self.assertEqual(codes, [204, 204, 429])
        self.assertEqual(RouteView.objects.get().views, 2)  # the refused one counted nothing
