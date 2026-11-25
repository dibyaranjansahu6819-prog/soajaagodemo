"""The running per-pillar totals (totals.py) must always equal a recount of the verified ledger: that is what lets the admin
analytics read a handful of rows instead of adding up every member."""
from decimal import Decimal
from io import StringIO

from django.core.management import call_command

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_event, make_member

from . import totals
from .models import Contribution, PillarTotal
from .services import record_activity

QUEUE = "/api/v1/admin/verification/"


def stored():
    return {t.pillar: (t.items, t.hours) for t in PillarTotal.objects.all()}


def recount():
    from django.db.models import Count, Sum
    return {r["pillar"]: (r["n"], r["h"]) for r in Contribution.objects.filter(status="VERIFIED").exclude(pillar="")
            .values("pillar").annotate(n=Count("id"), h=Sum("hours"))}


class TotalsTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha = make_member("Asha")
        self.admin = client_for(make_admin())

    def test_a_verified_row_counts_at_once(self):
        record_activity(self.asha, "mission", title="Plant", pillar="Environment", hours=3, status="VERIFIED")
        self.assertEqual(stored(), {"Environment": (1, Decimal("3.0"))})

    def test_a_pending_row_counts_only_when_approved(self):
        c = record_activity(self.asha, "mission", title="Teach", pillar="Education", hours=2.5)
        self.assertEqual(stored(), {})
        self.assertEqual(self.admin.post(f"{QUEUE}{c.pk}/approve/").status_code, 200)
        self.assertEqual(stored(), {"Education": (1, Decimal("2.5"))})

    def test_approving_twice_counts_once(self):
        c = record_activity(self.asha, "mission", title="Teach", pillar="Education", hours=2)
        self.admin.post(f"{QUEUE}{c.pk}/approve/")
        self.admin.post(f"{QUEUE}{c.pk}/approve/")
        self.assertEqual(stored(), {"Education": (1, Decimal("2.0"))})

    def test_a_rejected_row_never_counts(self):
        c = record_activity(self.asha, "mission", title="Teach", pillar="Education", hours=2)
        self.admin.post(f"{QUEUE}{c.pk}/reject/")
        self.assertEqual(stored(), {})

    def test_batch_approval_counts_every_row_once(self):
        ids = [record_activity(self.asha, "mission", title=f"T{i}", pillar=p, hours=1).pk
               for i, p in enumerate(["Health", "Health", "Education"])]
        r = self.admin.post(QUEUE + "batch/", {"ids": ids, "action": "approve"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(stored(), {"Health": (2, Decimal("2.0")), "Education": (1, Decimal("1.0"))})
        self.admin.post(QUEUE + "batch/", {"ids": ids, "action": "approve"}, format="json")  # again: all skipped
        self.assertEqual(stored(), {"Health": (2, Decimal("2.0")), "Education": (1, Decimal("1.0"))})

    def test_check_ins_have_no_pillar_and_touch_nothing(self):
        desk = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)
        event = make_event("Drive")
        with self.assertNumQueries(3):  # savepoint, the ledger row, release: no totals queries on the busiest request
            record_activity(self.asha, "event", title="Drive", source="qr", event=event, verified_by=desk)
        self.assertEqual(stored(), {})

    def test_a_refused_activity_leaves_no_total(self):
        from .services import ActivityError
        with self.assertRaises(ActivityError):
            record_activity(self.asha, "mission", title="x", pillar="Not a pillar", hours=1, status="VERIFIED")
        self.assertEqual(stored(), {})

    def test_the_counters_always_match_a_recount_of_the_ledger(self):
        for i, (p, h, status) in enumerate([("Health", 2, "VERIFIED"), ("Health", 1.5, "VERIFIED"), ("Education", 3, None),
                                            ("Women Empowerment", 4, "VERIFIED"), ("", 2, "VERIFIED"), ("Education", 1, None)]):
            c = record_activity(self.asha, "mission", title=f"T{i}", pillar=p, hours=h, status=status)
            if status is None and i % 2 == 0:
                self.admin.post(f"{QUEUE}{c.pk}/approve/")
        self.assertEqual(stored(), recount())

    def test_rebuild_repairs_drifted_counters(self):
        record_activity(self.asha, "mission", title="Plant", pillar="Environment", hours=3, status="VERIFIED")
        PillarTotal.objects.update(items=99)  # simulate drift
        self.assertEqual(totals.rebuild(), 1)
        self.assertEqual(stored(), recount())
        out = StringIO()
        call_command("rebuild_pillar_totals", stdout=out)
        self.assertIn("Rebuilt 1", out.getvalue())
