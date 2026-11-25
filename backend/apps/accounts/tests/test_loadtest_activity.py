"""Task 1.12: seed_loadtest_activity (apps/accounts/loadtest_activity.py): synthetic notifications and a valid trust
chain for the selected load-test members. Runs on the throw-away "lt_test" database (see second_db.py); the default
database must receive no query at all."""
import io
import re
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connections
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext

from apps.accounts import loadtest_activity as activity
from apps.accounts import loadtest_seed as seed
from apps.accounts import loadtest_tokens as tokens
from apps.accounts import trust
from apps.accounts.models import MemberProfile, Role, TrustRecord, User
from apps.notifications.models import Notification

from .second_db import LT


class PlanTests(SimpleTestCase):
    def test_notice_counts_are_deterministic_and_varied(self):
        counts = [activity.notice_count(n) for n in range(1, 400)]
        self.assertEqual(counts, [activity.notice_count(n) for n in range(1, 400)])
        self.assertEqual(set(counts), set(activity.NOTICE_COUNTS))

    def test_trust_plan(self):
        self.assertEqual(activity.trust_plan(10, 0, 5), ([], 0))
        positions, founders = activity.trust_plan(100, 20, 10)
        self.assertEqual((len(positions), founders), (20, 10))
        self.assertEqual(positions, sorted(set(positions)))
        self.assertTrue(all(0 <= p < 100 for p in positions))
        self.assertEqual(activity.trust_plan(10, 100, 50), (list(range(10)), 10))  # founders never exceed trusted
        self.assertEqual(activity.trust_plan(4, 25, 0)[1], 1)  # at least one founder

    def test_vouchers_always_come_earlier_in_the_list(self):
        for founders in (1, 3, 10):
            for k in range(founders, 200):
                parent = activity._voucher_position(k, founders)
                self.assertTrue(0 <= parent < k)
            self.assertTrue(all(activity._voucher_position(k, founders) is None for k in range(founders)))


class ActivityTests(TestCase):
    databases = {"default", LT}

    def setUp(self):
        patcher = mock.patch.object(seed, "LOADTEST_ALIAS", LT)
        patcher.start()
        self.addCleanup(patcher.stop)
        seed.seed_members(LT, 40)

    def run_activity(self, users=10, **kwargs):
        kwargs.setdefault("population", 40)
        return activity.seed_activity(LT, users, database_name="jaago_loadtest", **kwargs)

    def selected(self, users=10, population=40):
        return [seed.email_for(i) for i in tokens.spread_indexes(users, population)]

    def trusted_users(self):
        return list(User.objects.using(LT).filter(member_profile__trust_record__isnull=False))

    # ------------------------------------------------------------- safeguards
    def test_nothing_reaches_the_default_database(self):
        with CaptureQueriesContext(connections["default"]) as default_queries:
            self.run_activity(10)
        self.assertEqual(len(default_queries), 0, [q["sql"] for q in default_queries])
        self.assertEqual(Notification.objects.using("default").count(), 0)
        self.assertEqual(TrustRecord.objects.using("default").count(), 0)

    def test_only_the_loadtest_alias_is_accepted(self):
        for alias in ("default", "direct", "other"):
            with self.subTest(alias=alias), self.assertNumQueries(0), self.assertRaises(seed.UnsafeTarget):
                activity.seed_activity(alias, 5, database_name="x")

    def test_no_member_is_created_and_only_selected_members_get_data(self):
        before = User.objects.using(LT).count()
        self.run_activity(10)
        self.assertEqual(User.objects.using(LT).filter(role=Role.MEMBER).count(), 40)
        self.assertEqual(User.objects.using(LT).count(), before + 1)  # only the inert root admin was added
        selected = set(self.selected(10))
        with_notifications = set(
            Notification.objects.using(LT).values_list("member__user__email", flat=True)
        )
        self.assertTrue(with_notifications <= selected)
        trusted_emails = {u.email for u in self.trusted_users()}
        self.assertTrue(trusted_emails <= selected)

    # ------------------------------------------------------------- notifications
    def test_notifications_follow_the_plan_with_a_read_unread_mix(self):
        result = self.run_activity(20)
        total = 0
        for number in tokens.spread_indexes(20, 40):
            expected = activity.notice_count(number)
            rows = list(Notification.objects.using(LT).filter(member__user__email=seed.email_for(number)).order_by("id"))
            self.assertEqual(len(rows), expected, number)
            total += expected
            for position, row in enumerate(rows, start=1):
                self.assertTrue(row.title.startswith(activity.TITLE_PREFIX))
                self.assertLessEqual(len(row.title), 120)
                self.assertLessEqual(len(row.body), 500)
                self.assertEqual(row.read_at is not None, position <= int(expected * 0.6))  # older ones are read
        self.assertEqual(result.notifications_created, total)
        self.assertGreater(Notification.objects.using(LT).filter(read_at__isnull=True).count(), 0)
        self.assertGreater(Notification.objects.using(LT).filter(read_at__isnull=False).count(), 0)

    # ------------------------------------------------------------- trust chain
    def test_the_trust_chain_is_valid_and_ends_at_the_inert_root_admin(self):
        result = self.run_activity(20, trusted_percent=50, founders=2)
        self.assertEqual((result.trusted_total, result.founders, result.trust_records_created), (10, 2, 10))
        self.assertTrue(result.root_admin_created)
        root = User.objects.using(LT).get(email=activity.ROOT_EMAIL)
        self.assertEqual((root.role, root.team, root.is_active), (Role.MAIN_ADMIN, None, True))
        self.assertFalse(root.has_usable_password())  # nobody can sign in as it
        with tokens.pinned_database(LT):
            for user in self.trusted_users():
                self.assertTrue(trust.is_trusted(user), user.email)  # the real chain walk reaches a main admin
                chain = trust.chain_for(user.member_profile)
                self.assertIs(chain[-1] is not None, True)
            untrusted = [e for e in self.selected(20) if e not in {u.email for u in self.trusted_users()}]
            self.assertEqual(len(untrusted), 10)
            for email in untrusted:
                self.assertFalse(trust.is_trusted(User.objects.get(email=email)))

    def test_chains_are_several_links_long(self):
        result = self.run_activity(40, trusted_percent=50, founders=2)  # 20 trusted, 2 founders
        self.assertGreaterEqual(result.max_depth, 3)
        records = {r.member.user_id: r for r in TrustRecord.objects.using(LT).select_related("member", "vouched_by")}
        founders = [r for r in records.values() if r.vouched_by.email == activity.ROOT_EMAIL]
        self.assertEqual(len(founders), 2)
        for record in records.values():  # every other record is vouched by an earlier, trusted member
            if record.vouched_by.email != activity.ROOT_EMAIL:
                self.assertIn(record.vouched_by_id, records)
                self.assertLess(records[record.vouched_by_id].id, record.id)

    def test_zero_percent_creates_no_trust_records_and_no_admin(self):
        result = self.run_activity(10, trusted_percent=0)
        self.assertEqual((result.trusted_total, result.trust_records_created, result.root_admin_created), (0, 0, False))
        self.assertFalse(User.objects.using(LT).filter(email=activity.ROOT_EMAIL).exists())
        self.assertGreater(Notification.objects.using(LT).count(), 0)

    def test_all_trust_records_pass_the_models_own_validation(self):
        self.run_activity(20, trusted_percent=40, founders=3)
        with tokens.pinned_database(LT):
            for record in TrustRecord.objects.using(LT).select_related("member", "vouched_by"):
                record.full_clean()
                self.assertTrue(record.note.strip())

    # ------------------------------------------------------------- reruns, dry run, failures
    def test_rerun_creates_nothing_and_changes_nothing(self):
        first = self.run_activity(20, trusted_percent=50)
        counts = (Notification.objects.using(LT).count(), TrustRecord.objects.using(LT).count(), User.objects.using(LT).count())
        again = self.run_activity(20, trusted_percent=50)
        self.assertEqual((again.notifications_created, again.trust_records_created, again.root_admin_created), (0, 0, False))
        self.assertEqual(
            counts, (Notification.objects.using(LT).count(), TrustRecord.objects.using(LT).count(), User.objects.using(LT).count())
        )
        self.assertGreater(first.notifications_created, 0)

    def test_a_larger_selection_only_adds_the_missing_data(self):
        self.run_activity(10, trusted_percent=50)
        records_before = set(TrustRecord.objects.using(LT).values_list("pk", flat=True))
        self.run_activity(20, trusted_percent=50)
        self.assertTrue(records_before <= set(TrustRecord.objects.using(LT).values_list("pk", flat=True)))
        with tokens.pinned_database(LT):
            for user in self.trusted_users():
                self.assertTrue(trust.is_trusted(user))

    def test_dry_run_writes_nothing_but_reports_the_plan(self):
        result = self.run_activity(20, trusted_percent=50, dry_run=True)
        self.assertTrue(result.dry_run)
        self.assertGreater(result.notifications_created, 0)
        self.assertEqual((result.trusted_total, result.trust_records_created, result.root_admin_created), (10, 10, True))
        self.assertEqual(Notification.objects.using(LT).count(), 0)
        self.assertEqual(TrustRecord.objects.using(LT).count(), 0)
        self.assertFalse(User.objects.using(LT).filter(email=activity.ROOT_EMAIL).exists())

    def test_a_failure_part_way_rolls_everything_back(self):
        with mock.patch("apps.accounts.models.TrustRecordQuerySet.bulk_create", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.run_activity(20, trusted_percent=50)
        self.assertEqual(Notification.objects.using(LT).count(), 0)  # written before the failure, then undone
        self.assertEqual(TrustRecord.objects.using(LT).count(), 0)
        self.assertFalse(User.objects.using(LT).filter(email=activity.ROOT_EMAIL).exists())

    def test_a_damaged_root_admin_account_is_refused(self):
        with tokens.pinned_database(LT):
            User.objects.create_superuser(activity.ROOT_EMAIL, "a-real-password-1")  # usable password: not inert
        with self.assertRaises(CommandError):
            self.run_activity(10, trusted_percent=50)
        self.assertEqual(TrustRecord.objects.using(LT).count(), 0)

    def test_missing_members_and_bad_arguments_are_refused(self):
        for kwargs in ({"users": 41, "population": None}, {"users": 5, "trusted_percent": 101},
                       {"users": 5, "trusted_percent": -1}, {"users": 5, "founders": 0}, {"users": 5, "founders": 101},
                       {"users": 0}, {"users": tokens.MAX_USERS + 1}):
            with self.subTest(kwargs=kwargs), self.assertRaises(CommandError):
                self.run_activity(**kwargs)
        with self.assertRaisesMessage(CommandError, "Seeded member"):
            self.run_activity(3, population=100)  # numbers 1, 34, 67: member 67 was never seeded
        self.assertEqual(Notification.objects.using(LT).count(), 0)


class CommandTests(TestCase):
    databases = {"default", LT}

    def setUp(self):
        patcher = mock.patch.object(seed, "LOADTEST_ALIAS", LT)
        patcher.start()
        self.addCleanup(patcher.stop)
        seed.seed_members(LT, 20)

    def run_command(self, *args, guard=True):
        out = io.StringIO()
        if not guard:
            call_command("seed_loadtest_activity", *args, stdout=out)
            return out.getvalue()
        with mock.patch.object(seed, "check_target", return_value={"NAME": "jaago_loadtest"}), \
                mock.patch.object(seed, "verify_connection") as verify:
            call_command("seed_loadtest_activity", *args, stdout=out)
        self.verify = verify
        return out.getvalue()

    def test_an_unconfigured_environment_is_refused(self):
        with self.assertRaises(seed.UnsafeTarget):
            self.run_command("--users", "5", "--confirm-database", "jaago_loadtest", guard=False)
        self.assertEqual(Notification.objects.using(LT).count(), 0)

    def test_confirmation_is_required_for_a_real_run(self):
        for args in (("--users", "5"), ("--users", "5", "--confirm-database", "wrong")):
            with self.subTest(args=args), self.assertRaises(seed.UnsafeTarget):
                self.run_command(*args)
        self.assertEqual(Notification.objects.using(LT).count(), 0)

    def test_dry_run_needs_no_confirmation_but_verifies_the_connection(self):
        output = self.run_command("--users", "10", "--dry-run")
        self.assertIn("dry run", output)
        self.verify.assert_called_once()
        self.assertEqual(Notification.objects.using(LT).count(), 0)

    def test_a_confirmed_run_creates_the_data_and_prints_no_secrets(self):
        output = self.run_command("--users", "10", "--trusted-percent", "50", "--founders", "2",
                                  "--confirm-database", "jaago_loadtest")
        self.assertIn("Created notifications:", output)
        self.assertIn("Created trust records: 5 of 5 trusted", output)
        self.assertIn(activity.ROOT_EMAIL, output)
        self.assertEqual(TrustRecord.objects.using(LT).count(), 5)
        self.assertIsNone(re.search(r"(?i)token|password:|secret|eyJ", output))

    def test_a_failed_connection_check_stops_before_anything_is_written(self):
        with mock.patch.object(seed, "check_target", return_value={"NAME": "jaago_loadtest"}), \
                mock.patch.object(seed, "verify_connection", side_effect=seed.UnsafeTarget("no")):
            with self.assertRaises(seed.UnsafeTarget):
                call_command("seed_loadtest_activity", "--users", "5", "--confirm-database", "jaago_loadtest")
        self.assertEqual(Notification.objects.using(LT).count(), 0)

    def test_arguments_are_validated_while_parsing(self):
        for args in (("--users", "0"), ("--users", "5001"), ("--users", "x"), ("--users", "5", "--trusted-percent", "101"),
                     ("--users", "5", "--trusted-percent", "-1"), ("--users", "5", "--founders", "0"),
                     ("--users", "5", "--population", "0")):
            with self.subTest(args=args), self.assertRaises(CommandError):
                self.run_command(*args)
        with self.assertRaises(CommandError):
            call_command("seed_loadtest_activity")
