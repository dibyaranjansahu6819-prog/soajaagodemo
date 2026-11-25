"""
Capacity logic. Every change to a spot count happens inside transaction.atomic with the
parent row (Event / Mission) locked by select_for_update, so two requests for the same
event or mission are serialised and capacity is never exceeded. Only PostgreSQL really
locks; SQLite ignores select_for_update (fine for local development, not for production).
"""
from django.db import transaction
from django.utils import timezone

from . import deps
from .models import EventRegistration, SquadClaim


class Closed(Exception):
    """The event / mission / campaign no longer accepts this action (HTTP 409)."""


class Kind:
    def __init__(self, model, parent_field, active, waiting, ended):
        self.model, self.parent_field = model, parent_field
        self.active, self.waiting, self.ended = active, waiting, ended
        self.name = parent_field


EVENTS = Kind(EventRegistration, "event", EventRegistration.Status.REGISTERED,
              EventRegistration.Status.WAITLISTED, EventRegistration.Status.CANCELLED)
MISSIONS = Kind(SquadClaim, "mission", SquadClaim.Status.CLAIMED,
                SquadClaim.Status.WAITLISTED, SquadClaim.Status.LEFT)


def _promote(kind, parent):
    """Move the oldest waitlisted members into free spots. The caller holds the lock."""
    capacity = parent.volunteers_total  # None = unlimited (events); 0 = no spots (missions)
    rows = kind.model.objects.filter(**{kind.parent_field: parent})
    queue = rows.filter(status=kind.waiting).order_by("queued_at", "id").select_related("member")
    if capacity is not None:
        free = capacity - rows.filter(status=kind.active).count()
        if free <= 0:
            return
        queue = queue[:free]
    promoted = list(queue)
    if promoted:
        kind.model.objects.filter(id__in=[r.id for r in promoted]).update(status=kind.active)
    for record in promoted:
        deps.log_action(record.member, f"{kind.name}.promote", f"{kind.name}:{parent.pk}")
        if deps.notify:
            deps.notify(record.member, "You are in!")


def join(kind, parent_model, user, pk, closed, **extra):
    """Returns (record_id, created). `closed(parent)` returns a message when the parent
    no longer takes sign-ups. Raises LookupError (404) or Closed (409)."""
    with transaction.atomic():
        parent = parent_model.objects.select_for_update().filter(pk=pk).first()
        if parent is None:
            raise LookupError
        message = closed(parent)
        if message:
            raise Closed(message)
        rows = kind.model.objects.filter(**{kind.parent_field: parent})
        record = rows.filter(member=user).first()
        if record is not None and record.status != kind.ended:
            return record.pk, False  # repeat request: idempotent
        _promote(kind, parent)  # fairness: free spots go to the queue before newcomers
        capacity = parent.volunteers_total
        full = capacity is not None and rows.filter(status=kind.active).count() >= capacity
        status = kind.waiting if full else kind.active
        if record is None:
            record = kind.model.objects.create(member=user, status=status, **{kind.parent_field: parent}, **extra)
        else:
            record.status, record.queued_at = status, timezone.now()
            for key, value in extra.items():
                setattr(record, key, value)
            record.save()
        deps.log_action(user, f"{kind.name}.{'join' if status == kind.active else 'waitlist'}",
                        f"{kind.name}:{parent.pk}")
        return record.pk, True


def leave(kind, parent_model, user, pk):
    """Frees the member's spot and promotes the queue. Returns the record id."""
    with transaction.atomic():
        parent = parent_model.objects.select_for_update().filter(pk=pk).first()
        if parent is None:
            raise LookupError
        record = kind.model.objects.filter(member=user, **{kind.parent_field: parent}).first()
        if record is None:
            raise LookupError
        if record.status == kind.ended:
            return record.pk  # repeat request: idempotent
        record.status = kind.ended
        record.save(update_fields=["status"])
        deps.log_action(user, f"{kind.name}.leave", f"{kind.name}:{parent.pk}")
        _promote(kind, parent)
        return record.pk
