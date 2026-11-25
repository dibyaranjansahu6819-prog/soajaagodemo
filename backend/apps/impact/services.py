"""The only place that writes to the activity ledger.

Other apps call `record_activity()`. Keep its signature stable (Persons 1 and 2 import it).
"""
from datetime import date
from decimal import Decimal, InvalidOperation

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import DecimalField, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone

from . import totals
from .models import Contribution, Donation, Pillar

K, S, ST = Contribution.Kind, Contribution.Source, Contribution.Status
MAX_PENDING = 20  # a member can have at most this many items waiting for verification
HOURS_KINDS = {K.MISSION, K.EVENT, K.SKILL}
CHECKIN_SOURCES = {S.QR_SCAN, S.MANUAL}  # an organiser marked the member present at an event


class ActivityError(ValueError):
    """The activity is not valid (bad kind, hours, pillar, missing event ...)."""


class DuplicateCheckin(ActivityError):
    """The member is already checked in to this event."""


def _hours(value) -> Decimal:
    try:
        h = Decimal(str(value))
    except InvalidOperation:
        raise ActivityError("Hours must be a number.")
    if h < 0 or h > 24:
        raise ActivityError("Hours must be between 0 and 24.")
    return h


def record_activity(member, kind, *, title="", source=S.SELF_REPORT, pillar="", hours=0, status=None,
                    event=None, verified_by=None, occurred_on=None, note="") -> Contribution:
    """Add one row to the ledger and return it.

    * A check-in (source "qr" or "manual") needs an event and the admin who marked it; it is VERIFIED
      at once. A manual one keeps the admin's reason in `note`.
    * Everything else starts PENDING until an admin verifies it (task 3.5).
    * Raises ActivityError for invalid input and DuplicateCheckin for a second check-in at an event.
    """
    if kind not in K.values:
        raise ActivityError("Unknown activity type.")
    if source not in S.values:
        raise ActivityError("Unknown source.")
    if pillar and pillar not in Pillar.values:
        raise ActivityError("Unknown pillar.")
    hours = _hours(hours)
    if hours and kind not in HOURS_KINDS:
        raise ActivityError("Only missions, events and skill work can have hours.")

    if source in CHECKIN_SOURCES:
        if event is None or verified_by is None:
            raise ActivityError("A check-in needs an event and the admin who marked it.")
        status = ST.VERIFIED if status is None else status
    status = ST.PENDING if status is None else status
    if status not in ST.values:
        raise ActivityError("Unknown status.")

    verified = status == ST.VERIFIED
    try:
        with transaction.atomic():  # savepoint, so a duplicate does not poison the caller's transaction
            c = Contribution.objects.create(
                member=member, kind=kind, source=source, title=(title or kind.title())[:200], pillar=pillar,
                hours=hours, status=status, event=event, occurred_on=occurred_on or date.today(),
                verified_by=verified_by if verified else None, verified_at=timezone.now() if verified else None,
                review_note=note[:200],
            )
            if verified:
                totals.add_verified([(pillar, hours)])  # in the same savepoint: the row and its total stand or fall together
            return c
    except IntegrityError:
        if source in CHECKIN_SOURCES:
            raise DuplicateCheckin("Already checked in to this event.")
        raise


def events_attended(member) -> int:
    """Events where an organiser marked the member present (QR scan, or by hand at the desk).
    Drives Voices access (2 or more needed)."""
    return (member.contributions.filter(source__in=CHECKIN_SOURCES, status=ST.VERIFIED)
            .values("event_id").distinct().count())


def missions_attended(member) -> int:
    """Verified missions and events, however they were verified. Matches `stats.missions` in the
    frontend (memberImpact.ts) and drives the semester goal bar."""
    return member.contributions.filter(status=ST.VERIFIED, kind__in=[K.MISSION, K.EVENT]).count()


def too_many_pending(member) -> bool:
    return member.contributions.filter(status=ST.PENDING).count() >= MAX_PENDING


TOTALS_CACHE_SECONDS = 60


def platform_totals(use_cache=True) -> dict:
    """The two admin overview numbers that come from the activity ledger: verified volunteer hours and items
    donated (verified donations only). Person 2's overview (2.9) calls this.

    These add up every verified row, so on a big table do not call it on every page view: it is cached for a
    minute, and a background job can warm it."""
    def compute():
        hours = Contribution.objects.filter(status=ST.VERIFIED).aggregate(
            h=Coalesce(Sum("hours"), Value(0), output_field=DecimalField()))["h"]
        items = Donation.objects.filter(contribution__status=ST.VERIFIED).aggregate(n=Coalesce(Sum("quantity"), 0))["n"]
        return {"verifiedHours": float(hours), "itemsDonated": int(items)}

    return cache.get_or_set("impact:platform-totals", compute, TOTALS_CACHE_SECONDS) if use_cache else compute()
