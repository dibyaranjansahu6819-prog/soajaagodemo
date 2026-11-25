"""
Concurrency tests for the capacity lock (task 2.6).

These only mean something on PostgreSQL: SQLite ignores select_for_update, so on SQLite
they are SKIPPED. Run them with DATABASE_URL pointing at a PostgreSQL server.
"""
import threading
from concurrent.futures import ThreadPoolExecutor

from django.db import connection, connections
from django.test import TransactionTestCase, skipUnlessDBFeature
from django.urls import reverse

from apps.registrations.models import EventRegistration, SquadClaim

from .base import client_for, make_event, make_member, make_mission, no_throttle

REQUESTS, SPOTS, WORKERS = 100, 10, 50  # 50 live DB connections at once stays under PostgreSQL's default limit


def only_postgres(test):
    import unittest
    return unittest.skipUnless(connection.vendor == "postgresql", "needs PostgreSQL row locks")(test)


def hammer(calls):
    """Run every (client, method, url, body) at once-ish: all workers wait on a barrier first."""
    barrier = threading.Barrier(min(WORKERS, len(calls)))

    def run(call):
        client, url, body = call
        try:
            try:
                barrier.wait(timeout=30)
            except threading.BrokenBarrierError:
                pass
            return client.post(url, body, format="json").status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        return list(pool.map(run, calls))


class ConcurrencyTests(TransactionTestCase):
    def setUp(self):
        no_throttle(self)
        self.clients = [client_for(make_member(f"m{i}")) for i in range(REQUESTS)]

    @only_postgres
    def test_100_claims_on_10_spots_give_exactly_10(self):
        mission = make_mission(total=SPOTS)
        url = reverse("registrations:mission-claim", args=[mission.pk])
        codes = hammer([(c, url, {"role": "ground"}) for c in self.clients])
        claimed = SquadClaim.objects.filter(status="CLAIMED").count()
        waiting = SquadClaim.objects.filter(status="WAITLISTED").count()
        print(f"\nMISSION spots={SPOTS} requests={REQUESTS} CLAIMED={claimed} WAITLISTED={waiting}")
        self.assertEqual(set(codes), {201})
        self.assertEqual((claimed, waiting), (SPOTS, REQUESTS - SPOTS))

    @only_postgres
    def test_100_registrations_on_10_spots_give_exactly_10(self):
        event = make_event(total=SPOTS)
        url = reverse("registrations:event-register", args=[event.pk])
        hammer([(c, url, None) for c in self.clients])
        registered = EventRegistration.objects.filter(status="REGISTERED").count()
        waiting = EventRegistration.objects.filter(status="WAITLISTED").count()
        print(f"\nEVENT spots={SPOTS} requests={REQUESTS} REGISTERED={registered} WAITLISTED={waiting}")
        self.assertEqual((registered, waiting), (SPOTS, REQUESTS - SPOTS))

    @only_postgres
    def test_two_simultaneous_leaves_promote_exactly_two(self):
        mission = make_mission(total=2)
        claim = reverse("registrations:mission-claim", args=[mission.pk])
        for c in self.clients[:6]:
            c.post(claim, {"role": "ground"}, format="json")  # 2 claimed, 4 waiting
        leave = reverse("registrations:mission-leave", args=[mission.pk])
        hammer([(c, leave, None) for c in self.clients[:2]])
        self.assertEqual(SquadClaim.objects.filter(status="CLAIMED").count(), 2)
        self.assertEqual(SquadClaim.objects.filter(status="LEFT").count(), 2)
        self.assertEqual(SquadClaim.objects.filter(status="WAITLISTED").count(), 2)

    @only_postgres
    def test_same_member_twice_at_once_makes_one_record(self):
        event = make_event(total=SPOTS)
        url = reverse("registrations:event-register", args=[event.pk])
        hammer([(self.clients[0], url, None)] * 10)
        self.assertEqual(EventRegistration.objects.count(), 1)
