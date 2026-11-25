"""Task 1.12: create dummy members for the load test. See apps/accounts/loadtest_seed.py for the safety model.

    python manage.py seed_loadtest_members --count 10 --dry-run
    python manage.py seed_loadtest_members --count 10 --confirm-database <the load-test database name>

Never touches the default database, never migrates, never creates or prints tokens.
"""
from argparse import ArgumentTypeError

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import connections

from apps.accounts import loadtest_seed as seed


def _batch_size(value: str) -> int:
    """argparse type: validated while parsing, before any guard, connection or query."""
    try:
        number = int(value)
    except ValueError:
        raise ArgumentTypeError("must be a whole number") from None
    if not 1 <= number <= seed.MAX_BATCH_SIZE:
        raise ArgumentTypeError(f"must be between 1 and {seed.MAX_BATCH_SIZE}")
    return number


class Command(BaseCommand):
    help = "Create dummy User + MemberProfile rows in the dedicated load-test database (safe to rerun)."

    def add_arguments(self, parser):
        parser.add_argument("--count", type=int, required=True, help=f"Members 1..COUNT (at most {seed.MAX_COUNT}).")
        parser.add_argument("--dry-run", action="store_true", help="Report what would be created; write nothing.")
        parser.add_argument("--confirm-database", default=None, help="The exact load-test database name (required to write).")
        parser.add_argument(
            "--batch-size", type=_batch_size, default=seed.DEFAULT_BATCH_SIZE,
            help=f"Rows per insert, 1 to {seed.MAX_BATCH_SIZE} (default {seed.DEFAULT_BATCH_SIZE}).",
        )

    def handle(self, *args, **options):
        alias = seed.LOADTEST_ALIAS
        target = seed.check_target(settings.DATABASES, settings.SETTINGS_MODULE)
        if not options["dry_run"]:
            seed.check_confirmation(target, options["confirm_database"])
        seed.verify_connection(connections[alias], str(target["NAME"]))

        result = seed.seed_members(
            alias, options["count"], dry_run=options["dry_run"], batch_size=options["batch_size"]
        )

        verb = "Would create" if result.dry_run else "Created"
        self.stdout.write(f"Database: {target['NAME']}" + ("  (dry run, nothing written)" if result.dry_run else ""))
        self.stdout.write(f"Requested: {result.requested}   already present: {result.already_present}")
        self.stdout.write(f"{verb}: {result.to_create if result.dry_run else result.created}")
        self.stdout.write(f"JAAGO IDs: {result.id_range()}")
        if result.to_create:
            types = ", ".join(f"{name}={n}" for name, n in sorted(result.by_type.items()))
            self.stdout.write(f"Types: {types}   leaders: {result.leaders}")
