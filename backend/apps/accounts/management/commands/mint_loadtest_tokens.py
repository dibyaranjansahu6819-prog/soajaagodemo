"""Task 1.12: write the token file Locust uses. See apps/accounts/loadtest_tokens.py for the safety model.

    python manage.py mint_loadtest_tokens --users 100 --dry-run
    python manage.py mint_loadtest_tokens --users 100 --confirm-database <the load-test database name>

Same guards as seed_loadtest_members (loadtest alias, PostgreSQL, name contains "loadtest", confirmation,
live connection check). Never prints a token, never creates members, never touches another database.
"""
from argparse import ArgumentTypeError

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import connections

from apps.accounts import loadtest_seed as seed
from apps.accounts import loadtest_tokens as tokens


def _users(value: str) -> int:
    try:
        number = int(value)
    except ValueError:
        raise ArgumentTypeError("must be a whole number") from None
    if not 1 <= number <= tokens.MAX_USERS:
        raise ArgumentTypeError(f"must be between 1 and {tokens.MAX_USERS}")
    return number


def _population(value: str) -> int:
    try:
        number = int(value)
    except ValueError:
        raise ArgumentTypeError("must be a whole number") from None
    if not 1 <= number <= seed.MAX_COUNT:
        raise ArgumentTypeError(f"must be between 1 and {seed.MAX_COUNT}")
    return number


class Command(BaseCommand):
    help = "Issue access + refresh tokens for N seeded load-test members spread over the whole population and write the token file."

    def add_arguments(self, parser):
        parser.add_argument("--users", type=_users, required=True, help=f"How many members (at most {tokens.MAX_USERS}), spread evenly over the seeded population.")
        parser.add_argument("--population", type=_population, default=None, help="How many seeded members exist (default: counted in the database).")
        parser.add_argument("--dry-run", action="store_true", help="Check the members exist; mint nothing, write nothing.")
        parser.add_argument("--confirm-database", default=None, help="The exact load-test database name (required to write).")
        parser.add_argument("--output-name", default=tokens.DEFAULT_FILE_NAME, help="File name inside load_tests/tokens/.")
        parser.add_argument("--overwrite", action="store_true", help="Replace an existing token file.")

    def handle(self, *args, **options):
        alias = seed.LOADTEST_ALIAS
        path = tokens.output_path(options["output_name"])
        target = seed.check_target(settings.DATABASES, settings.SETTINGS_MODULE)
        if not options["dry_run"]:
            seed.check_confirmation(target, options["confirm_database"])
        seed.verify_connection(connections[alias], str(target["NAME"]))

        result = tokens.mint_tokens(
            alias, options["users"], database_name=str(target["NAME"]), path=path,
            dry_run=options["dry_run"], overwrite=options["overwrite"], population=options["population"],
        )
        self.stdout.write(f"Database: {result.database}" + ("  (dry run, nothing written)" if result.dry_run else ""))
        self.stdout.write(f"Seeded members found: {result.members_found} (numbers {result.first_number} to "
                          f"{result.last_number}, spread over {result.population} seeded members)")
        if result.dry_run:
            self.stdout.write("Would write tokens for these members (no tokens created).")
        else:
            self.stdout.write(f"Token file written for {result.minted} members: load_tests/tokens/{result.path.name}")
            self.stdout.write("The file contains live credentials. Keep it private; it is git- and docker-ignored.")
