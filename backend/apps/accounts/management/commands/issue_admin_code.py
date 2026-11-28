"""EMERGENCY: print a one-time sign-in password for an admin whose e-mail is not arriving.

    python manage.py issue_admin_code admin@example.org

Use it when the mail service is down or an admin cannot reach their inbox. It needs server access, ignores the hourly
request limit, prints the code in this terminal only (never to a log file) and is recorded in the audit log. The code
works once and expires like any other (ADMIN_CODE_MINUTES).
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.admin_otp import issue_emergency_code, pretty_code


class Command(BaseCommand):
    help = "Print a one-time sign-in password for an admin (emergency use; audited)."

    def add_arguments(self, parser):
        parser.add_argument("email")

    def handle(self, *args, **opts):
        try:
            user, code = issue_emergency_code(opts["email"])
        except ValueError as exc:
            raise CommandError(str(exc)) from None
        self.stdout.write(f"One-time password for {user.email}: {pretty_code(code)}")
        self.stdout.write(f"It works once and expires in {settings.ADMIN_CODE_MINUTES} minutes. This was recorded in the audit log.")
