from django.core.management.base import BaseCommand

from apps.impact import totals


class Command(BaseCommand):
    help = "Recount the per-pillar verified totals from the ledger (repair only; scans every verified row)."

    def handle(self, *args, **options):
        self.stdout.write(f"Rebuilt {totals.rebuild()} pillar rows.")
