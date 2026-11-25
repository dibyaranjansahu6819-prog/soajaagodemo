"""Task 1.12: mint_loadtest_tokens (apps/accounts/loadtest_tokens.py).

The key safeguard is proven with TWO real databases: besides the runner's "default" test database, this module
registers a second throw-away in-memory SQLite database, "lt_test", and stands in for the load-test alias. The
tests then show that users are read from it, every token row is written to it, and the default database receives
no query at all. No real database is touched.
"""
import io
import json
import os
import tempfile
from pathlib import Path
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connections, router, transaction
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.accounts import loadtest_seed as seed
from apps.accounts import loadtest_tokens as tokens
from apps.accounts.models import MemberProfile, User

from .helpers import make_member

from .second_db import LT


class TokenMintingTests(TestCase):
    databases = {"default", LT}

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        for patcher in (
            mock.patch.object(seed, "LOADTEST_ALIAS", LT),
            mock.patch.object(tokens, "token_dir", return_value=Path(self.folder.name)),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        seed.seed_members(LT, 5)
        self.path = tokens.output_path("tokens.json")

    def mint(self, users=3, **kwargs):
        return tokens.mint_tokens(LT, users, database_name="jaago_loadtest", path=self.path, **kwargs)

    # ------------------------------------------------------------- the database safeguard
    def test_the_second_database_really_is_separate(self):
        self.assertEqual(User.objects.using(LT).count(), 5)
        self.assertEqual(User.objects.using("default").count(), 0)

    def test_users_are_read_from_and_token_rows_written_to_the_loadtest_database_only(self):
        with CaptureQueriesContext(connections["default"]) as default_queries:
            result = self.mint(3)
        self.assertEqual(len(default_queries), 0, [q["sql"] for q in default_queries])  # not a single query
        self.assertEqual(result.minted, 3)
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 3)
        self.assertEqual(OutstandingToken.objects.using("default").count(), 0)

    def test_without_the_pin_simplejwt_would_have_used_the_default_database(self):
        """Documents WHY pinned_database exists: this is what issue_tokens does on its own."""
        from apps.accounts.sessions import issue_tokens

        user = User.objects.using(LT).first()
        savepoint = transaction.savepoint(using="default")
        try:
            with CaptureQueriesContext(connections["default"]) as default_queries:
                issue_tokens(user)
            self.assertGreater(len(default_queries), 0)  # the stray write went to the NORMAL database
            self.assertEqual(OutstandingToken.objects.using("default").count(), 1)
        finally:
            transaction.savepoint_rollback(savepoint, using="default")  # undo the stray row (it has no user there)
        self.assertEqual(OutstandingToken.objects.using("default").count(), 0)

    def test_routing_is_restored_after_the_command_and_after_a_failure(self):
        before = router.routers
        self.mint(2)
        self.assertEqual(router.db_for_write(User), "default")
        self.assertIs(router.routers, before)
        with self.assertRaises(CommandError):
            self.mint(99)  # members that were never seeded
        self.assertEqual(router.db_for_write(User), "default")
        self.assertIs(router.routers, before)

    def test_every_query_inside_the_pin_goes_to_the_alias(self):
        with tokens.pinned_database(LT):
            self.assertEqual(User.objects.count(), 5)  # no .using(): still the pinned database
            self.assertEqual(router.db_for_read(OutstandingToken), LT)
            self.assertEqual(router.db_for_write(OutstandingToken), LT)
        self.assertEqual(User.objects.count(), 0)  # back to default

    def test_only_the_loadtest_alias_is_accepted(self):
        for alias in ("default", "direct", "other"):
            with self.subTest(alias=alias), self.assertRaises(seed.UnsafeTarget):
                tokens.mint_tokens(alias, 1, database_name="x", path=self.path)
        self.assertFalse(self.path.exists())

    # ------------------------------------------------------------- the tokens themselves
    def test_the_file_holds_valid_member_tokens_for_the_seeded_members(self):
        self.mint(3)
        data = json.loads(self.path.read_text(encoding="utf-8"))
        self.assertEqual((data["version"], data["database"]), (1, "jaago_loadtest"))
        self.assertEqual(data["population"], 5)
        wanted = tokens.spread_indexes(3, 5)  # spread over the population, not simply 1, 2, 3
        self.assertEqual(wanted, [1, 2, 4])
        self.assertEqual([u["number"] for u in data["users"]], wanted)
        self.assertEqual([u["email"] for u in data["users"]], [seed.email_for(i) for i in wanted])
        for item in data["users"]:
            profile = MemberProfile.objects.using(LT).get(user__email=item["email"])
            self.assertEqual((item["userId"], item["profileId"]), (profile.user_id, profile.pk))
            access = AccessToken(item["access"])  # signature and expiry are checked
            self.assertEqual(access["realm"], "member")
            self.assertEqual(str(access["user_id"]), str(profile.user_id))
            refresh = RefreshToken(item["refresh"])
            self.assertEqual(refresh["realm"], "member")
            self.assertTrue(OutstandingToken.objects.using(LT).filter(jti=refresh["jti"]).exists())

    def test_the_token_file_is_accepted_by_the_load_test_loader(self):
        from load_tests import safety

        self.mint(3)
        accounts = safety.load_token_file(self.path)
        self.assertEqual(len(accounts), 3)

    def test_no_member_is_created_or_changed(self):
        before = list(MemberProfile.objects.using(LT).order_by("id").values_list("jaago_id", "reg_no", "area"))
        self.mint(5)
        self.assertEqual(before, list(MemberProfile.objects.using(LT).order_by("id").values_list("jaago_id", "reg_no", "area")))
        self.assertEqual(User.objects.using(LT).count(), 5)

    # ------------------------------------------------------------- failure and rerun behaviour
    def test_missing_seeded_members_fail_cleanly(self):
        with self.assertRaisesMessage(CommandError, "Seeded member 6"):
            self.mint(3, population=8)  # numbers 1, 3, 6: the sixth was never seeded
        self.assertFalse(self.path.exists())
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 0)

    def test_asking_for_more_members_than_exist_is_refused(self):
        with self.assertRaisesMessage(CommandError, "more than the 5 seeded members"):
            self.mint(6)
        self.assertFalse(self.path.exists())

    # ------------------------------------------------------------- selection is spread over all seeded members
    def test_the_selection_reaches_the_whole_population_not_only_the_first_members(self):
        seed.seed_members(LT, 40)  # 40 seeded members in total
        result = self.mint(10)
        self.assertEqual((result.population, result.first_number, result.last_number), (40, 1, 37))
        numbers = [u["number"] for u in json.loads(self.path.read_text(encoding="utf-8"))["users"]]
        self.assertEqual(numbers, [1, 5, 9, 13, 17, 21, 25, 29, 33, 37])
        self.assertGreater(max(numbers), 10)  # not just members 1..10

    def test_an_explicit_population_is_honoured(self):
        seed.seed_members(LT, 20)
        self.assertEqual(self.mint(4, population=20).last_number, 16)
        self.assertEqual(self.mint(4, population=8, overwrite=True).last_number, 7)

    def test_the_whole_population_can_be_selected(self):
        self.mint(5)
        numbers = [u["number"] for u in json.loads(self.path.read_text(encoding="utf-8"))["users"]]
        self.assertEqual(numbers, [1, 2, 3, 4, 5])

    def test_an_inactive_member_is_refused(self):
        User.objects.using(LT).filter(email=seed.email_for(2)).update(is_active=False)
        with self.assertRaises(CommandError):
            self.mint(3)
        self.assertFalse(self.path.exists())

    def test_a_failed_file_write_rolls_the_token_rows_back(self):
        with mock.patch.object(tokens, "_write_private", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                self.mint(3)
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 0)
        self.assertFalse(self.path.exists())

    def test_an_existing_file_is_not_replaced_without_overwrite(self):
        self.mint(2)
        first = self.path.read_text(encoding="utf-8")
        with self.assertRaises(CommandError):
            self.mint(2)
        self.assertEqual(first, self.path.read_text(encoding="utf-8"))
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 2)
        self.mint(2, overwrite=True)
        self.assertNotEqual(first, self.path.read_text(encoding="utf-8"))

    def test_dry_run_writes_no_file_and_no_token_rows(self):
        result = self.mint(3, dry_run=True)
        self.assertTrue(result.dry_run)
        self.assertEqual((result.members_found, result.minted), (3, 0))
        self.assertFalse(self.path.exists())
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 0)

    def test_the_count_is_bounded(self):
        for bad in (0, -1, tokens.MAX_USERS + 1):
            with self.subTest(users=bad), self.assertRaises(CommandError):
                self.mint(bad)

    def test_the_file_is_owner_only_where_supported(self):
        if os.name == "nt":
            self.skipTest("POSIX permissions are not enforced on Windows")
        self.mint(1)
        self.assertEqual(self.path.stat().st_mode & 0o077, 0)


class SpreadIndexesTests(TestCase):
    def test_properties_hold_for_many_sizes(self):
        for population in (1, 2, 5, 17, 100, 1000, 100_000):
            for count in {c for c in (1, 2, 3, population // 2, population) if 1 <= c <= population}:
                with self.subTest(count=count, population=population):
                    picked = tokens.spread_indexes(count, population)
                    self.assertEqual(len(picked), count)
                    self.assertEqual(picked, sorted(set(picked)))  # strictly increasing, no repeats
                    self.assertEqual(picked[0], 1)
                    self.assertTrue(1 <= picked[-1] <= population)
                    self.assertEqual(picked, tokens.spread_indexes(count, population))  # deterministic

    def test_a_3000_member_selection_covers_a_100000_population(self):
        picked = tokens.spread_indexes(3000, 100_000)
        self.assertGreater(picked[-1], 99_000)
        gaps = {b - a for a, b in zip(picked, picked[1:])}
        self.assertTrue(gaps <= {33, 34})  # evenly spaced

    def test_impossible_selections_are_refused(self):
        for count, population in ((0, 5), (6, 5), (-1, 5), (1, 0)):
            with self.subTest(count=count, population=population), self.assertRaises(CommandError):
                tokens.spread_indexes(count, population)


class OutputPathTests(TestCase):
    def test_only_plain_json_file_names_inside_the_token_folder_are_allowed(self):
        folder = tokens.token_dir()
        self.assertEqual(tokens.output_path("a.json").parent, folder)
        self.assertEqual(folder.parts[-2:], ("load_tests", "tokens"))
        for bad in ("", "../x.json", "a/b.json", "a\\b.json", "/etc/x.json", "x.txt", ".json", "x.json ", None):
            with self.subTest(name=bad), self.assertRaises(CommandError):
                tokens.output_path(bad)


class CommandTests(TestCase):
    databases = {"default", LT}

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        for patcher in (
            mock.patch.object(seed, "LOADTEST_ALIAS", LT),
            mock.patch.object(tokens, "token_dir", return_value=Path(self.folder.name)),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        seed.seed_members(LT, 4)

    def run_command(self, *args, guard=True):
        out = io.StringIO()
        if not guard:
            call_command("mint_loadtest_tokens", *args, stdout=out)
            return out.getvalue()
        with mock.patch.object(seed, "check_target", return_value={"NAME": "jaago_loadtest"}), \
                mock.patch.object(seed, "verify_connection") as verify:
            call_command("mint_loadtest_tokens", *args, stdout=out)
        self.verify = verify
        return out.getvalue()

    def test_an_unconfigured_environment_is_refused(self):
        with self.assertRaises(seed.UnsafeTarget):
            self.run_command("--users", "2", "--confirm-database", "jaago_loadtest", guard=False)
        self.assertEqual(os.listdir(self.folder.name), [])

    def test_confirmation_is_required_for_a_real_run(self):
        for args in (("--users", "2"), ("--users", "2", "--confirm-database", "wrong")):
            with self.subTest(args=args), self.assertRaises(seed.UnsafeTarget):
                self.run_command(*args)
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 0)

    def test_dry_run_needs_no_confirmation_but_still_verifies_the_connection(self):
        output = self.run_command("--users", "2", "--dry-run")
        self.assertIn("dry run", output)
        self.verify.assert_called_once()
        self.assertEqual(os.listdir(self.folder.name), [])

    def test_a_confirmed_run_writes_the_file_and_never_prints_a_token(self):
        output = self.run_command("--users", "3", "--confirm-database", "jaago_loadtest")
        self.assertIn("Token file written for 3 members", output)
        self.verify.assert_called_once()
        data = json.loads((Path(self.folder.name) / tokens.DEFAULT_FILE_NAME).read_text(encoding="utf-8"))
        for item in data["users"]:
            self.assertNotIn(item["access"], output)
            self.assertNotIn(item["refresh"], output)
        self.assertNotIn("eyJ", output)  # no JWT of any kind

    def test_a_failed_connection_check_stops_before_any_token_is_made(self):
        with mock.patch.object(seed, "check_target", return_value={"NAME": "jaago_loadtest"}), \
                mock.patch.object(seed, "verify_connection", side_effect=seed.UnsafeTarget("no")):
            with self.assertRaises(seed.UnsafeTarget):
                call_command("mint_loadtest_tokens", "--users", "2", "--confirm-database", "jaago_loadtest")
        self.assertEqual(OutstandingToken.objects.using(LT).count(), 0)

    def test_the_command_reports_the_spread_and_accepts_a_population(self):
        seed.seed_members(LT, 12)
        output = self.run_command("--users", "3", "--population", "12", "--confirm-database", "jaago_loadtest")
        self.assertIn("numbers 1 to 9, spread over 12 seeded members", output)

    def test_arguments_are_validated_while_parsing(self):
        for bad in ("0", "-1", "5001", "abc"):
            with self.subTest(users=bad), self.assertRaises(CommandError):
                self.run_command("--users", bad)
        for bad in ("0", "-5", "200001", "x"):
            with self.subTest(population=bad), self.assertRaises(CommandError):
                self.run_command("--users", "2", "--population", bad)
        with self.assertRaises(CommandError):
            self.run_command("--users", "2", "--output-name", "../evil.json", "--confirm-database", "jaago_loadtest")
        with self.assertRaises(CommandError):
            call_command("mint_loadtest_tokens")

    def test_real_members_in_the_default_database_are_never_used(self):
        make_member("real@example.com")  # lives in the default database
        self.run_command("--users", "2", "--confirm-database", "jaago_loadtest")
        data = json.loads((Path(self.folder.name) / tokens.DEFAULT_FILE_NAME).read_text(encoding="utf-8"))
        self.assertTrue(all(u["email"].endswith("@loadtest.invalid") for u in data["users"]))
        self.assertEqual(OutstandingToken.objects.using("default").count(), 0)
