"""Tests for task 2.6 (registrations): behaviour, permissions, audit, queries."""
from unittest import mock

from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.audit.models import AuditLog
from apps.content.models import Event, Mission
from apps.registrations import views
from apps.registrations.models import CampaignJoin, EventRegistration, SquadClaim

from .base import client_for, make_campaign, make_event, make_member, make_mission, no_throttle


def u(name, pk=None):
    return reverse(f"registrations:{name}", args=[pk] if pk is not None else None)


class RegistrationTests(TestCase):
    def setUp(self):
        no_throttle(self)
        self.members = [make_member(f"m{i}") for i in range(5)]
        self.c = [client_for(m) for m in self.members]

    # ------------------------------------------------------------ events
    def test_register_waitlist_and_positions(self):
        ev = make_event(total=2)
        out = [self.c[i].post(u("event-register", ev.pk)) for i in range(4)]
        self.assertEqual([r.status_code for r in out], [201] * 4)
        self.assertEqual([r.json()["status"] for r in out], ["REGISTERED", "REGISTERED", "WAITLISTED", "WAITLISTED"])
        self.assertEqual([r.json()["position"] for r in out], [None, None, 1, 2])
        self.assertEqual(out[0].json()["eventId"], ev.pk)

    def test_repeat_request_is_idempotent(self):
        ev = make_event()
        first = self.c[0].post(u("event-register", ev.pk))
        again = self.c[0].post(u("event-register", ev.pk))
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual(EventRegistration.objects.count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="event.join").count(), 1)

    def test_cancel_promotes_oldest_waitlisted_only(self):
        ev = make_event(total=1)
        for i in range(3):
            self.c[i].post(u("event-register", ev.pk))
        self.assertEqual(self.c[0].post(u("event-cancel", ev.pk)).json()["status"], "CANCELLED")
        status = {r.member.email.split('@')[0]: r.status for r in EventRegistration.objects.select_related("member")}
        self.assertEqual(status, {"m0": "CANCELLED", "m1": "REGISTERED", "m2": "WAITLISTED"})
        self.assertEqual(self.c[2].post(u("event-register", ev.pk)).json()["position"], 1)
        self.assertEqual(AuditLog.objects.filter(action="event.promote").count(), 1)
        self.assertEqual(AuditLog.objects.get(action="event.promote").actor.email, "m1@example.com")

    def test_cancel_waitlisted_promotes_nobody_and_is_idempotent(self):
        ev = make_event(total=1)
        self.c[0].post(u("event-register", ev.pk))
        self.c[1].post(u("event-register", ev.pk))
        self.assertEqual(self.c[1].post(u("event-cancel", ev.pk)).status_code, 200)
        self.assertEqual(self.c[1].post(u("event-cancel", ev.pk)).status_code, 200)
        self.assertEqual(EventRegistration.objects.get(member=self.members[0]).status, "REGISTERED")
        self.assertEqual(AuditLog.objects.filter(action="event.promote").count(), 0)

    def test_rejoin_after_cancel_goes_to_back_of_queue(self):
        ev = make_event(total=1)
        for i in range(3):
            self.c[i].post(u("event-register", ev.pk))  # m0 in, m1, m2 waiting
        self.c[1].post(u("event-cancel", ev.pk))  # m1 leaves the queue; m2 is now first
        r = self.c[1].post(u("event-register", ev.pk))  # m1 returns: full -> back of the queue
        self.assertEqual((r.status_code, r.json()["status"], r.json()["position"]), (201, "WAITLISTED", 2))
        self.assertEqual(self.c[2].post(u("event-register", ev.pk)).json()["position"], 1)
        self.assertEqual(EventRegistration.objects.count(), 3)

    def test_unlimited_event_never_waitlists(self):
        ev = make_event(total=None)
        for client in self.c:
            self.assertEqual(client.post(u("event-register", ev.pk)).json()["status"], "REGISTERED")

    def test_completed_event_and_unknown_ids(self):
        done = make_event(status=Event.Status.COMPLETED)
        r = self.c[0].post(u("event-register", done.pk))
        self.assertEqual(r.status_code, 409)
        self.assertIn("error", r.json())
        self.assertEqual(self.c[0].post(u("event-register", 99999)).status_code, 404)
        self.assertEqual(self.c[0].post(u("event-cancel", make_event().pk)).status_code, 404)  # never registered

    # ------------------------------------------------------------ missions
    def claim(self, i, mission, role="ground"):
        return self.c[i].post(u("mission-claim", mission.pk), {"role": role}, format="json")

    def test_claim_with_role_waitlist_leave_promote(self):
        m = make_mission(total=2)
        out = [self.claim(i, m, role) for i, role in enumerate(["ground", "media", "firstaid", "logistics"])]
        self.assertEqual([r.json()["status"] for r in out], ["CLAIMED", "CLAIMED", "WAITLISTED", "WAITLISTED"])
        self.assertEqual([r.json()["position"] for r in out], [None, None, 1, 2])
        self.assertEqual(out[1].json()["role"], "media")
        left = self.c[0].post(u("mission-leave", m.pk))
        self.assertEqual((left.status_code, left.json()["status"]), (200, "LEFT"))
        status = {r.member.email.split('@')[0]: r.status for r in SquadClaim.objects.select_related("member")}
        self.assertEqual(status, {"m0": "LEFT", "m1": "CLAIMED", "m2": "CLAIMED", "m3": "WAITLISTED"})

    def test_claim_validation(self):
        m = make_mission()
        for body in ({}, {"role": "wizard"}, {"role": ""}):
            r = self.c[0].post(u("mission-claim", m.pk), body, format="json")
            self.assertEqual(r.status_code, 400, body)
            self.assertIn("error", r.json())
        self.assertEqual(SquadClaim.objects.count(), 0)

    def test_repeat_claim_is_idempotent_and_keeps_role(self):
        m = make_mission()
        first = self.claim(0, m, "media")
        again = self.claim(0, m, "ground")
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual((again.json()["id"], again.json()["role"]), (first.json()["id"], "media"))
        self.assertEqual(SquadClaim.objects.count(), 1)

    def test_mission_with_zero_spots_waitlists_and_completed_is_409(self):
        self.assertEqual(self.claim(0, make_mission(total=0)).json()["status"], "WAITLISTED")
        self.assertEqual(self.claim(0, make_mission(status=Mission.Status.COMPLETED)).status_code, 409)
        self.assertEqual(self.c[0].post(u("mission-claim", 99999), {"role": "ground"}, format="json").status_code, 404)

    def test_two_leaves_promote_two(self):
        m = make_mission(total=2)
        for i in range(5):
            self.claim(i, m)  # m0,m1 in; m2,m3,m4 waiting
        self.c[0].post(u("mission-leave", m.pk))
        self.c[1].post(u("mission-leave", m.pk))
        claimed = SquadClaim.objects.filter(status="CLAIMED")
        self.assertEqual(sorted(c.member.email.split('@')[0] for c in claimed.select_related("member")), ["m2", "m3"])
        self.assertEqual(SquadClaim.objects.filter(status="WAITLISTED").count(), 1)

    # ------------------------------------------------------------ campaigns
    def test_join_campaign(self):
        camp = make_campaign()
        a, b = self.c[0].post(u("campaign-join", camp.pk)), self.c[0].post(u("campaign-join", camp.pk))
        self.assertEqual((a.status_code, b.status_code), (201, 200))
        self.assertEqual(CampaignJoin.objects.count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="campaign.join").count(), 1)
        self.assertEqual(self.c[0].post(u("campaign-join", make_campaign(days=-1).pk)).status_code, 409)
        self.assertEqual(self.c[0].post(u("campaign-join", 99999)).status_code, 404)

    # ------------------------------------------------------------ permissions
    def all_calls(self):
        ev, m, camp = make_event(), make_mission(), make_campaign()
        return [
            ("post", u("event-register", ev.pk), None), ("post", u("event-cancel", ev.pk), None),
            ("post", u("mission-claim", m.pk), {"role": "ground"}), ("post", u("mission-leave", m.pk), None),
            ("post", u("campaign-join", camp.pk), None), ("get", u("commitments"), None),
        ]

    def test_anonymous_gets_401_and_other_roles_403(self):
        calls = self.all_calls()
        others = [client_for(make_member(r, r)) for r in (roles.MAIN_ADMIN, roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN)]
        for method, url, data in calls:
            self.assertEqual(getattr(APIClient(), method)(url, data, format="json").status_code, 401, url)
            for client in others:
                self.assertEqual(getattr(client, method)(url, data, format="json").status_code, 403, url)
        self.assertEqual(EventRegistration.objects.count() + SquadClaim.objects.count() + CampaignJoin.objects.count(), 0)

    def test_member_cannot_touch_or_see_anothers_records(self):
        ev, m = make_event(), make_mission()
        self.c[0].post(u("event-register", ev.pk))
        self.claim(0, m)
        self.assertEqual(self.c[1].post(u("event-cancel", ev.pk)).status_code, 404)
        self.assertEqual(self.c[1].post(u("mission-leave", m.pk)).status_code, 404)
        self.assertEqual(self.c[1].get(u("commitments")).json()["count"], 0)
        self.assertEqual(EventRegistration.objects.get().status, "REGISTERED")
        self.assertEqual(SquadClaim.objects.get().status, "CLAIMED")

    def test_throttle_returns_429(self):
        ev = make_event(total=None)
        with mock.patch.object(views.IPThrottle, "rate", "2/min"):
            codes = [self.c[i].post(u("event-register", ev.pk)).status_code for i in range(3)]
        self.assertEqual(codes, [201, 201, 429])

    # ------------------------------------------------------------ commitments
    def test_commitments_list_upcoming_only(self):
        ev, ev_old, ev_done = make_event(title="Soon", days=5), make_event(title="Past", days=-3), make_event(title="Done")
        for e in (ev, ev_old, ev_done):
            self.c[0].post(u("event-register", e.pk))
        Event.objects.filter(pk=ev_done.pk).update(status=Event.Status.COMPLETED)
        cancelled = make_event(title="Cancelled")
        self.c[0].post(u("event-register", cancelled.pk))
        self.c[0].post(u("event-cancel", cancelled.pk))
        mission = make_mission(title="Squad")
        self.claim(0, mission, "firstaid")
        self.c[0].post(u("campaign-join", make_campaign(title="Camp").pk))
        old_camp = make_campaign(title="OldCamp")
        self.c[0].post(u("campaign-join", old_camp.pk))
        old_camp.__class__.objects.filter(pk=old_camp.pk).update(ends=old_camp.ends.replace(year=2000))

        data = self.c[0].get(u("commitments")).json()
        self.assertEqual({(i["type"], i["title"]) for i in data["results"]},
                         {("event", "Soon"), ("mission", "Squad"), ("campaign", "Camp")})
        self.assertEqual(data["count"], 3)
        squad = next(i for i in data["results"] if i["type"] == "mission")
        self.assertEqual((squad["status"], squad["role"]), ("CLAIMED", "firstaid"))

    def test_commitments_shows_waitlist_position_and_paginates(self):
        ev = make_event(total=1)
        self.c[0].post(u("event-register", ev.pk))
        self.c[1].post(u("event-register", ev.pk))
        item = self.c[1].get(u("commitments")).json()["results"][0]
        self.assertEqual((item["status"], item["position"]), ("WAITLISTED", 1))
        for i in range(3):
            self.c[1].post(u("campaign-join", make_campaign(title=f"C{i}").pk))
        page = self.c[1].get(u("commitments"), {"pageSize": 2, "page": 2}).json()
        self.assertEqual((page["count"], len(page["results"])), (4, 2))
        self.assertEqual(self.c[1].get(u("commitments"), {"pageSize": "x"}).status_code, 400)
        self.assertEqual(self.c[1].get(u("commitments"), {"pageSize": 100000}).status_code, 200)

    def test_commitments_query_count_is_constant(self):
        for i in range(3):
            self.c[0].post(u("event-register", make_event(total=None, title=f"E{i}").pk))
            self.claim(0, make_mission(title=f"M{i}"))
        with self.assertNumQueries(3):  # events, missions, campaigns (no token or profile lookup in a force_authenticate test)
            self.assertEqual(self.c[0].get(u("commitments")).json()["count"], 6)
        for i in range(3):
            self.c[0].post(u("event-register", make_event(total=None, title=f"X{i}").pk))
        with self.assertNumQueries(3):
            self.c[0].get(u("commitments"))
