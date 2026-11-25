"""Create the three demo admin accounts the admin portal's demo sign-in uses (development only).

    ./.venv/Scripts/python.exe manage.py seed_dev_admins

The portal keeps its demo sign-in screen; after it accepts a demo account it signs in to the API with the same email
and password, so every panel works on real data. The accounts are ordinary admin accounts (main admin, attendance
team, events team) with publicly known passwords, so this command REFUSES to run unless DEBUG is on, and it is not
meant for any real database. Running it again resets those three accounts to the passwords below.
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.models import AdminProfile, Role, Team, User

DEV_ADMINS = [
    # email, password, name, role, team
    ("main@soajaago.com", "Main@2026", "Core Committee", Role.MAIN_ADMIN, None),
    ("attendance@soajaago.com", "Scan@2026", "Attendance Desk", Role.LOCAL_ADMIN, Team.ATTENDANCE),
    ("events@soajaago.com", "Event@2026", "Event & Media Team", Role.LOCAL_ADMIN, Team.EVENTS),
]


class Command(BaseCommand):
    help = "Create or reset the demo admin accounts used by the admin portal's demo sign-in (DEBUG only)."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("seed_dev_admins only runs with DEBUG on: these accounts have public passwords.")
        for email, password, name, role, team in DEV_ADMINS:
            user = User.objects.filter(email=email).first()
            if user is None:
                user = User.objects.create_user(email, password, role=role, team=team, must_change_password=False)
                created = True
            else:
                user.set_password(password)
                user.role, user.team = role, team
                user.is_active, user.must_change_password = True, False
                user.failed_login_count, user.locked_until = 0, None
                user.save()
                created = False
            profile, _ = AdminProfile.objects.get_or_create(user=user, defaults={"name": name})
            if profile.removed_at is not None:
                profile.removed_at = None
                profile.save(update_fields=["removed_at"])
            self.stdout.write(f"{'created' if created else 'reset'}: {email} ({role}{', ' + team if team else ''})")
