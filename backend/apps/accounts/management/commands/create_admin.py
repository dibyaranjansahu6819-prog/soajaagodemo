"""Create another admin from the server (a backup main admin, or a local admin) with no password.

    python manage.py create_admin --email second@example.org --name "Second admin" --role main_admin
    python manage.py create_admin --email desk@example.org --name "Attendance desk" --role local_admin --team attendance

The admin signs in with an e-mailed one-time password. Local admins can also be added from the portal's Local admins
screen; this command is for a second main admin and for emergencies. It is audited.
"""
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction

from apps.accounts.models import AdminProfile, Role, Team, User
from apps.audit.services import log_action


class Command(BaseCommand):
    help = "Create an admin account with no password (they sign in with e-mailed one-time passwords)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--name", required=True)
        parser.add_argument("--role", choices=[Role.MAIN_ADMIN, Role.LOCAL_ADMIN], default=Role.MAIN_ADMIN)
        parser.add_argument("--team", choices=Team.values, default=None, help="required for a local admin")

    def handle(self, *args, **opts):
        role, team = opts["role"], opts["team"]
        if role == Role.LOCAL_ADMIN and not team:
            raise CommandError("A local admin needs --team attendance or --team events.")
        if role == Role.MAIN_ADMIN and team:
            raise CommandError("A main admin has no team.")
        try:
            with transaction.atomic():
                user = User.objects.create_user(opts["email"], None, role=role, team=team)
                AdminProfile.objects.create(user=user, name=opts["name"].strip())
                log_action(None, "admin.created_by_command", user, extra={"role": role, "team": team})
        except (ValidationError, IntegrityError) as exc:
            raise CommandError(f"Could not create that admin: {exc}") from None
        self.stdout.write(self.style.SUCCESS(f"Created {role} {user.email}. They sign in with an e-mailed one-time password."))
