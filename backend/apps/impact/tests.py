from datetime import date

from django.db import transaction
from django.test import TestCase

from apps.accounts.testing import make_admin, make_member, make_event

from .models import Contribution
from .services import ActivityError, DuplicateCheckin, events_attended, record_activity


class RecordActivityTests(TestCase):
    def setUp(self):
        self.m = make_member("Asha")
        self.admin = make_admin()
        self.event = make_event(title="Plantation drive", status="LIVE")

    def test_self_reported_activity_is_pending(self):
        c = record_activity(self.m, "mission", title="Teaching class", hours=3, pillar="Education")
        self.assertEqual((c.status, c.source, float(c.hours)), ("PENDING", "self", 3.0))
        self.assertIsNone(c.verified_by)
        self.assertIsNone(c.verified_at)

    def test_qr_checkin_is_verified_at_once(self):
        c = record_activity(self.m, "event", source="qr", event=self.event, verified_by=self.admin)
        self.assertEqual(c.status, "VERIFIED")
        self.assertEqual(c.verified_by, self.admin)
        self.assertIsNotNone(c.verified_at)
        self.assertEqual(events_attended(self.m), 1)

    def test_qr_checkin_needs_event_and_scanner(self):
        with self.assertRaises(ActivityError):
            record_activity(self.m, "event", source="qr", verified_by=self.admin)
        with self.assertRaises(ActivityError):
            record_activity(self.m, "event", source="qr", event=self.event)

    def test_second_checkin_for_same_event_is_blocked_by_database(self):
        record_activity(self.m, "event", source="qr", event=self.event, verified_by=self.admin)
        with self.assertRaises(DuplicateCheckin), transaction.atomic():
            record_activity(self.m, "event", source="qr", event=self.event, verified_by=self.admin)
        self.assertEqual(Contribution.objects.count(), 1)

    def test_same_event_for_two_members_is_fine(self):
        other = make_member("Bikram")
        record_activity(self.m, "event", source="qr", event=self.event, verified_by=self.admin)
        record_activity(other, "event", source="qr", event=self.event, verified_by=self.admin)
        self.assertEqual(Contribution.objects.count(), 2)

    def test_invalid_input_is_rejected(self):
        bad = [
            dict(kind="nope"), dict(kind="mission", hours=25), dict(kind="mission", hours=-1),
            dict(kind="mission", hours="abc"), dict(kind="mission", pillar="Fun"),
            dict(kind="mission", source="hacker"), dict(kind="mission", status="DONE"),
            dict(kind="donation", hours=2),  # a donation has no hours
        ]
        for kw in bad:
            with self.assertRaises(ActivityError, msg=kw):
                record_activity(self.m, **kw)
        self.assertEqual(Contribution.objects.count(), 0)

    def test_only_verified_qr_checkins_count_as_events_attended(self):
        record_activity(self.m, "event", source="qr", event=self.event, verified_by=self.admin, status="REJECTED")
        record_activity(self.m, "mission", hours=2)  # self-reported, pending
        self.assertEqual(events_attended(self.m), 0)

    def test_two_events_count_as_two(self):
        e2 = make_event(title="Blood camp", status="LIVE")
        record_activity(self.m, "event", source="qr", event=self.event, verified_by=self.admin)
        record_activity(self.m, "event", source="qr", event=e2, verified_by=self.admin)
        self.assertEqual(events_attended(self.m), 2)

    def test_ledger_rows_belong_to_one_member(self):
        other = make_member("Bikram")
        record_activity(self.m, "donation", title="Books")
        self.assertEqual(other.contributions.count(), 0)
        self.assertEqual(self.m.contributions.get().occurred_on, date.today())
