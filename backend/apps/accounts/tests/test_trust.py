"""Task 1.9 — trust and vouch chain.

    python manage.py test apps.accounts.tests.test_trust

Covers: founding seed by JAAGO ID (main admin only), vouching (trusted members only, 403 otherwise), the
required fields, privacy of regNo, the stored chain always ending at a main admin, append-only records,
auditing and throttling. Real concurrency (two simultaneous vouches) is only simulated: SQLite ignores row locks.
"""
from unittest import mock

from django.core.cache import cache
from django.db import IntegrityError, connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.exceptions import ValidationError as DRFValidationError

from apps.accounts import trust
from apps.accounts.models import (
    MemberProfile, Role, Team, TrustRecord, TrustRecordImmutableError, User,
)
from apps.accounts.throttles import VouchRateThrottle
from apps.audit.models import AuditLog

from apps.accounts.testing import make_event
from apps.impact.services import record_activity

from .helpers import FAST_HASHER, client_for, make_admin, make_member

VOUCH = "/api/v1/member/vouch/"
MINE = "/api/v1/member/trust/"
SEED = "/api/v1/admin/trust/founding/"
LIST = "/api/v1/admin/trust/"


def chain_url(profile):
    return f"/api/v1/admin/members/{profile.pk}/trust-chain/"


def add_member(i, **extra):
    return make_member(f"m{i}@example.com", reg_no=f"23010{i:05d}", mobile=f"9{i:09d}", name=f"Member Number{i}", **extra)


def jid(user):
    return user.member_profile.jaago_id


def reg(user):
    return user.member_profile.reg_no


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class TrustBase(TestCase):
    def setUp(self):
        cache.clear()
        rate = mock.patch.object(VouchRateThrottle, "THROTTLE_RATES", {"vouch": "1000/min"})
        rate.start()
        self.addCleanup(rate.stop)
        self.main = make_admin("main@example.com")
        self.admin_client = client_for(self.main)
        self.founder = add_member(1)
        self.newcomer = add_member(2)
        self.stranger = add_member(3)
        trust.seed_founding(self.main, [jid(self.founder)])

    def vouch(self, voucher, target, **overrides):
        body = {"jaagoId": jid(target), "regNo": reg(target), "note": "I know them from the cleanup drive."}
        body.update(overrides)
        return client_for(voucher).post(VOUCH, body, format="json")

    def verify(self, member, n=2):
        """n QR-verified check-ins at n different events, so a vouched (non-founding) member clears the
        bar to vouch for someone else in turn (apps.community.rules.MIN_OFFLINE_ACTIVITIES)."""
        for i in range(n):
            ev = make_event(title=f"Drive {member.pk}-{i}")
            record_activity(member.member_profile, "event", source="qr", event=ev, verified_by=self.main)


# ===================================================================== founding members
class FoundingSeedTests(TrustBase):
    def test_main_admin_seeds_founding_members_by_jaago_id(self):
        a, b = add_member(10), add_member(11)
        response = self.admin_client.post(SEED, {"jaagoIds": [jid(a), jid(b).lower()], "note": "Launch team"}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json(), {"trusted": [jid(a), jid(b)], "alreadyTrusted": []})
        for member in (a, b):
            record = TrustRecord.objects.get(member=member.member_profile)
            self.assertEqual(record.vouched_by, self.main)
            self.assertEqual(record.note, "Launch team")
            self.assertTrue(trust.is_trusted(member))

    def test_default_note_and_repeat_is_skipped_not_duplicated(self):
        a = add_member(10)
        self.admin_client.post(SEED, {"jaagoIds": [jid(a)]}, format="json")
        again = self.admin_client.post(SEED, {"jaagoIds": [jid(a), jid(self.founder)]}, format="json")
        self.assertEqual(again.json(), {"trusted": [], "alreadyTrusted": [jid(a), jid(self.founder)]})
        self.assertEqual(TrustRecord.objects.get(member=a.member_profile).note, trust.DEFAULT_SEED_NOTE)
        self.assertEqual(TrustRecord.objects.count(), 2)

    def test_an_unknown_id_rejects_the_whole_request(self):
        a = add_member(10)
        response = self.admin_client.post(SEED, {"jaagoIds": [jid(a), "JG-2026-9999"]}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("JG-2026-9999", str(response.json()))
        self.assertFalse(TrustRecord.objects.filter(member=a.member_profile).exists())

    def test_malformed_empty_oversized_and_disabled_are_rejected(self):
        disabled = add_member(10)
        disabled.is_active = False
        disabled.save()
        bad_bodies = [
            {"jaagoIds": ["nonsense"]}, {"jaagoIds": []}, {}, {"jaagoIds": "JG-2026-0001"},
            {"jaagoIds": [f"JG-2026-{n:04d}" for n in range(1, 102)]}, {"jaagoIds": [jid(disabled)]},
        ]
        for body in bad_bodies:
            with self.subTest(body=str(body)[:60]):
                self.assertEqual(self.admin_client.post(SEED, body, format="json").status_code, 400)
        self.assertEqual(TrustRecord.objects.count(), 1)  # only the founder from setUp

    def test_only_the_main_admin_may_seed(self):
        target = add_member(10)
        callers = {
            "attendance admin": client_for(make_admin("a@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)),
            "events admin": client_for(make_admin("e@example.com", Role.LOCAL_ADMIN, Team.EVENTS)),
        }
        for label, client in callers.items():
            with self.subTest(label):
                self.assertEqual(client.post(SEED, {"jaagoIds": [jid(target)]}, format="json").status_code, 403)
        # anonymous, and a member's token (wrong realm for the admin portal): 401
        for client in (client_for(), client_for(self.founder)):
            self.assertEqual(client.post(SEED, {"jaagoIds": [jid(target)]}, format="json").status_code, 401)
        self.assertFalse(trust.is_trusted(target))

    def test_an_admin_on_a_temporary_password_cannot_seed(self):
        self.main.must_change_password = True
        self.main.save()
        response = self.admin_client.post(SEED, {"jaagoIds": [jid(self.newcomer)]}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_seeding_is_audited_per_member(self):
        a = add_member(10)
        self.admin_client.post(SEED, {"jaagoIds": [jid(a)]}, format="json")
        entry = AuditLog.objects.filter(action="trust.seed", target=f"accounts.memberprofile:{a.member_profile.pk}").get()
        self.assertEqual(entry.actor, self.main)
        self.assertNotIn(reg(a), str(entry.extra))

    def test_no_founding_ids_are_hardcoded(self):
        self.assertEqual(TrustRecord.objects.count(), 1)  # a fresh database has no trusted members at all
        fresh = TrustRecord.objects.exclude(member=self.founder.member_profile)
        self.assertFalse(fresh.exists())


# ===================================================================== vouching
class VouchTests(TrustBase):
    def test_a_trusted_member_can_vouch(self):
        response = self.vouch(self.founder, self.newcomer)
        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertEqual(body["member"], {"name": "Member Number2", "jaagoId": jid(self.newcomer)})
        self.assertIn("vouchedAt", body)
        record = TrustRecord.objects.get(member=self.newcomer.member_profile)
        self.assertEqual((record.vouched_by, record.note), (self.founder, "I know them from the cleanup drive."))
        self.assertTrue(trust.is_trusted(self.newcomer))

    def test_an_untrusted_member_gets_403(self):
        for body in (None, {}, {"jaagoId": "x"}):  # even a broken body: permission is checked first
            with self.subTest(body=body):
                response = client_for(self.stranger).post(VOUCH, body or {}, format="json")
                self.assertEqual(response.status_code, 403)
        response = self.vouch(self.stranger, self.newcomer)
        self.assertEqual(response.status_code, 403)
        self.assertFalse(trust.is_trusted(self.newcomer))
        self.assertFalse(TrustRecord.objects.filter(member=self.newcomer.member_profile).exists())

    def test_a_member_without_a_profile_gets_403(self):
        no_profile = make_member("np@example.com", profile=False)
        self.assertEqual(client_for(no_profile).post(VOUCH, {}, format="json").status_code, 403)

    def test_other_roles_and_anonymous_are_refused(self):
        body = {"jaagoId": jid(self.newcomer), "regNo": reg(self.newcomer), "note": "ok"}
        for label, client in {
            "main admin": self.admin_client,
            "attendance admin": client_for(make_admin("a@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)),
            "events admin": client_for(make_admin("e@example.com", Role.LOCAL_ADMIN, Team.EVENTS)),
        }.items():
            with self.subTest(label):
                self.assertEqual(client.post(VOUCH, body, format="json").status_code, 403)
        self.assertEqual(client_for().post(VOUCH, body, format="json").status_code, 401)
        self.assertFalse(TrustRecord.objects.filter(member=self.newcomer.member_profile).exists())

    def test_a_disabled_voucher_is_refused(self):
        self.founder.is_active = False
        self.founder.save()
        self.assertIn(self.vouch(self.founder, self.newcomer).status_code, (401, 403))

    def test_jaago_id_registration_number_and_note_are_all_required(self):
        for missing in ("jaagoId", "regNo", "note"):
            with self.subTest(missing=missing):
                body = {"jaagoId": jid(self.newcomer), "regNo": reg(self.newcomer), "note": "ok"}
                del body[missing]
                response = client_for(self.founder).post(VOUCH, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn("fields", response.json())
        self.assertFalse(trust.is_trusted(self.newcomer))

    def test_invalid_values_are_rejected(self):
        cases = {
            "blank note": {"note": "   "}, "long note": {"note": "x" * 501}, "bad id": {"jaagoId": "JG-1"},
            "punctuation in regNo": {"regNo": "2301-010042"}, "too long regNo": {"regNo": "x" * 65}, "unicode digits": {"regNo": "٢٣٠١٠١٠٠٤٢"},
        }
        for label, override in cases.items():
            with self.subTest(label):
                self.assertEqual(self.vouch(self.founder, self.newcomer, **override).status_code, 400)

    def test_a_wrong_pair_an_unknown_id_and_a_disabled_member_give_the_same_404(self):
        disabled = add_member(10)
        disabled.is_active = False
        disabled.save()
        answers = [
            self.vouch(self.founder, self.newcomer, regNo=reg(self.stranger)),       # regNo of someone else
            self.vouch(self.founder, self.newcomer, regNo="9999999999"),              # regNo that exists nowhere
            self.vouch(self.founder, self.newcomer, jaagoId="JG-2026-9999"),          # unknown JAAGO ID
            self.vouch(self.founder, disabled),                                       # correct pair, disabled
        ]
        self.assertEqual({r.status_code for r in answers}, {404})
        self.assertEqual(len({r.content for r in answers}), 1)  # identical bodies: nothing to tell them apart
        self.assertFalse(TrustRecord.objects.exclude(member=self.founder.member_profile).exists())

    def test_jaago_id_is_case_insensitive_and_trimmed(self):
        response = self.vouch(self.founder, self.newcomer, jaagoId=f"  {jid(self.newcomer).lower()} ")
        self.assertEqual(response.status_code, 201, response.content)

    def test_cannot_vouch_for_yourself(self):
        self.assertEqual(self.vouch(self.founder, self.founder).status_code, 400)
        self.assertEqual(TrustRecord.objects.filter(vouched_by=self.founder, member=self.founder.member_profile).count(), 0)

    def test_an_already_trusted_member_gets_409_and_keeps_the_original_voucher(self):
        self.vouch(self.founder, self.newcomer)
        other = add_member(10)
        trust.seed_founding(self.main, [jid(other)])
        response = self.vouch(other, self.newcomer)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(TrustRecord.objects.get(member=self.newcomer.member_profile).vouched_by, self.founder)
        self.assertEqual(self.vouch(self.founder, self.founder).status_code, 400)  # founders cannot be re-vouched either

    def test_a_simultaneous_duplicate_is_a_409_not_a_500(self):
        real = TrustRecord.objects.get_or_create

        def lose_the_race(*args, **kwargs):
            raise_after = real(*args, **kwargs)  # the other request's record lands first ...
            return raise_after[0], False         # ... so ours reports "not created"

        self.vouch(self.founder, self.newcomer)
        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=lose_the_race):
            self.assertEqual(self.vouch(self.founder, self.newcomer).status_code, 409)
        self.assertEqual(TrustRecord.objects.filter(member=self.newcomer.member_profile).count(), 1)

    def test_client_cannot_choose_the_voucher_or_the_time(self):
        response = self.vouch(self.founder, self.newcomer, vouchedBy=self.stranger.pk, vouched_by=self.stranger.pk,
                              createdAt="2001-01-01T00:00:00Z", member=self.stranger.member_profile.pk)
        self.assertEqual(response.status_code, 201)
        record = TrustRecord.objects.get(member=self.newcomer.member_profile)
        self.assertEqual(record.vouched_by, self.founder)
        self.assertGreater(record.created_at.year, 2020)

    def test_the_vouch_is_audited_without_private_data(self):
        self.vouch(self.founder, self.newcomer, note="secret-note-text")
        entry = AuditLog.objects.get(action="trust.vouch")
        self.assertEqual(entry.actor, self.founder)
        self.assertEqual(entry.target, f"accounts.memberprofile:{self.newcomer.member_profile.pk}")
        flat = f"{entry.extra} {entry.target} {entry.actor_email}"
        self.assertNotIn(reg(self.newcomer), flat)

    def test_regNo_is_never_returned_by_any_trust_endpoint(self):
        self.vouch(self.founder, self.newcomer)
        profile = self.newcomer.member_profile
        bodies = [
            self.vouch(self.founder, self.stranger).content,
            self.vouch(self.founder, self.stranger).content,   # 409
            client_for(self.newcomer).get(MINE).content,
            self.admin_client.get(LIST).content,
            self.admin_client.get(chain_url(profile)).content,
        ]
        for body in bodies:
            self.assertNotIn(reg(self.newcomer).encode(), body)
            self.assertNotIn(reg(self.stranger).encode(), body)

    def test_vouching_is_throttled_per_member(self):
        with mock.patch.object(VouchRateThrottle, "THROTTLE_RATES", {"vouch": "3/min"}):
            codes = [self.vouch(self.founder, self.newcomer, regNo="9999999999").status_code for _ in range(4)]
            other = self.vouch(self.founder, self.newcomer).status_code
            untrusted = [self.vouch(self.stranger, self.newcomer).status_code for _ in range(5)]
        self.assertEqual(codes, [404, 404, 404, 429])
        self.assertEqual(other, 429)  # the same member stays limited
        self.assertEqual(untrusted, [403] * 5)  # an untrusted member is refused before the throttle counts

    def test_a_pending_vouched_member_cannot_vouch_until_verified(self):
        self.vouch(self.founder, self.newcomer)  # newcomer is now vouched for, but has 0 verified activities
        response = self.vouch(self.newcomer, self.stranger)
        self.assertEqual(response.status_code, 403)
        self.assertFalse(TrustRecord.objects.filter(member=self.stranger.member_profile).exists())
        self.verify(self.newcomer)
        self.assertEqual(self.vouch(self.newcomer, self.stranger).status_code, 201)

    def test_the_vouch_rolls_back_if_the_audit_write_fails(self):
        with mock.patch("apps.accounts.trust.log_action", side_effect=RuntimeError("audit down")):
            with self.assertRaises(RuntimeError):
                trust.vouch(self.founder, jid(self.newcomer), reg(self.newcomer), "ok")
        self.assertFalse(trust.is_trusted(self.newcomer))


# ===================================================================== the chain
class ChainTests(TrustBase):
    def build_chain(self, length):
        """founder -> m20 -> m21 -> ... returns the members in order. Each link but the last clears the
        2-verified-activity bar before vouching for the next, since only self.founder is founding."""
        members, voucher = [], self.founder
        for i in range(length):
            member = add_member(20 + i)
            self.assertEqual(self.vouch(voucher, member).status_code, 201)
            self.verify(member)
            members.append(member)
            voucher = member
        return members

    def test_a_vouched_member_can_vouch_in_turn(self):
        a, b, c = self.build_chain(3)
        self.assertEqual(TrustRecord.objects.get(member=c.member_profile).vouched_by, b)
        self.assertEqual(TrustRecord.objects.get(member=b.member_profile).vouched_by, a)
        self.assertEqual(TrustRecord.objects.get(member=a.member_profile).vouched_by, self.founder)
        self.assertEqual(TrustRecord.objects.get(member=self.founder.member_profile).vouched_by, self.main)

    def test_the_chain_leads_back_to_the_main_admin(self):
        a, b, c = self.build_chain(3)
        response = self.admin_client.get(chain_url(c.member_profile))
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual([row["name"] for row in body["chain"]],
                         [c.member_profile.name, b.member_profile.name, a.member_profile.name, self.founder.member_profile.name])
        self.assertEqual(body["chain"][0]["vouchedBy"]["jaagoId"], jid(b))
        self.assertEqual(body["chain"][-1]["vouchedBy"], {"type": "main_admin", "name": "Main admin", "jaagoId": None})
        self.assertEqual(body["root"], {"type": "main_admin", "email": "main@example.com"})

    def test_every_stored_chain_ends_at_a_main_admin(self):
        self.build_chain(4)
        for _ in range(3):
            trust.seed_founding(self.main, [jid(add_member(50 + _))])
        self.assertGreaterEqual(TrustRecord.objects.count(), 8)
        for record in TrustRecord.objects.select_related("member"):
            records, root = trust.chain_for(record.member)
            self.assertEqual(root.role, Role.MAIN_ADMIN)
            self.assertEqual(records[0], record)
            self.assertEqual(len({r.pk for r in records}), len(records))  # never revisits a record

    def test_a_chain_member_who_is_later_disabled_does_not_break_the_chain(self):
        a, b = self.build_chain(2)
        a.is_active = False
        a.save()
        records, root = trust.chain_for(b.member_profile)
        self.assertEqual((len(records), root), (3, self.main))
        self.assertEqual(self.vouch(a, add_member(60)).status_code in (401, 403), True)  # but a cannot vouch any more

    def test_a_corrupted_chain_is_reported_not_trusted(self):
        a, b = self.build_chain(2)
        # Simulate corruption outside the API: remove a's record with raw SQL (the ORM refuses).
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM accounts_trustrecord WHERE member_id = %s", [a.member_profile.pk])
        with self.assertRaises(trust.TrustChainBroken):
            trust.chain_for(b.member_profile)

    def test_chain_endpoint_for_an_untrusted_or_unknown_member(self):
        self.assertEqual(self.admin_client.get(chain_url(self.stranger.member_profile)).status_code, 404)
        self.assertEqual(self.admin_client.get("/api/v1/admin/members/999999/trust-chain/").status_code, 404)

    def test_a_record_cannot_be_created_by_an_untrusted_voucher_even_outside_the_api(self):
        with self.assertRaises(Exception):
            TrustRecord.objects.create(member=self.newcomer.member_profile, vouched_by=self.stranger, note="x")
        with self.assertRaises(Exception):  # a local admin is not a main admin either
            admin = make_admin("l@example.com", Role.LOCAL_ADMIN, Team.EVENTS)
            TrustRecord.objects.create(member=self.newcomer.member_profile, vouched_by=admin, note="x")
        self.assertFalse(TrustRecord.objects.filter(member=self.newcomer.member_profile).exists())

    def test_self_trust_and_blank_notes_are_refused_by_the_model(self):
        with self.assertRaises(Exception):
            TrustRecord.objects.create(member=self.founder.member_profile, vouched_by=self.founder, note="x")
        with self.assertRaises(Exception):
            TrustRecord.objects.create(member=self.newcomer.member_profile, vouched_by=self.main, note="  ")

    def test_one_record_per_member_is_enforced_by_the_database(self):
        with self.assertRaises(Exception):
            TrustRecord.objects.create(member=self.founder.member_profile, vouched_by=self.main, note="again")


# ===================================================================== no revocation
class AppendOnlyTests(TrustBase):
    def test_records_cannot_be_edited_or_deleted(self):
        record = TrustRecord.objects.get(member=self.founder.member_profile)
        record.note = "changed"
        with self.assertRaises(TrustRecordImmutableError):
            record.save()
        with self.assertRaises(TrustRecordImmutableError):
            record.delete()
        with self.assertRaises(TrustRecordImmutableError):
            TrustRecord.objects.all().delete()
        with self.assertRaises(TrustRecordImmutableError):
            TrustRecord.objects.all().update(note="x")

    def test_accounts_that_hold_the_chain_cannot_be_deleted(self):
        from django.db.models import ProtectedError

        with self.assertRaises(ProtectedError):
            self.founder.member_profile.delete()
        with self.assertRaises(ProtectedError):
            self.main.delete()

    def test_there_is_no_revoke_endpoint(self):
        record = TrustRecord.objects.get(member=self.founder.member_profile)
        for method in ("delete", "patch", "put"):
            for url in (f"/api/v1/admin/trust/{record.pk}/", LIST):
                response = getattr(self.admin_client, method)(url, {}, format="json")
                self.assertIn(response.status_code, (404, 405))
        self.assertTrue(TrustRecord.objects.filter(pk=record.pk).exists())

    def test_disabling_a_member_keeps_their_trust_record_and_dependants(self):
        self.vouch(self.founder, self.newcomer)
        self.founder.is_active = False
        self.founder.save()
        self.assertTrue(TrustRecord.objects.filter(member=self.newcomer.member_profile).exists())
        self.assertTrue(TrustRecord.objects.filter(member=self.founder.member_profile).exists())


# ===================================================================== reading
class ReadingTests(TrustBase):
    def test_own_trust_state(self):
        self.assertEqual(client_for(self.stranger).get(MINE).json(), {"trusted": False, "vouchedBy": None, "since": None})
        founder = client_for(self.founder).get(MINE).json()
        self.assertEqual((founder["trusted"], founder["vouchedBy"]), (True, "Main admin"))
        self.vouch(self.founder, self.newcomer)
        vouched = client_for(self.newcomer).get(MINE).json()
        self.assertEqual((vouched["trusted"], vouched["vouchedBy"]), (True, "Member Number1"))
        self.assertNotIn("jaagoId", vouched)  # other members' JAAGO IDs are not shown

    def test_own_state_is_for_members_only(self):
        self.assertEqual(self.admin_client.get(MINE).status_code, 403)
        self.assertEqual(client_for().get(MINE).status_code, 401)

    def test_admin_list_is_main_admin_only_and_paginated(self):
        for i in range(5):
            trust.seed_founding(self.main, [jid(add_member(30 + i))])
        body = self.admin_client.get(LIST, {"pageSize": 2}).json()
        self.assertEqual((len(body["results"]), body["hasNext"], body["pageSize"]), (2, True, 2))
        self.assertNotIn("count", body)
        self.assertEqual(self.admin_client.get(LIST, {"pageSize": 101}).status_code, 400)
        row = body["results"][0]
        self.assertEqual(set(row), {"id", "memberId", "jaagoId", "name", "vouchedBy", "note", "at"})
        local = client_for(make_admin("a@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE))
        self.assertEqual(local.get(LIST).status_code, 403)
        self.assertEqual(local.get(chain_url(self.founder.member_profile)).status_code, 403)
        member = client_for(self.founder)  # a member token is the wrong realm for admin endpoints
        self.assertEqual(member.get(LIST).status_code, 401)
        self.assertEqual(member.get(chain_url(self.founder.member_profile)).status_code, 401)

    def test_list_query_count_does_not_grow_with_the_data(self):
        def count():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.admin_client.get(LIST, {"pageSize": 100}).status_code, 200)
            return len(ctx)

        for i in range(3):
            trust.seed_founding(self.main, [jid(add_member(30 + i))])
        small = count()
        for i in range(10):
            member = add_member(40 + i)
            trust.seed_founding(self.main, [jid(member)])
            if i % 2:
                self.vouch(member, add_member(70 + i))
        self.assertEqual(count(), small)

    def test_helpers_for_other_apps(self):
        self.vouch(self.founder, self.newcomer)
        self.assertTrue(trust.is_trusted(self.newcomer))
        self.assertFalse(trust.is_trusted(self.stranger))
        self.assertFalse(trust.is_trusted(self.main))   # an admin is not a "trusted member"
        self.assertFalse(trust.is_trusted(None))
        self.assertEqual(trust.voucher_of(self.newcomer.member_profile), self.founder)
        self.assertEqual(trust.voucher_of(self.founder.member_profile), self.main)
        self.assertIsNone(trust.voucher_of(self.stranger.member_profile))
