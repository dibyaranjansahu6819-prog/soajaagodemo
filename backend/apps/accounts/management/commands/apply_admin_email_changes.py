"""Apply admin sign-in e-mail changes whose waiting time is over.

A due change also takes effect by itself the next time either the old or the new address is used to sign in, so this
command is optional: run it from a scheduler (cron) if you want changes to land exactly on time.

    python manage.py apply_admin_email_changes
"""
from django.core.management.base import BaseCommand

from apps.accounts import admin_email_change


class Command(BaseCommand):
    help = "Apply admin e-mail changes that are due."

    def handle(self, *args, **options):
        self.stdout.write(f"Applied {admin_email_change.apply_all_due()} change(s).")
