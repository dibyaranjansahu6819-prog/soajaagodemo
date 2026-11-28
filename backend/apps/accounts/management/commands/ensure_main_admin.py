"""Create the first main admin from MAIN_ADMIN_EMAIL (in .env), if no active main admin exists yet.

The account has no password: the admin signs in with an e-mailed one-time password. This also happens by itself the
first time that e-mail asks for a sign-in; the command is for doing it on purpose (for example right after deploying).

    python manage.py ensure_main_admin
"""
from django.conf import settings
from django.core.management.base import BaseCommand

from apps.accounts.admin_otp import ensure_main_admin
from apps.accounts.models import Role, User


class Command(BaseCommand):
    help = "Create the first main admin from MAIN_ADMIN_EMAIL when no active main admin exists."

    def handle(self, *args, **options):
        if not settings.MAIN_ADMIN_EMAIL:
            self.stdout.write(self.style.ERROR("MAIN_ADMIN_EMAIL is empty. Set it in the .env file first."))
            return
        user = ensure_main_admin()
        if user:
            self.stdout.write(self.style.SUCCESS(f"Created the main admin {user.email}. They sign in with an e-mailed one-time password."))
        elif User.objects.filter(role=Role.MAIN_ADMIN, is_active=True).exists():
            self.stdout.write("An active main admin already exists, so nothing was created.")
        else:
            self.stdout.write(self.style.ERROR("Could not create the main admin: that e-mail already belongs to another account."))
