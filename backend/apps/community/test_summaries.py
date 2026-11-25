from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import client_for, make_admin, make_member, make_trusted
from apps.impact.services import record_activity

from . import access as A
from . import trust as T
from .models import Mute
from .summaries import MAX_IDS, member_summaries
from .test_access import AccessBase

URL = "/api/v1/admin/members/summary/"


class SummaryBase(AccessBase):
    def setUp(self):
        super().setUp()
        self.admin = client_for(self.admin_user)

    def hours(self, member, hours, kind="mission", status="VERIFIED"):
        record_activity(member, kind, hours=hours, status=status, verified_by=self.desk if status == "VERIFIED" else None)

    def summary(self, *members):
        return self.admin.get(URL + "?ids=" + ",".join(m.jaago_id for m in members))


class ParityTests(SummaryBase):
    """The Members table must say what the member would be told on their own Voices page."""

    def scenarios(self):
        out = {}
        out["admin"] = self.make_admin_poster()
        out["not-soa"] = self.student("Local", member_type="local")
        out["muted"] = self.trusted("Muted")
        Mute.objects.create(member=out["muted"])
        out["needs-disclaimer"] = self.student("NoDisclaimer")
        out["needs-profile"] = make_member("NoProfile", college="SOA ITER")
        self.agree(out["needs-profile"])
        out["pending-no-vouch"] = self.student("NoVouch")
        self.agree(out["pending-no-vouch"])
        voucher = self.trusted("Voucher")
        out["pending-vouched"] = self.student("Vouched")
        self.agree(out["pending-vouched"])
        make_trusted(out["pending-vouched"], voucher.user, "Same branch; ran the class together")
        out["revoked"] = self.trusted("Revoked")
        T.revoke(self.admin_user, out["revoked"])
        out["trusted-founding"] = voucher
        out["trusted-vouched"] = self.student("Active")
        self.agree(out["trusted-vouched"])
        make_trusted(out["trusted-vouched"], voucher.user, "Same branch; ran the class together")
        self.verify(out["trusted-vouched"], 2)
        return out

    def test_the_bulk_level_equals_the_single_members_level_for_every_kind_of_member(self):
        people = self.scenarios()
        bulk = member_summaries(list(people.values()))
        for name, m in people.items():
            single = A.evaluate(m.user, m)["level"]
            self.assertEqual(bulk[m.pk]["voicesLevel"], single, name)
        self.assertEqual({v["voicesLevel"] for v in bulk.values()},
                         {"trusted", "muted", "not-soa", "needs-disclaimer", "needs-profile", "pending", "revoked"})  # every level was covered

    def test_voices_is_trusted_or_read_only(self):
        people = self.scenarios()
        bulk = member_summaries(list(people.values()))
        for name, m in people.items():
            expected = "trusted" if name in ("admin", "trusted-founding", "trusted-vouched") else "read only"
            self.assertEqual(bulk[m.pk]["voices"], expected, name)


class SummaryContentTests(SummaryBase):
    def test_one_members_row(self):
        m = self.trusted("Asha Rout", semester=3)
        self.hours(m, 3)
        self.hours(m, 4, kind="event")
        self.hours(m, 5, kind="skill")          # hours count, but a skill is not an event attended
        self.hours(m, 9, status="PENDING")      # not verified: not counted
        record_activity(m, "donation", status="VERIFIED", verified_by=self.desk)
        row = member_summaries([m])[m.pk]
        self.assertEqual(row, {"jaagoId": m.jaago_id, "name": "Asha Rout", "badge": {"name": "Sapling", "semester": 3},
                               "eventsAttended": 2, "verifiedHours": 12.0, "voices": "trusted", "voicesLevel": "trusted", "trust": "trusted"})

    def test_a_member_with_nothing_yet(self):
        m = self.student("Newbie", semester=1)
        row = member_summaries([m])[m.pk]
        self.assertEqual((row["badge"]["name"], row["eventsAttended"], row["verifiedHours"], row["trust"]), ("Seedling", 0, 0.0, "none"))

    def test_many_members_at_once(self):
        a, b = self.trusted("A"), self.student("B")
        self.hours(a, 2)
        self.hours(b, 7)
        rows = member_summaries([a, b])
        self.assertEqual((rows[a.pk]["verifiedHours"], rows[b.pk]["verifiedHours"]), (2.0, 7.0))

    def test_the_number_of_queries_does_not_grow_with_the_number_of_members(self):
        few = [self.trusted(f"F{i}") for i in range(2)]
        many = few + [self.student(f"M{i}") for i in range(20)]
        for m in many:
            self.hours(m, 1)
        with CaptureQueriesContext(connection) as small:
            member_summaries(few)
        with CaptureQueriesContext(connection) as large:
            member_summaries(many)
        self.assertEqual(len(small), len(large))
        self.assertLessEqual(len(large), 7)

    def test_nothing_in_the_input_means_nothing_out(self):
        self.assertEqual(member_summaries([]), {})


class EndpointTests(SummaryBase):
    def test_the_main_admin_gets_a_row_per_jaago_id(self):
        a, b = self.trusted("A"), self.student("B")
        self.hours(a, 5)
        d = self.summary(a, b).json()["members"]
        self.assertEqual(set(d), {a.jaago_id, b.jaago_id})
        self.assertEqual((d[a.jaago_id]["verifiedHours"], d[a.jaago_id]["voices"], d[b.jaago_id]["voices"]), (5.0, "trusted", "read only"))

    def test_unknown_ids_are_simply_left_out(self):
        a = self.trusted("A")
        r = self.admin.get(URL + f"?ids={a.jaago_id},JG-2026-9999")
        self.assertEqual(list(r.json()["members"]), [a.jaago_id])

    def test_ids_are_checked(self):
        a = self.trusted("A")
        self.assertEqual(self.admin.get(URL).status_code, 400)
        self.assertEqual(self.admin.get(URL + "?ids=").status_code, 400)
        self.assertEqual(self.admin.get(URL + "?ids=hello").status_code, 400)
        self.assertEqual(self.admin.get(URL + f"?ids={a.jaago_id},nope").status_code, 400)
        many = ",".join(f"JG-2026-{i:04d}" for i in range(MAX_IDS + 1))
        self.assertEqual(self.admin.get(URL + "?ids=" + many).status_code, 400)
        ok = ",".join(f"JG-2026-{i:04d}" for i in range(MAX_IDS))
        self.assertEqual(self.admin.get(URL + "?ids=" + ok).status_code, 200)
        self.assertEqual(self.admin.get(URL + f"?ids={a.jaago_id.lower()}").status_code, 200)  # case does not matter

    def test_nothing_private_is_returned(self):
        a = self.trusted("A")
        text = str(self.summary(a).json())
        for secret in (a.reg_no, a.mobile, "reg_no", "mobile", "email", "college"):
            self.assertNotIn(secret, text)

    def test_only_the_main_admin(self):
        a = self.trusted("A")
        for c in (client_for(a.user), client_for(self.desk), client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)), APIClient()):
            self.assertIn(c.get(URL + f"?ids={a.jaago_id}").status_code, (401, 403))
