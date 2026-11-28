"""Switch off the old demo admin accounts (main@, attendance@, events@soajaago.com) left in a development database.

    python manage.py retire_demo_admins          # shows what it would do
    python manage.py retire_demo_admins --yes    # does it

They are DISABLED, not deleted: records they approved or verified still point at them, and deleting the rows would
break those links. A disabled account cannot sign in, has no usable password, and its sessions are ended.
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import Role, User
from apps.accounts.sessions import revoke_all_refresh_tokens
from apps.audit.services import log_action

DEMO_EMAILS = ("main@soajaago.com", "attendance@soajaago.com", "events@soajaago.com")


class Command(BaseCommand):
    help = "Disable the old demo admin accounts (keeps their records)."

    def add_arguments(self, parser):
        parser.add_argument("--yes", action="store_true", help="really do it (without this it only lists them)")

    def handle(self, *args, **opts):
        found = list(User.objects.filter(email__in=DEMO_EMAILS).exclude(role=Role.MEMBER))
        if not found:
            self.stdout.write("No demo admin accounts found.")
            return
        for user in found:
            state = "active" if user.is_active else "already disabled"
            self.stdout.write(f"  {user.email} ({user.role}, {state})")
        if not opts["yes"]:
            self.stdout.write("Nothing changed. Run again with --yes to disable them.")
            return
        for user in found:
            with transaction.atomic():
                user.is_active = False
                user.set_password(None)  # unusable
                user.save(update_fields=["is_active", "password"])
                revoke_all_refresh_tokens(user)
                log_action(None, "admin.demo_account_retired", user)
        self.stdout.write(self.style.SUCCESS(f"Disabled {len(found)} demo admin account(s)."))
