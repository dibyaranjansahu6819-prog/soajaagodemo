"""Task 1.12: the load-test member seed command (apps/accounts/loadtest_seed.py).

Service tests run on the throw-away TEST database (alias "default" of the test runner). No test ever
touches a real database, and none creates more than a few hundred rows.
"""
import io
import re
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.accounts import loadtest_seed as seed
from apps.accounts.models import JaagoIdSequence, MemberProfile, MemberType, Role, User

from .helpers import make_member

ALIAS = "default"
GOOD = {"ENGINE": "django.db.backends.postgresql", "NAME": "soajaago_loadtest"}
OTHER = {"ENGINE": "django.db.backends.postgresql", "NAME": "soajaago"}


def year():
    return timezone.localdate().year


def seeded_users():
    return User.objects.filter(email__endswith="@" + seed.EMAIL_DOMAIN)


class MemberDataTests(SimpleTestCase):
    def test_the_same_index_always_gives_the_same_member(self):
        self.assertEqual(seed.member_fields(5), seed.member_fields(5))
        self.assertNotEqual(seed.member_fields(5)["email"], seed.member_fields(6)["email"])

    def test_identifiers_follow_the_model_rules(self):
        for i in (1, 99, 123456, seed.MAX_COUNT):
            data = seed.member_fields(i)
            self.assertRegex(data["reg_no"], r"^[0-9]{10}$")
            self.assertTrue(data["email"].endswith("@loadtest.invalid"))
            self.assertEqual(data["email"], data["email"].lower())

    def test_distributions_are_realistic(self):
        rows = [seed.member_fields(i) for i in range(1, 3001)]
        self.assertEqual({r["semester"] for r in rows}, set(range(1, 9)))
        students = [r for r in rows if r["member_type"] == MemberType.STUDENT]
        self.assertTrue(0.6 < len(students) / len(rows) < 0.8)
        self.assertEqual({r["member_type"] for r in rows}, set(MemberType.values))
        leaders = sum(r["is_leader"] for r in rows)
        self.assertTrue(0.005 < leaders / len(rows) < 0.04)
        self.assertTrue(all(r["college"] and r["branch"] for r in students))
        self.assertTrue(all(not r["college"] for r in rows if r["member_type"] != MemberType.STUDENT))
        self.assertTrue(all(13 <= r["age"] <= 100 for r in rows))
        self.assertTrue(all(len(r["skills"]) <= 3 for r in rows))


class SeedMembersTests(TestCase):
    def setUp(self):
        # The throw-away TEST database is the runner's "default" alias, so the one allowed alias is pointed at it.
        patcher = mock.patch.object(seed, "LOADTEST_ALIAS", ALIAS)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_creates_valid_members_with_sequential_jaago_ids(self):
        result = seed.seed_members(ALIAS, 10)
        self.assertEqual((result.created, result.already_present), (10, 0))
        self.assertEqual(seeded_users().count(), 10)
        profiles = MemberProfile.objects.order_by("jaago_id")
        self.assertEqual(
            [p.jaago_id for p in profiles], [f"JG-{year()}-{n:04d}" for n in range(1, 11)]
        )
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 10)
        for profile in profiles:
            profile.full_clean()  # every model validator, incl. regexes and uniqueness
            self.assertEqual(profile.name_search, profile.name.lower())
            self.assertEqual(profile.user.role, Role.MEMBER)
            self.assertFalse(profile.user.has_usable_password())

    def test_everything_is_unique(self):
        seed.seed_members(ALIAS, 300, batch_size=64)
        self.assertEqual(MemberProfile.objects.count(), 300)
        for column in ("jaago_id", "reg_no", "user__email"):
            values = list(MemberProfile.objects.values_list(column, flat=True))
            self.assertEqual(len(set(values)), 300, column)

    def test_rerun_creates_nothing_and_changes_nothing(self):
        seed.seed_members(ALIAS, 10)
        before = list(MemberProfile.objects.order_by("id").values_list("jaago_id", "reg_no", "user__email"))
        again = seed.seed_members(ALIAS, 10)
        self.assertEqual((again.created, again.already_present), (0, 10))
        self.assertEqual(
            before, list(MemberProfile.objects.order_by("id").values_list("jaago_id", "reg_no", "user__email"))
        )
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 10)

    def test_a_larger_rerun_only_adds_the_missing_members(self):
        seed.seed_members(ALIAS, 10)
        result = seed.seed_members(ALIAS, 15)
        self.assertEqual((result.created, result.already_present), (5, 10))
        self.assertEqual(MemberProfile.objects.count(), 15)
        self.assertEqual(MemberProfile.objects.get(user__email=seed.email_for(15)).jaago_id, f"JG-{year()}-0015")
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 15)

    def test_continues_after_the_existing_sequence_and_never_reuses_an_id(self):
        make_member("real@example.com")  # a real member takes JG-<year>-0001 through the normal path
        before = JaagoIdSequence.objects.get(year=year()).last_number
        self.assertEqual(before, 1)
        seed.seed_members(ALIAS, 5)
        ids = list(MemberProfile.objects.values_list("jaago_id", flat=True))
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(
            sorted(MemberProfile.objects.filter(user__email__endswith="@loadtest.invalid").values_list("jaago_id", flat=True)),
            [f"JG-{year()}-{n:04d}" for n in range(2, 7)],
        )
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 6)

    def test_the_normal_id_generator_still_works_afterwards(self):
        seed.seed_members(ALIAS, 3)
        user = make_member("after@example.com", reg_no="2301010077")
        self.assertEqual(user.member_profile.jaago_id, f"JG-{year()}-0004")

    def test_dry_run_writes_nothing_and_reports_the_plan(self):
        JaagoIdSequence.objects.create(year=year(), last_number=40)
        result = seed.seed_members(ALIAS, 25, dry_run=True)
        self.assertTrue(result.dry_run)
        self.assertEqual((result.to_create, result.created), (25, 0))
        self.assertEqual(result.id_range(), f"JG-{year()}-0041 to JG-{year()}-0065")
        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(MemberProfile.objects.count(), 0)
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 40)

    def test_dry_run_does_not_even_create_the_sequence_row(self):
        seed.seed_members(ALIAS, 5, dry_run=True)
        self.assertFalse(JaagoIdSequence.objects.exists())

    def test_a_failure_part_way_rolls_everything_back(self):
        JaagoIdSequence.objects.create(year=year(), last_number=7)
        real = seed._insert_chunk
        calls = []

        def fail_on_second(*args, **kwargs):
            calls.append(1)
            if len(calls) == 2:
                raise RuntimeError("boom")
            return real(*args, **kwargs)

        with mock.patch.object(seed, "_insert_chunk", side_effect=fail_on_second):
            with self.assertRaises(RuntimeError):
                seed.seed_members(ALIAS, 5, batch_size=2)
        self.assertEqual(len(calls), 2)  # the first chunk really was written, then undone
        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(MemberProfile.objects.count(), 0)
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 7)
        # and a clean rerun then works from the untouched sequence
        seed.seed_members(ALIAS, 5)
        self.assertEqual(MemberProfile.objects.order_by("jaago_id").first().jaago_id, f"JG-{year()}-0008")

    def test_a_clash_with_a_real_registration_number_is_refused_without_writing(self):
        make_member("real@example.com", reg_no=seed.reg_no_for(3))
        with self.assertRaises(CommandError):
            seed.seed_members(ALIAS, 5)
        self.assertEqual(seeded_users().count(), 0)
        self.assertEqual(JaagoIdSequence.objects.get(year=year()).last_number, 1)

    def test_a_seed_user_without_a_profile_is_refused(self):
        User.objects.create_user(seed.email_for(2))
        with self.assertRaises(CommandError):
            seed.seed_members(ALIAS, 5)
        self.assertEqual(MemberProfile.objects.count(), 0)

    def test_count_and_batch_size_are_bounded(self):
        for bad in (0, -1, seed.MAX_COUNT + 1):
            with self.subTest(count=bad), self.assertRaises(CommandError):
                seed.seed_members(ALIAS, bad)
        for bad in (0, -1, seed.MAX_BATCH_SIZE + 1, 10**9):
            with self.subTest(batch_size=bad), self.assertRaises(CommandError):
                seed.seed_members(ALIAS, 3, batch_size=bad)
        seed.seed_members(ALIAS, 3, batch_size=seed.MAX_BATCH_SIZE, dry_run=True)  # the maximum itself is allowed
        self.assertEqual(User.objects.count(), 0)


class AliasGuardTests(TestCase):
    """seed_members() itself refuses every alias except the load-test one, before any query (no patching here)."""

    def test_the_default_alias_is_refused_without_a_single_query(self):
        for kwargs in ({}, {"dry_run": True}):
            with self.subTest(**kwargs), self.assertNumQueries(0), self.assertRaises(seed.UnsafeTarget):
                seed.seed_members("default", 5, **kwargs)
        self.assertEqual(User.objects.count(), 0)
        self.assertFalse(JaagoIdSequence.objects.exists())

    def test_other_aliases_are_refused_without_a_single_query(self):
        for alias in ("direct", "replica", "", "LOADTEST", "loadtest ", "other"):
            with self.subTest(alias=alias), self.assertNumQueries(0), self.assertRaises(seed.UnsafeTarget):
                seed.seed_members(alias, 5)

    def test_the_alias_is_checked_before_count_and_batch_size(self):
        with self.assertRaises(seed.UnsafeTarget):
            seed.seed_members("default", 0, batch_size=0)

    def test_the_load_test_alias_is_the_only_one_accepted(self):
        with mock.patch.object(seed, "LOADTEST_ALIAS", ALIAS):
            self.assertEqual(seed.seed_members(ALIAS, 2).created, 2)


class SafetyGuardTests(SimpleTestCase):
    def test_a_proper_loadtest_database_is_accepted(self):
        self.assertEqual(seed.check_target({"default": OTHER, "loadtest": GOOD}, "config.settings_dev"), GOOD)

    def test_refuses_when_no_loadtest_database_is_configured(self):
        with self.assertRaisesMessage(seed.UnsafeTarget, "LOADTEST_DATABASE_URL"):
            seed.check_target({"default": OTHER}, "config.settings_dev")

    def test_refuses_production_settings(self):
        with self.assertRaisesMessage(seed.UnsafeTarget, "production"):
            seed.check_target({"default": OTHER, "loadtest": GOOD}, "config.settings_prod")

    def test_refuses_sqlite(self):
        sqlite = {"ENGINE": "django.db.backends.sqlite3", "NAME": "/tmp/loadtest.sqlite3"}
        with self.assertRaisesMessage(seed.UnsafeTarget, "PostgreSQL"):
            seed.check_target({"default": OTHER, "loadtest": sqlite}, "config.settings_dev")

    def test_refuses_a_name_without_loadtest(self):
        for name in ("soajaago", "soajaago_staging", "prod"):
            with self.subTest(name=name), self.assertRaises(seed.UnsafeTarget):
                seed.check_target({"default": OTHER, "loadtest": {**GOOD, "NAME": name}}, "config.settings_dev")

    def test_accepts_loadtest_spelled_in_other_ways(self):
        for name in ("load_test", "app-LoadTest-1", "loadtest"):
            with self.subTest(name=name):
                seed.check_target({"default": OTHER, "loadtest": {**GOOD, "NAME": name}}, "config.settings_dev")

    def test_refuses_the_same_name_as_default_or_direct(self):
        same = {**GOOD}
        for other_alias in ("default", "direct"):
            with self.subTest(alias=other_alias), self.assertRaises(seed.UnsafeTarget):
                seed.check_target({"default": OTHER, other_alias: same, "loadtest": GOOD}, "config.settings_dev")

    def test_confirmation_must_repeat_the_database_name(self):
        for wrong in (None, "", "soajaago", "yes", "SOAJAAGO_LOADTEST"):
            with self.subTest(value=wrong), self.assertRaises(seed.UnsafeTarget):
                seed.check_confirmation(GOOD, wrong)
        seed.check_confirmation(GOOD, "soajaago_loadtest")

    def test_the_default_alias_can_never_be_the_target(self):
        self.assertEqual(seed.LOADTEST_ALIAS, "loadtest")


def fake_connection(vendor="postgresql", database="soajaago_loadtest", tables=None, error=None):
    conn = mock.MagicMock()
    conn.vendor = vendor
    conn.cursor.return_value.__enter__.return_value.fetchone.return_value = (database,)
    conn.introspection.table_names.return_value = list(seed.REQUIRED_TABLES if tables is None else tables)
    if error:
        conn.ensure_connection.side_effect = error
    return conn


class VerifyConnectionTests(SimpleTestCase):
    def test_a_good_connection_passes(self):
        seed.verify_connection(fake_connection(), "soajaago_loadtest")

    def test_non_postgres_is_refused(self):
        with self.assertRaises(seed.UnsafeTarget):
            seed.verify_connection(fake_connection(vendor="sqlite"), "soajaago_loadtest")

    def test_wrong_database_is_refused(self):
        with self.assertRaises(seed.UnsafeTarget):
            seed.verify_connection(fake_connection(database="soajaago"), "soajaago_loadtest")

    def test_unmigrated_database_is_refused(self):
        with self.assertRaisesMessage(seed.UnsafeTarget, "not migrated"):
            seed.verify_connection(fake_connection(tables=["accounts_user"]), "soajaago_loadtest")

    def test_connection_failure_is_refused_and_leaks_no_details(self):
        conn = fake_connection(error=RuntimeError("password=hunter2 host=db.internal"))
        with self.assertRaises(seed.UnsafeTarget) as caught:
            seed.verify_connection(conn, "soajaago_loadtest")
        self.assertNotIn("hunter2", str(caught.exception))
        self.assertNotIn("db.internal", str(caught.exception))


class CommandTests(TestCase):
    def run_command(self, *args, patched=True):
        out = io.StringIO()
        if not patched:
            call_command("seed_loadtest_members", *args, stdout=out)
            return out.getvalue()
        with mock.patch.object(seed, "LOADTEST_ALIAS", ALIAS), \
                mock.patch.object(seed, "check_target", return_value={"NAME": "soajaago_loadtest"}), \
                mock.patch.object(seed, "verify_connection") as verify:
            call_command("seed_loadtest_members", *args, stdout=out)
        self.verify = verify
        return out.getvalue()

    def test_unconfigured_environment_is_refused_and_writes_nothing(self):
        with self.assertRaises(seed.UnsafeTarget):
            self.run_command("--count", "5", "--confirm-database", "soajaago_loadtest", patched=False)
        self.assertEqual(User.objects.count(), 0)

    def test_a_real_run_without_confirmation_is_refused(self):
        with self.assertRaises(seed.UnsafeTarget):
            self.run_command("--count", "5")
        with self.assertRaises(seed.UnsafeTarget):
            self.run_command("--count", "5", "--confirm-database", "wrong-name")
        self.assertEqual(User.objects.count(), 0)

    def test_dry_run_needs_no_confirmation_and_writes_nothing(self):
        output = self.run_command("--count", "5", "--dry-run")
        self.assertIn("dry run", output)
        self.assertIn("Would create: 5", output)
        self.assertEqual(User.objects.count(), 0)
        self.verify.assert_called_once()  # the connection is verified even for a dry run

    def test_a_confirmed_run_creates_members_and_verifies_the_connection_first(self):
        output = self.run_command("--count", "5", "--confirm-database", "soajaago_loadtest")
        self.assertIn("Created: 5", output)
        self.assertEqual(MemberProfile.objects.count(), 5)
        self.verify.assert_called_once()

    def test_rerunning_the_command_reports_no_new_members(self):
        args = ("--count", "5", "--confirm-database", "soajaago_loadtest")
        self.run_command(*args)
        output = self.run_command(*args)
        self.assertIn("Created: 0", output)
        self.assertIn("already present: 5", output)
        self.assertEqual(MemberProfile.objects.count(), 5)

    def test_an_unsafe_verified_connection_stops_before_any_insert(self):
        with mock.patch.object(seed, "LOADTEST_ALIAS", ALIAS), \
                mock.patch.object(seed, "check_target", return_value={"NAME": "soajaago_loadtest"}), \
                mock.patch.object(seed, "verify_connection", side_effect=seed.UnsafeTarget("no")):
            with self.assertRaises(seed.UnsafeTarget):
                call_command("seed_loadtest_members", "--count", "5", "--confirm-database", "soajaago_loadtest")
        self.assertEqual(User.objects.count(), 0)

    def test_output_contains_no_secrets_or_tokens(self):
        output = self.run_command("--count", "3", "--confirm-database", "soajaago_loadtest")
        self.assertIsNone(re.search(r"(?i)token|password|secret|eyJ", output))

    def test_invalid_batch_sizes_are_rejected_while_parsing_before_any_check(self):
        for bad in ("0", "-1", "5001", "1000000", "abc", "2.5"):
            with self.subTest(value=bad):
                with mock.patch.object(seed, "check_target") as guard, \
                        mock.patch.object(seed, "verify_connection") as verify:
                    with self.assertRaises(CommandError):
                        call_command("seed_loadtest_members", "--count", "5", "--batch-size", bad,
                                     "--confirm-database", "soajaago_loadtest")
                guard.assert_not_called()
                verify.assert_not_called()
        self.assertEqual(User.objects.count(), 0)

    def test_the_maximum_and_minimum_batch_sizes_are_accepted(self):
        for good in ("1", "5000"):
            self.run_command("--count", "3", "--batch-size", good, "--dry-run")

    def test_count_is_required(self):
        with self.assertRaises(CommandError):
            call_command("seed_loadtest_members")
