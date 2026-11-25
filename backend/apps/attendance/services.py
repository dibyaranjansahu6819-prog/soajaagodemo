"""Marking a member present at an event (task 3.6).

A check-in is a VERIFIED ledger row, so it counts toward events attended, the semester goal and Voices
access the moment it is made. There are no points. The database rule "one check-in per member per
event" makes a double scan impossible, even when two phones scan at once.

Two ways in, both by an attendance admin:
* SCAN: the rotating code on the member's card proves the phone was in front of the desk (totp.py).
* MANUAL: the member's phone is dead, so the admin gives a reason. It is capped, flagged and audited.
"""
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from apps.content.models import Event
from apps.impact.hooks import audit, notify
from apps.impact.models import Contribution
from apps.impact.services import DuplicateCheckin, record_activity

from .totp import verify_code

S = Contribution.Source

MAX_WRONG_CODES = 10          # wrong codes for one member before the desk is paused for that member
WRONG_CODE_WINDOW = 5 * 60    # seconds
MANUAL_LIMIT_PER_EVENT = 60   # hand check-ins one admin can make at one event
MIN_REASON = 10


class CheckinError(Exception):
    """A check-in that cannot be accepted. `status` is the HTTP code the view returns."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


def resolve_event(event_id=None) -> Event:
    """The event being scanned. It must be LIVE. With no id, there must be exactly one live event."""
    if event_id is not None:
        event = Event.objects.filter(pk=event_id).first()
        if event is None:
            raise CheckinError("Event not found.", 404)
        if event.status != Event.Status.LIVE:
            raise CheckinError("This event is not live.", 409)
        return event
    live = list(Event.objects.filter(status=Event.Status.LIVE)[:2])
    if not live:
        raise CheckinError("No event is live right now.", 409)
    if len(live) > 1:
        raise CheckinError("Several events are live; pick one.", 400)
    return live[0]


def checked_in_count(event) -> int:
    return Contribution.objects.filter(
        event=event, source__in=[S.QR_SCAN, S.MANUAL], status=Contribution.Status.VERIFIED
    ).count()


def _wrong_key(member) -> str:
    return f"qr-wrong:{member.pk}"


def check_code(member, code) -> None:
    """Raises CheckinError unless `code` is the member's current rotating code.

    Guessing is useless: 6 digits and a 2-step window, and after 10 wrong tries in 5 minutes the desk
    is paused for that member (so even a stolen desk account cannot brute-force a code)."""
    key = _wrong_key(member)
    if (cache.get(key) or 0) >= MAX_WRONG_CODES:
        raise CheckinError("Too many wrong codes for this member. Try again in a few minutes.", 429)
    if not verify_code(member, code):
        cache.add(key, 0, WRONG_CODE_WINDOW)
        try:
            cache.incr(key)
        except ValueError:  # expired between add and incr
            cache.set(key, 1, WRONG_CODE_WINDOW)
        raise CheckinError("That code is not valid. Ask the member to refresh their card.", 400)
    cache.delete(key)


def _check_in(member, event, admin, source, note="") -> Contribution:
    if not member.user.is_active:
        raise CheckinError("This member account is disabled.", 409)
    try:
        return record_activity(
            member, Contribution.Kind.EVENT, title=f"Attended {event.title}", source=source, event=event,
            verified_by=admin, occurred_on=timezone.localdate(), note=note,
        )
    except DuplicateCheckin:
        raise CheckinError(f"{member.jaago_id} is already checked in.", 409)


def check_in_with_code(member, event, scanner, code) -> Contribution:
    check_code(member, code)  # before anything else, so the answer never reveals who is already in
    with transaction.atomic():
        c = _check_in(member, event, scanner, S.QR_SCAN)
        audit(scanner, "attendance.scan", f"member={member.pk} event={event.pk}")
        notify(member, "You're marked present", event.title)
    return c


def check_in_manually(member, event, admin, reason) -> Contribution:
    reason = (reason or "").strip()
    if len(reason) < MIN_REASON:
        raise CheckinError(f"Give a reason of at least {MIN_REASON} characters.", 400)
    used = Contribution.objects.filter(event=event, source=S.MANUAL, verified_by=admin).count()
    if used >= MANUAL_LIMIT_PER_EVENT:
        raise CheckinError("Manual check-in limit reached for this event. Ask the main admin.", 429)
    with transaction.atomic():
        c = _check_in(member, event, admin, S.MANUAL, note=reason)
        audit(admin, "attendance.manual", f"member={member.pk} event={event.pk} reason={reason}")
        notify(member, "You're marked present", event.title)
    return c
