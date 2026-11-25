"""Task 1.12: realistic notifications and a valid trust chain for the members that get load-test tokens.
See apps/accounts/loadtest_activity.py. Same guards as seed_loadtest_members (loadtest alias, PostgreSQL, name contains
"loadtest", confirmation, live connection check).

    python manage.py seed_loadtest_activity --users 100 --dry-run
    python manage.py seed_loadtest_activity --users 100 --confirm-database <the load-test database name>

Use the SAME --users (and --population) as mint_loadtest_tokens. Creates no members.
"""
from argparse import ArgumentTypeError

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import connections

from apps.accounts import loadtest_activity as activity
from apps.accounts import loadtest_seed as seed
from apps.accounts import loadtest_tokens as tokens


def _bounded(low: int, high: int):
    def parse(value: str) -> int:
        try:
            number = int(value)
        except ValueError:
            raise ArgumentTypeError("must be a whole number") from None
        if not low <= number <= high:
            raise ArgumentTypeError(f"must be between {low} and {high}")
        return number

    return parse


class Command(BaseCommand):
    help = "Add synthetic notifications and a valid trust chain for the selected seeded load-test members (safe to rerun)."

    def add_arguments(self, parser):
        parser.add_argument("--users", type=_bounded(1, tokens.MAX_USERS), required=True,
                            help="Same value as mint_loadtest_tokens --users.")
        parser.add_argument("--population", type=_bounded(1, seed.MAX_COUNT), default=None,
                            help="Same value as mint_loadtest_tokens --population (default: counted in the database).")
        parser.add_argument("--trusted-percent", type=_bounded(0, 100), default=20,
                            help="Share of the selected members that become trusted (default 20).")
        parser.add_argument("--founders", type=_bounded(1, activity.MAX_FOUNDERS), default=10,
                            help="Trusted members vouched for directly by the inert root admin (default 10).")
        parser.add_argument("--dry-run", action="store_true", help="Report what would be created; write nothing.")
        parser.add_argument("--confirm-database", default=None, help="The exact load-test database name (required to write).")

    def handle(self, *args, **options):
        alias = seed.LOADTEST_ALIAS
        target = seed.check_target(settings.DATABASES, settings.SETTINGS_MODULE)
        if not options["dry_run"]:
            seed.check_confirmation(target, options["confirm_database"])
        seed.verify_connection(connections[alias], str(target["NAME"]))

        result = activity.seed_activity(
            alias, options["users"], database_name=str(target["NAME"]), population=options["population"],
            trusted_percent=options["trusted_percent"], founders=options["founders"], dry_run=options["dry_run"],
        )
        verb = "Would create" if result.dry_run else "Created"
        self.stdout.write(f"Database: {result.database}" + ("  (dry run, nothing written)" if result.dry_run else ""))
        self.stdout.write(f"Selected members: {result.selected}")
        self.stdout.write(f"{verb} notifications: {result.notifications_created} (for {result.members_with_notifications} members)")
        self.stdout.write(
            f"{verb} trust records: {result.trust_records_created} of {result.trusted_total} trusted "
            f"({result.founders} founders vouched by the root admin, longest chain {result.max_depth} links)"
        )
        if result.root_admin_created:
            self.stdout.write(f"{verb} the inert root admin {activity.ROOT_EMAIL} (no password; cannot sign in).")
