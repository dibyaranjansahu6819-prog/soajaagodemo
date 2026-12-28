"""Task 1.9 — regression tests for the three fixes found by the bypass audit.

    python manage.py test apps.accounts.tests.test_trust_hardening

  1. bulk_create (and fixture loading) cannot skip the chain rules.
  2. A vouch / seed that loses a race to another request answers 409 / "already trusted", not 500.
  3. trust.is_trusted() is False when the chain is broken or does not reach a main admin.

The race is SIMULATED (the winner's row appears between the lookup and the insert); real concurrent
requests need PostgreSQL. Chain damage is created with raw SQL, i.e. outside the ORM guards.
"""
import json
from unittest import mock

from django.core import serializers as django_serializers
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, connection
from django.test.utils import CaptureQueriesContext

from apps.accounts import trust
from apps.accounts.models import Role, Team, TrustRecord, TrustRecordImmutableError, User
from apps.audit.models import AuditLog

from .helpers import client_for, make_admin
from .test_trust import MINE, SEED, TrustBase, add_member, jid, reg


def fixture_json(member, voucher, note="fixture", pk=None):
    row = {
        "model": "accounts.trustrecord",
        "fields": {"member": member.member_profile.pk, "vouched_by": voucher.pk, "note": note,
                   "created_at": "2026-11-20T10:00:00Z"},
    }
    if pk is not None:
        row["pk"] = pk
    return json.dumps([row])


def load_fixture(text):
    """What `manage.py loaddata` does: Model.save_base(raw=True) for each object."""
    for obj in django_serializers.deserialize("json", text):
        obj.save()


def cut_chain(member_profile):
    with connection.cursor() as cursor:
        cursor.execute("DELETE FROM accounts_trustrecord WHERE member_id = %s", [member_profile.pk])


def repoint(member_profile, user_id):
    with connection.cursor() as cursor:
        cursor.execute("UPDATE accounts_trustrecord SET vouched_by_id = %s WHERE member_id = %s", [user_id, member_profile.pk])


# ===================================================================== 1. bulk creation
class BulkCreateCannotBypassTheRulesTests(TrustBase):
    def test_bulk_create_rejects_an_untrusted_voucher(self):
        record = TrustRecord(member=self.newcomer.member_profile, vouched_by=self.stranger, note="n")
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([record])
        self.assertFalse(trust.is_trusted(self.newcomer))

    def test_bulk_create_rejects_self_vouch_and_a_blank_note(self):
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([TrustRecord(member=self.newcomer.member_profile, vouched_by=self.newcomer, note="n")])
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([TrustRecord(member=self.newcomer.member_profile, vouched_by=self.main, note="  ")])
        self.assertEqual(TrustRecord.objects.count(), 1)  # only the founder from setUp

    def test_a_self_vouched_member_is_not_trusted_after_a_bulk_attempt(self):
        # The audit's exact case: one bulk_create made a member trusted with no admin behind them.
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([TrustRecord(member=self.stranger.member_profile, vouched_by=self.stranger, note="")])
        self.assertFalse(trust.is_trusted(self.stranger))

    def test_bulk_create_rejects_a_second_record_for_the_same_member(self):
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([TrustRecord(member=self.founder.member_profile, vouched_by=self.main, note="again")])

    def test_one_invalid_record_rejects_the_whole_batch(self):
        good = TrustRecord(member=self.newcomer.member_profile, vouched_by=self.founder, note="ok")
        bad = TrustRecord(member=self.stranger.member_profile, vouched_by=self.stranger, note="self")
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([good, bad])
        self.assertFalse(TrustRecord.objects.filter(member=self.newcomer.member_profile).exists())  # rolled back

    def test_a_valid_batch_is_created_and_may_chain_inside_itself(self):
        a, b = add_member(10), add_member(11)
        created = TrustRecord.objects.bulk_create([
            TrustRecord(member=a.member_profile, vouched_by=self.main, note="founder"),
            TrustRecord(member=b.member_profile, vouched_by=a, note="vouched by the one above"),
        ])
        self.assertEqual(len(created), 2)
        self.assertTrue(all(r.pk for r in created))
        self.assertTrue(trust.is_trusted(b))
        self.assertEqual(trust.chain_for(b.member_profile)[1], self.main)

    def test_the_wrong_order_inside_a_batch_is_rejected(self):
        a, b = add_member(10), add_member(11)
        with self.assertRaises(DjangoValidationError):
            TrustRecord.objects.bulk_create([
                TrustRecord(member=b.member_profile, vouched_by=a, note="a is not trusted yet"),
                TrustRecord(member=a.member_profile, vouched_by=self.main, note="founder"),
            ])
        self.assertEqual(TrustRecord.objects.count(), 1)

    def test_conflict_handling_options_are_refused(self):
        record = TrustRecord(member=self.newcomer.member_profile, vouched_by=self.founder, note="n")
        options = ({"ignore_conflicts": True},
                   {"update_conflicts": True, "update_fields": ["note"], "unique_fields": ["member"]})
        for option in options:
            with self.subTest(option=sorted(option)):
                with self.assertRaises(TrustRecordImmutableError):
                    TrustRecord.objects.bulk_create([record], **option)
        self.assertFalse(trust.is_trusted(self.newcomer))

    def test_bulk_create_through_the_related_manager_is_checked_too(self):
        record = TrustRecord(member=self.newcomer.member_profile, vouched_by=self.stranger, note="n")
        with self.assertRaises(DjangoValidationError):
            self.stranger.trust_given.bulk_create([record])
        self.assertFalse(trust.is_trusted(self.newcomer))

    def test_the_other_normal_creation_paths_are_checked(self):
        paths = {
            "create": lambda: TrustRecord.objects.create(
                member=self.newcomer.member_profile, vouched_by=self.stranger, note="n"),
            "get_or_create": lambda: TrustRecord.objects.get_or_create(
                member=self.newcomer.member_profile, defaults={"vouched_by": self.stranger, "note": "n"}),
            "related create": lambda: self.stranger.trust_given.create(member=self.newcomer.member_profile, note="n"),
        }
        for label, call in paths.items():
            with self.subTest(label):
                with self.assertRaises(DjangoValidationError):
                    call()
        self.assertFalse(trust.is_trusted(self.newcomer))

    def test_fixture_loading_cannot_insert_an_invalid_record(self):
        bad_fixtures = {
            "untrusted voucher": fixture_json(self.newcomer, self.stranger),
            "self vouch": fixture_json(self.stranger, self.stranger),
            "blank note": fixture_json(self.stranger, self.main, note=" "),
        }
        for label, text in bad_fixtures.items():
            with self.subTest(label):
                with self.assertRaises(DjangoValidationError):
                    load_fixture(text)
        self.assertEqual(TrustRecord.objects.count(), 1)

    def test_fixture_loading_still_works_for_a_valid_record(self):
        load_fixture(fixture_json(self.newcomer, self.founder))
        self.assertEqual(TrustRecord.objects.get(member=self.newcomer.member_profile).vouched_by, self.founder)
        self.assertTrue(trust.is_trusted(self.newcomer))

    def test_fixture_loading_cannot_overwrite_an_existing_record(self):
        existing = TrustRecord.objects.get(member=self.founder.member_profile)
        with self.assertRaises(TrustRecordImmutableError):
            load_fixture(fixture_json(self.founder, self.main, note="overwritten", pk=existing.pk))
        existing.refresh_from_db()
        self.assertEqual(existing.note, trust.DEFAULT_SEED_NOTE)

    def test_a_normal_save_is_not_validated_twice(self):
        with CaptureQueriesContext(connection) as ctx:
            TrustRecord.objects.create(member=self.newcomer.member_profile, vouched_by=self.founder, note="n")
        selects = [q for q in ctx.captured_queries
                   if "accounts_trustrecord" in q["sql"] and q["sql"].lstrip().upper().startswith("SELECT")]
        self.assertLessEqual(len(selects), 3)  # the guard did not repeat the model's own checks


# ===================================================================== 2. the concurrent-vouch race
class ConcurrentVouchRaceTests(TrustBase):
    def lose_the_race(self, target, winner):
        """Another request has already COMMITTED a record for `target` (created up front here), but our
        get_or_create lookup missed it; the insert's validation then sees it. The mock raises exactly what
        the real create step raises in that situation."""
        TrustRecord.objects.create(member=target.member_profile, vouched_by=winner, note="the winner")

        def side_effect(*args, **kwargs):
            return TrustRecord.objects.create(
                member=target.member_profile, vouched_by=kwargs["defaults"]["vouched_by"], note="the loser")
        return mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=side_effect)

    def test_the_losing_vouch_gets_409_not_500(self):
        other = add_member(10)
        trust.seed_founding(self.main, [jid(other)])
        with self.lose_the_race(self.newcomer, winner=other):
            response = self.vouch(self.founder, self.newcomer)
        self.assertEqual(response.status_code, 409, response.content)
        self.assertEqual(response.json(), {"error": "This member is already trusted."})
        record = TrustRecord.objects.get(member=self.newcomer.member_profile)
        self.assertEqual((record.vouched_by, record.note), (other, "the winner"))  # the winner is untouched
        self.assertEqual(TrustRecord.objects.filter(member=self.newcomer.member_profile).count(), 1)
        self.assertFalse(AuditLog.objects.filter(action="trust.vouch").exists())  # the loser is not audited

    def test_the_losing_seed_skips_the_member_instead_of_failing(self):
        with self.lose_the_race(self.newcomer, winner=self.main):
            response = self.admin_client.post(SEED, {"jaagoIds": [jid(self.newcomer)]}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json(), {"trusted": [], "alreadyTrusted": [jid(self.newcomer)]})
        self.assertEqual(TrustRecord.objects.filter(member=self.newcomer.member_profile).count(), 1)

    def test_a_lost_race_does_not_undo_the_rest_of_a_seed_batch(self):
        other = add_member(10)
        real = TrustRecord.objects.get_or_create
        loser = self.newcomer.member_profile

        TrustRecord.objects.create(member=loser, vouched_by=self.main, note="winner")  # committed by the other request

        def flaky(*args, **kwargs):
            if kwargs["member"] == loser:
                return TrustRecord.objects.create(member=loser, vouched_by=self.main, note="loser")
            return real(*args, **kwargs)

        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=flaky):
            response = self.admin_client.post(SEED, {"jaagoIds": [jid(self.newcomer), jid(other)]}, format="json")
        self.assertEqual(response.json(), {"trusted": [jid(other)], "alreadyTrusted": [jid(self.newcomer)]})
        self.assertTrue(trust.is_trusted(other))

    def test_an_unrelated_validation_error_is_not_masked_as_409(self):
        error = DjangoValidationError({"note": ["Something else is wrong."]})
        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=error):
            with self.assertRaises(DjangoValidationError):
                trust.vouch(self.founder, jid(self.newcomer), reg(self.newcomer), "ok")
        self.assertFalse(trust.is_trusted(self.newcomer))

    def test_a_unique_error_when_no_record_exists_is_not_masked(self):
        error = DjangoValidationError({"member": [DjangoValidationError("taken?", code="unique")]})
        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=error):
            with self.assertRaises(DjangoValidationError):
                trust.vouch(self.founder, jid(self.newcomer), reg(self.newcomer), "ok")

    def test_a_unique_error_mixed_with_another_error_is_not_masked(self):
        TrustRecord.objects.create(member=self.newcomer.member_profile, vouched_by=self.main, note="exists")
        error = DjangoValidationError({"member": [DjangoValidationError("taken", code="unique")], "note": ["bad"]})
        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=error):
            with self.assertRaises(DjangoValidationError):
                trust.seed_founding(self.main, [jid(self.newcomer)])

    def test_a_non_unique_error_on_the_member_field_is_not_masked(self):
        TrustRecord.objects.create(member=self.newcomer.member_profile, vouched_by=self.main, note="exists")
        error = DjangoValidationError({"member": [DjangoValidationError("bad member", code="invalid")]})
        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=error):
            with self.assertRaises(DjangoValidationError):
                trust.vouch(self.founder, jid(self.newcomer), reg(self.newcomer), "ok")

    def test_database_integrity_errors_are_still_not_swallowed_here(self):
        with mock.patch.object(TrustRecord.objects, "get_or_create", side_effect=IntegrityError("boom")):
            with self.assertRaises(IntegrityError):
                trust.vouch(self.founder, jid(self.newcomer), reg(self.newcomer), "ok")

    def test_a_second_sequential_vouch_is_still_409(self):
        self.assertEqual(self.vouch(self.founder, self.newcomer).status_code, 201)
        self.assertEqual(self.vouch(self.founder, self.newcomer).status_code, 409)


# ===================================================================== 3. is_trusted checks the chain
class IsTrustedChecksTheChainTests(TrustBase):
    def chain(self, length):
        members, voucher = [], self.founder
        for i in range(length):
            member = add_member(20 + i)
            self.assertEqual(self.vouch(voucher, member).status_code, 201)
            self.verify(member)  # clears the bar to vouch for the next link; only self.founder is founding
            members.append(member)
            voucher = member
        return members

    def test_an_intact_chain_is_trusted(self):
        a, b, c = self.chain(3)
        self.assertTrue(all(trust.is_trusted(u) for u in (self.founder, a, b, c)))

    def test_a_founder_costs_one_query(self):
        with self.assertNumQueries(1):
            self.assertTrue(trust.is_trusted(self.founder))

    def test_a_missing_link_makes_everyone_below_it_untrusted(self):
        a, b, c = self.chain(3)
        cut_chain(a.member_profile)
        self.assertFalse(trust.is_trusted(a))
        self.assertFalse(trust.is_trusted(b))
        self.assertFalse(trust.is_trusted(c))
        self.assertTrue(trust.is_trusted(self.founder))  # above the break is unaffected

    def test_a_loop_is_untrusted(self):
        a, b = self.chain(2)
        repoint(a.member_profile, b.pk)  # a <- b <- a
        self.assertFalse(trust.is_trusted(a))
        self.assertFalse(trust.is_trusted(b))

    def test_a_self_loop_is_untrusted(self):
        (a,) = self.chain(1)
        repoint(a.member_profile, a.pk)
        self.assertFalse(trust.is_trusted(a))

    def test_a_voucher_who_is_neither_a_member_nor_a_main_admin_is_untrusted(self):
        (a,) = self.chain(1)
        local = make_admin("l@example.com", Role.LOCAL_ADMIN, Team.EVENTS)
        repoint(a.member_profile, local.pk)
        self.assertFalse(trust.is_trusted(a))

    def test_a_chain_whose_root_is_no_longer_a_main_admin_is_untrusted(self):
        a, b = self.chain(2)
        User.objects.filter(pk=self.main.pk).update(role=Role.MEMBER)  # outside the app: no endpoint does this
        self.assertFalse(trust.is_trusted(self.founder))
        self.assertFalse(trust.is_trusted(a))
        self.assertFalse(trust.is_trusted(b))

    def test_a_chain_deeper_than_the_limit_is_untrusted(self):
        a, b, c = self.chain(3)
        with mock.patch.object(trust, "MAX_CHAIN_DEPTH", 3):  # founder, a, b fit; c needs four steps
            self.assertTrue(trust.is_trusted(b))
            self.assertFalse(trust.is_trusted(c))

    def test_the_old_rules_still_apply(self):
        self.assertFalse(trust.is_trusted(self.stranger))
        self.assertFalse(trust.is_trusted(self.main))
        self.assertFalse(trust.is_trusted(None))
        self.founder.is_active = False
        self.assertFalse(trust.is_trusted(self.founder))

    def test_a_member_with_a_broken_chain_cannot_vouch_and_is_reported_untrusted(self):
        a, b = self.chain(2)
        cut_chain(a.member_profile)
        target = add_member(60)
        self.assertEqual(self.vouch(b, target).status_code, 403)
        self.assertFalse(TrustRecord.objects.filter(member=target.member_profile).exists())
        self.assertEqual(client_for(b).get(MINE).json(), {"trusted": False, "vouchedBy": None, "since": None})
        self.assertTrue(client_for(self.founder).get(MINE).json()["trusted"])

    def test_voucher_of_and_chain_for_still_report_the_stored_record(self):
        (a,) = self.chain(1)
        self.assertEqual(trust.voucher_of(a.member_profile), self.founder)
        records, root = trust.chain_for(a.member_profile)
        self.assertEqual((len(records), root), (2, self.main))
