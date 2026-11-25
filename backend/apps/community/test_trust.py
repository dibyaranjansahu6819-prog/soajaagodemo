"""Voices trust (task 3.13) on top of Person 1's trust records.

Person 1's own tests cover vouching, the founding seed and the disclaimer endpoints. These cover what Voices adds:
pending until 2 verified activities, revocation, voucher flags, the chain with statuses, the admin list, and that the two
fit together through Person 1's real endpoints."""
from itertools import count
from unittest import mock

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, Team, TrustRecord
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_event, make_member, make_trusted
from apps.impact.services import record_activity

from . import trust as T
from .models import TrustRevocation, VoucherFlag
from .rules import is_soa_college

_reg = count(2241016000)
MINE, VOUCH = "/api/v1/community/trust/", "/api/v1/member/vouch/"
ADMIN, LIST, FLAGS = "/api/v1/admin/trust/", "/api/v1/admin/voices/trust/", "/api/v1/admin/trust/flags/"
NOTE = "Same branch; ran the class together"


class RulesTests(SimpleTestCase):
    def test_soa_colleges_match_the_frontend_list(self):
        for yes in ("SOA ITER", "ITER", "iter", "SOA IMS", "IBCS", "SNS", "IDS", "SPS", "SUM Hospital", "Siksha 'O' Anusandhan",
                    "siksha o anusandhan university", "SOA JAAGO core", "SOA ITER · CSE"):
            self.assertTrue(is_soa_college(yes), yes)
        for no in ("", None, "Utkal University", "MITER", "Iterate Labs", "Summit College", "BSOAP", "Other College"):
            self.assertFalse(is_soa_college(no), no)


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.admin_user = make_admin()
        self.admin = client_for(self.admin_user)
        self.desk = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)

    def student(self, name="Asha", **kw):
        kw.setdefault("college", "SOA ITER")
        return make_member(name, **kw)

    def verify(self, member, n=2):
        """n QR-verified activities, at n different events."""
        for i in range(n):
            ev = make_event(title=f"Drive {member.pk}-{i}-{next(_reg)}", status="LIVE")
            record_activity(member, "event", source="qr", event=ev, verified_by=self.desk)

    def trusted(self, member, role="Treasurer, SOA JAAGO"):
        """A fully trusted member: the main admin let them in (a founding member)."""
        make_trusted(member, self.admin_user, role)
        return member

    def vouch(self, voucher, target, note=NOTE):
        """voucher vouches for target. Person 1's record validates that the voucher is trusted."""
        return make_trusted(target, voucher.user, note)


# ----------------------------------------------------------------------------- status

class StatusTests(Base):
    def test_a_member_with_no_record_has_no_trust(self):
        self.assertEqual(T.member_status(self.student()), "none")

    def test_the_main_admins_choice_is_trusted_at_once(self):
        m = self.trusted(self.student())
        self.assertEqual((T.member_status(m), T.is_trusted(m)), ("trusted", True))

    def test_a_vouched_member_is_pending_until_two_verified_activities(self):
        voucher, m = self.trusted(self.student("V")), self.student("M")
        self.vouch(voucher, m)
        self.assertEqual(T.member_status(m), "pending")
        self.verify(m, 1)
        self.assertEqual(T.member_status(m), "pending")
        self.verify(m, 1)
        self.assertEqual(T.member_status(m), "trusted")  # worked out live, nothing to update

    def test_only_organiser_check_ins_count_not_self_reported_work(self):
        voucher, m = self.trusted(self.student("V")), self.student("M")
        self.vouch(voucher, m)
        record_activity(m, "mission", hours=3)
        record_activity(m, "event", hours=1, status="PENDING")
        self.verify(m, 1)
        self.assertEqual(T.member_status(m), "pending")

    def test_a_manual_check_in_counts_like_a_scan(self):
        voucher, m = self.trusted(self.student("V")), self.student("M")
        self.vouch(voucher, m)
        for i in range(2):
            ev = make_event(title=f"E{i}", status="LIVE")
            record_activity(m, "event", source="manual", event=ev, verified_by=self.desk, note="Phone battery died")
        self.assertEqual(T.member_status(m), "trusted")

    def test_revoked_stays_revoked_whatever_they_do(self):
        m = self.trusted(self.student())
        self.verify(m, 5)
        T.revoke(self.admin_user, m)
        self.assertEqual(T.member_status(m), "revoked")

    def test_a_disabled_member_is_not_trusted(self):
        m = self.trusted(self.student())
        m.user.is_active = False
        m.user.save()
        self.assertEqual(T.member_status(m), "none")  # Person 1's is_trusted refuses a disabled account

    def test_the_bulk_statuses_agree_with_the_single_one(self):
        voucher = self.trusted(self.student("V"))
        pending, done, gone = self.student("P"), self.student("D"), self.trusted(self.student("G"))
        self.vouch(voucher, pending)
        self.vouch(voucher, done)
        self.verify(done, 2)
        T.revoke(self.admin_user, gone)
        got = T.statuses_for([voucher.pk, pending.pk, done.pk, gone.pk])
        for m in (voucher, pending, done, gone):
            self.assertEqual(got[m.pk], T.member_status(m), m.name)


# ----------------------------------------------------------------------------- Person 1's endpoints and mine together

class WithPerson1Tests(Base):
    def vouch_http(self, voucher, target, **over):
        body = {"jaagoId": target.jaago_id, "regNo": target.reg_no, "note": NOTE, **over}
        return client_for(voucher.user).post(VOUCH, body, format="json")

    def test_a_vouch_through_person_1s_endpoint_makes_the_member_pending_here(self):
        voucher, m = self.trusted(self.student("V")), self.student("M")
        r = self.vouch_http(voucher, m)
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(T.member_status(m), "pending")
        self.verify(m, 2)
        self.assertEqual(T.member_status(m), "trusted")

    def test_a_revoked_member_cannot_vouch_any_more(self):
        voucher, m = self.trusted(self.student("V")), self.student("M")
        T.revoke(self.admin_user, voucher)
        r = self.vouch_http(voucher, m)
        self.assertEqual(r.status_code, 403)
        self.assertFalse(TrustRecord.objects.filter(member=m).exists())  # a refused vouch leaves nothing behind

    def test_the_founding_seed_makes_a_member_trusted_at_once(self):
        m = self.student()
        r = self.admin.post(ADMIN + "founding/", {"jaagoIds": [m.jaago_id], "note": "Treasurer"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(T.member_status(m), "trusted")

    def test_the_disclaimer_is_person_1s_record(self):
        m = self.student()
        self.assertFalse(T.disclaimer_status(m)["accepted"])
        r = client_for(m.user).post("/api/v1/member/disclaimer/", {"version": 1, "guidelines": True, "privacyPolicy": True, "recordsKept": True}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(T.disclaimer_status(m)["accepted"])


# ----------------------------------------------------------------------------- the member's own view

class MyTrustTests(Base):
    def test_no_record(self):
        r = client_for(self.student().user).get(MINE).json()
        self.assertEqual((r["status"], r["vouchedBy"], r["canVouch"], r["offline"], r["needed"], r["vouchesGiven"]), ("none", None, False, 0, 2, []))

    def test_founding_member(self):
        m = self.trusted(self.student())
        r = client_for(m.user).get(MINE).json()
        self.assertEqual((r["status"], r["vouchedBy"], r["canVouch"]), ("trusted", {"name": "Main admin", "mainAdmin": True}, True))

    def test_pending_then_trusted_with_the_voucher_named(self):
        voucher, m = self.trusted(self.student("Ananya")), self.student("Rohan")
        self.vouch(voucher, m)
        c = client_for(m.user)
        r = c.get(MINE).json()
        # Person 1's rule: a trust record is enough to vouch, so a pending member can
        self.assertEqual((r["status"], r["vouchedBy"], r["canVouch"], r["offline"]), ("pending", {"name": "Ananya", "mainAdmin": False}, True, 0))
        self.verify(m, 2)
        r = c.get(MINE).json()
        self.assertEqual((r["status"], r["canVouch"], r["offline"]), ("trusted", True, 2))

    def test_the_vouches_i_gave(self):
        voucher = self.trusted(self.student("V"))
        a, b = self.student("A"), self.student("B")
        self.vouch(voucher, a, "Ran the Khandagiri class together")
        self.vouch(voucher, b)
        given = client_for(voucher.user).get(MINE).json()["vouchesGiven"]
        self.assertEqual([g["jaagoId"] for g in given], [b.jaago_id, a.jaago_id])  # newest first
        self.assertEqual(given[1]["note"], "Ran the Khandagiri class together")
        self.assertEqual(set(given[0]), {"jaagoId", "note", "at"})

    def test_revoked(self):
        m = self.trusted(self.student())
        T.revoke(self.admin_user, m)
        r = client_for(m.user).get(MINE).json()
        self.assertEqual((r["status"], r["canVouch"]), ("revoked", False))

    def test_only_members_see_it(self):
        for c in (self.admin, client_for(self.desk)):
            self.assertEqual(c.get(MINE).status_code, 403)
        self.assertIn(APIClient().get(MINE).status_code, (401, 403))

    def test_a_member_who_has_not_finished_onboarding_is_refused(self):
        self.assertEqual(client_for(make_admin(Role.MEMBER)).get(MINE).status_code, 403)


# ----------------------------------------------------------------------------- the admin list

class ListTests(Base):
    def setUp(self):
        super().setUp()
        self.core = self.trusted(self.student("Core member"))
        self.ananya = self.student("Ananya Patnaik", college="SOA ITER · CSE")
        self.rohan = self.student("Rohan Mishra", college="SOA IMS")
        self.waiting = self.student("Waiting Member", college="SOA IBCS")
        for m in (self.ananya, self.rohan, self.waiting):
            self.vouch(self.core, m)
        self.verify(self.ananya, 3)
        self.verify(self.rohan, 2)
        self.verify(self.waiting, 1)
        self.gone = self.trusted(self.student("Gone"))
        T.revoke(self.admin_user, self.gone)

    def rows(self, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return self.admin.get(f"{LIST}?{qs}").json()

    def test_the_three_cards_and_the_row_shape(self):
        d = self.rows()
        self.assertEqual(d["counts"], {"trusted": 3, "pending": 1, "revoked": 1, "founding": 2})
        row = next(r for r in d["results"] if r["jaagoId"] == self.ananya.jaago_id)
        self.assertEqual(row, {"jaagoId": self.ananya.jaago_id, "name": "Ananya Patnaik", "college": "SOA ITER · CSE",
                               "vouchedBy": self.core.jaago_id, "vouchedByName": "Core member", "offline": 3, "needed": 2,
                               "at": timezone.localdate().isoformat(), "status": "trusted", "note": NOTE})

    def test_each_status(self):
        names = lambda status: {r["name"] for r in self.rows(status=status)["results"]}  # noqa: E731
        self.assertEqual(names("trusted"), {"Core member", "Ananya Patnaik", "Rohan Mishra"})
        self.assertEqual(names("pending"), {"Waiting Member"})
        self.assertEqual(names("revoked"), {"Gone"})
        self.assertEqual(self.admin.get(LIST + "?status=maybe").status_code, 400)

    def test_the_counts_ignore_filters_and_pages(self):
        d = self.rows(status="pending", limit=1)
        self.assertEqual((len(d["results"]), d["count"], d["counts"]["trusted"]), (1, 1, 3))

    def test_search_by_id_name_or_college(self):
        names = lambda q: {r["name"] for r in self.rows(q=q)["results"]}  # noqa: E731
        self.assertEqual(names("ananya"), {"Ananya Patnaik"})
        self.assertEqual(names(self.rohan.jaago_id), {"Rohan Mishra"})
        self.assertEqual(names("IBCS"), {"Waiting Member"})
        self.assertEqual(names("nobody"), set())

    def test_pagination(self):
        d = self.rows(limit=2)
        self.assertEqual((len(d["results"]), d["count"]), (2, 5))
        self.assertEqual(len(self.rows(limit=2, offset=4)["results"]), 1)

    def test_nothing_private_is_exposed(self):
        text = str(self.rows())
        for secret in (self.ananya.reg_no, self.ananya.mobile, "mobile", "reg_no", "email", "secret"):
            self.assertNotIn(secret, text)

    def test_the_list_uses_few_queries(self):
        with self.assertNumQueries(3):  # count, the page (with activity counts and revocations), the cards
            self.admin.get(LIST)

    def test_only_the_main_admin_may_read(self):
        for c in (client_for(self.ananya.user), client_for(self.desk), APIClient()):
            self.assertIn(c.get(LIST).status_code, (401, 403))


# ----------------------------------------------------------------------------- revoke

class RevokeTests(Base):
    def setUp(self):
        super().setUp()
        self.voucher = self.trusted(self.student("Voucher"))
        self.m = self.student("Member")
        self.vouch(self.voucher, self.m)
        self.verify(self.m, 2)

    def revoke(self, member=None, client=None, **body):
        return (client or self.admin).post(f"{ADMIN}{(member or self.m).jaago_id}/revoke/", body, format="json")

    def test_revoking_takes_posting_away_and_flags_the_voucher(self):
        with mock.patch("apps.community.trust.notify") as notify:
            r = self.revoke(reason="Posted abuse in a thread")
        self.assertEqual((r.status_code, r.json()), (200, {"jaagoId": self.m.jaago_id, "status": "revoked"}))
        rev = TrustRevocation.objects.get(member=self.m)
        self.assertEqual((rev.revoked_by, rev.reason), (self.admin_user, "Posted abuse in a thread"))
        self.assertEqual(T.member_status(self.m), "revoked")
        self.assertTrue(TrustRecord.objects.filter(member=self.m).exists())  # Person 1's record is never touched
        f = VoucherFlag.objects.get()
        self.assertEqual((f.voucher, f.member, f.reason, f.detail, f.contacted_at), (self.voucher, self.m, "revoked", "Posted abuse in a thread", None))
        self.assertEqual(notify.call_args.args[0], self.m)
        from apps.audit.models import AuditLog
        row = AuditLog.objects.get(action="trust.revoke")  # written in the same transaction, by Person 1's helper
        self.assertEqual((row.actor, row.target), (self.admin_user, f"accounts.memberprofile:{self.m.pk}"))

    def test_a_failed_audit_rolls_the_revoke_back(self):
        with mock.patch("apps.community.trust.audit", side_effect=RuntimeError("audit down")):
            with self.assertRaises(RuntimeError):
                T.revoke(self.admin_user, self.m, "x")
        self.assertFalse(TrustRevocation.objects.exists())  # Person 1's rule: no audit row, no change
        self.assertFalse(VoucherFlag.objects.exists())
        self.assertEqual(T.member_status(self.m), "trusted")

    def test_revoking_does_not_cascade(self):
        downstream = self.student("Downstream")
        self.vouch(self.m, downstream)
        self.verify(downstream, 2)
        self.revoke()
        self.assertEqual(T.member_status(downstream), "trusted")  # their own standing is untouched

    def test_a_founding_member_has_no_voucher_to_flag(self):
        self.revoke(self.voucher)
        self.assertFalse(VoucherFlag.objects.exists())

    def test_twice_and_unknown(self):
        self.assertEqual(self.revoke().status_code, 200)
        r = self.revoke()
        self.assertEqual((r.status_code, r.json()["error"]), (409, "Trust was already revoked."))
        self.assertEqual(VoucherFlag.objects.count(), 1)  # not flagged twice
        self.assertEqual(self.revoke(self.student("Nobody")).status_code, 404)  # has no trust record
        self.assertEqual(self.admin.post(ADMIN + "JG-2026-9999/revoke/", {}, format="json").status_code, 404)
        self.assertEqual(self.admin.post(ADMIN + "hello/revoke/", {}, format="json").status_code, 400)

    def test_only_the_main_admin_may_revoke(self):
        for c in (client_for(self.voucher.user), client_for(self.m.user), client_for(self.desk), APIClient()):
            self.assertIn(self.revoke(client=c).status_code, (401, 403))
        self.assertEqual(T.member_status(self.m), "trusted")
        self.assertFalse(TrustRevocation.objects.exists())


class ChainTests(Base):
    def test_the_chain_leads_back_to_the_main_admin(self):
        a = self.trusted(self.student("A"))
        b, c = self.student("B"), self.student("C")
        self.vouch(a, b)
        self.verify(b, 2)
        self.vouch(b, c)
        r = self.admin.get(f"{ADMIN}{c.jaago_id}/chain/")
        self.assertEqual(r.status_code, 200)
        links = r.json()["chain"]
        self.assertEqual([(l["name"], l["status"], l["vouchedBy"]) for l in links],
                         [("C", "pending", b.jaago_id), ("B", "trusted", a.jaago_id), ("A", "trusted", "main-admin")])
        self.assertEqual(set(links[0]), {"jaagoId", "name", "college", "status", "vouchedBy"})

    def test_it_shows_who_has_been_revoked_along_the_way(self):
        a = self.trusted(self.student("A"))
        b = self.student("B")
        self.vouch(a, b)
        T.revoke(self.admin_user, a)
        self.assertEqual([l["status"] for l in self.admin.get(f"{ADMIN}{b.jaago_id}/chain/").json()["chain"]], ["pending", "revoked"])

    def test_it_stops_at_ten_links(self):
        prev = self.trusted(self.student("L0"))
        for i in range(1, 13):
            nxt = self.student(f"L{i}")
            self.vouch(prev, nxt, "chain test link")
            prev = nxt
        self.assertEqual(len(self.admin.get(f"{ADMIN}{prev.jaago_id}/chain/").json()["chain"]), T.CHAIN_MAX)

    def test_errors_and_permissions(self):
        self.assertEqual(self.admin.get(f"{ADMIN}{self.student().jaago_id}/chain/").status_code, 404)  # not on the list
        self.assertEqual(self.admin.get(ADMIN + "JG-2026-9999/chain/").status_code, 404)
        self.assertEqual(self.admin.get(ADMIN + "nope/chain/").status_code, 400)
        m = self.trusted(self.student())
        for c in (client_for(m.user), client_for(self.desk), APIClient()):
            self.assertIn(c.get(f"{ADMIN}{m.jaago_id}/chain/").status_code, (401, 403))


class ContactVoucherTests(Base):
    def setUp(self):
        super().setUp()
        self.voucher = self.trusted(self.student("Voucher", mobile="9876543210"))
        self.m = self.student("Member")
        self.vouch(self.voucher, self.m)

    def contact(self, member=None, **body):
        return self.admin.post(f"{ADMIN}{(member or self.m).jaago_id}/contact-voucher/", body, format="json")

    def test_contacting_records_it_and_tells_the_voucher(self):
        with mock.patch("apps.community.trust.notify") as notify:
            r = self.contact(note="About the plantation drive thread")
        self.assertEqual((r.status_code, r.json()["voucher"]), (201, self.voucher.jaago_id))
        f = VoucherFlag.objects.get()
        self.assertEqual((f.reason, f.detail, f.contacted_by), ("manual", "About the plantation drive thread", self.admin_user))
        self.assertIsNotNone(f.contacted_at)
        self.assertEqual(notify.call_args.args[0], self.voucher.user)
        from apps.audit.models import AuditLog
        self.assertEqual(AuditLog.objects.filter(action="trust.contact_voucher").count(), 1)

    def test_a_founding_member_has_nobody_to_contact(self):
        r = self.contact(self.voucher)
        self.assertEqual((r.status_code, r.json()["error"]), (400, "The main admin added this member, so there is no voucher to contact."))
        self.assertEqual(self.contact(self.student("None")).status_code, 404)

    def test_the_open_list_shows_vouchers_still_to_contact_with_a_way_to_reach_them(self):
        T.revoke(self.admin_user, self.m, "Harmful post")
        rows = self.admin.get(FLAGS).json()["results"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["voucher"], {"jaagoId": self.voucher.jaago_id, "name": "Voucher", "mobile": "9876543210"})
        self.assertEqual((rows[0]["member"]["jaagoId"], rows[0]["reason"], rows[0]["detail"], rows[0]["contactedAt"]),
                         (self.m.jaago_id, "revoked", "Harmful post", None))

    def test_marking_a_voucher_contacted(self):
        T.revoke(self.admin_user, self.m)
        fid = VoucherFlag.objects.get().pk
        r = self.admin.post(f"{FLAGS}{fid}/contacted/")
        self.assertEqual((r.status_code, r.json()["contactedAt"] is not None), (200, True))
        self.assertEqual(self.admin.get(FLAGS).json()["count"], 0)  # off the open list
        self.assertEqual(self.admin.get(FLAGS + "?all=1").json()["count"], 1)
        self.assertEqual(self.admin.post(f"{FLAGS}{fid}/contacted/").status_code, 409)
        self.assertEqual(self.admin.post(f"{FLAGS}99999/contacted/").status_code, 404)

    def test_the_service_task_3_9_uses_when_it_removes_a_post(self):
        f = T.flag_voucher(T.trust_of(self.m), "removed_post", "Removed a harmful reply", self.admin_user)
        self.assertEqual((f.voucher, f.reason), (self.voucher, "removed_post"))
        self.assertIsNone(T.flag_voucher(T.trust_of(self.voucher), "removed_post"))  # founding: nobody to flag

    def test_only_the_main_admin(self):
        for c in (client_for(self.voucher.user), client_for(self.desk), APIClient()):
            self.assertIn(c.get(FLAGS).status_code, (401, 403))
            self.assertIn(c.post(f"{ADMIN}{self.m.jaago_id}/contact-voucher/", {}, format="json").status_code, (401, 403))
