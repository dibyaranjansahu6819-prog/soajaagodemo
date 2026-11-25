"""Running per-pillar totals of verified contributions (feeds the admin analytics).

Call `add_verified(rows)` inside the transaction that makes rows VERIFIED, with (pillar, hours) pairs. Rows without a pillar
(such as check-ins) are not counted: the analytics chart only shows the eight pillars. A row becomes
VERIFIED in exactly two places: `record_activity` (a check-in is verified at once) and `verification.decide` (an admin
approves). Both call this, so the totals cannot drift from the ledger; `rebuild()` repairs them if they ever do.
"""
from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, F, Sum

from .models import Contribution, PillarTotal


def add_verified(rows) -> None:
    grouped = defaultdict(lambda: [0, Decimal(0)])
    for pillar, hours in rows:
        if not pillar:  # no pillar (every check-in): nothing to chart, and the busiest request must not touch this table
            continue
        g = grouped[pillar]
        g[0] += 1
        g[1] += Decimal(hours or 0)
    for pillar, (items, hours) in grouped.items():
        PillarTotal.objects.get_or_create(pillar=pillar)
        PillarTotal.objects.filter(pillar=pillar).update(items=F("items") + items, hours=F("hours") + hours)


def rebuild() -> int:
    """Recount from the ledger (a one-off repair; adds up every verified row, so never call it per request)."""
    with transaction.atomic():
        PillarTotal.objects.all().delete()
        n = 0
        for row in (Contribution.objects.filter(status=Contribution.Status.VERIFIED).exclude(pillar="")
                    .values("pillar").annotate(items=Count("id"), hours=Sum("hours"))):
            PillarTotal.objects.create(pillar=row["pillar"], items=row["items"], hours=row["hours"] or 0)
            n += 1
    return n
