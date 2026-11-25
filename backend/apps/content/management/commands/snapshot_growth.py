"""Write this month's point of the landing growth chart. Run it once a month (cron or a Celery beat job):

    manage.py snapshot_growth                 # the current month
    manage.py snapshot_growth --period 2026-08

It adds up members and the ledger ONCE, here, so no web request ever has to. Running it again for the same month
updates that month's row.
"""
import datetime as dt
import re

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from apps.content.cache_utils import invalidate_public
from apps.content.models import GrowthPoint, Mission

ACTIVE_DAYS = 30  # "active" = verified at least one activity in the last 30 days


class Command(BaseCommand):
    help = "Record this month's members, active volunteers and missions for the landing growth chart."

    def add_arguments(self, parser):
        parser.add_argument("--period", help="Month to record, like 2026-08 (default: this month).")

    def handle(self, *args, **options):
        from apps.accounts.models import MemberProfile
        from apps.impact.models import Contribution

        period = options["period"] or timezone.localdate().strftime("%Y-%m")
        if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", period, re.ASCII):
            raise CommandError("--period must look like 2026-08.")
        since = timezone.localdate() - dt.timedelta(days=ACTIVE_DAYS)
        active = (Contribution.objects.filter(status=Contribution.Status.VERIFIED, occurred_on__gte=since)
                  .values("member").distinct().count())
        point, _ = GrowthPoint.objects.update_or_create(period=period, defaults={
            "total_members": MemberProfile.objects.count(), "active_volunteers": active, "missions": Mission.objects.count(),
        })
        invalidate_public("growth")
        self.stdout.write(f"{period}: {point.total_members} members, {point.active_volunteers} active, {point.missions} missions.")
