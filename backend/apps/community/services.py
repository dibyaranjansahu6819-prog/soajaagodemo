"""Polls: creating, voting, ending (task 3.10). Mirrors Poll / PollCard in the frontend
(src/data/communityData.ts, src/components/community/VoicesWidgets.tsx)."""
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Case, F, IntegerField, Q, Value, When
from django.utils import timezone

from apps.impact.hooks import audit

from .models import Poll, PollOption, PollVote

LIVE, ENDED = "LIVE", "ENDED"
MIN_OPTIONS, MAX_OPTIONS = 2, 6
TONES = PollOption.Tone.values
MIN_RUNTIME = timedelta(minutes=5)
MAX_RUNTIME = timedelta(days=365)


class PollError(Exception):
    """A poll action that cannot be done. `status` is the HTTP code the view returns."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


def status_of(poll, now=None) -> str:
    now = now or timezone.now()
    return LIVE if poll.is_live and (poll.ends_at is None or poll.ends_at > now) else ENDED


def with_live_first(qs, now=None):
    """Order polls: live ones first, then the newest."""
    now = now or timezone.now()
    live = Q(is_live=True) & (Q(ends_at__isnull=True) | Q(ends_at__gt=now))
    return qs.annotate(rank=Case(When(live, then=Value(0)), default=Value(1), output_field=IntegerField())).order_by(
        "rank", "-created_at", "-id"
    )


def poll_json(poll, now=None) -> dict:
    """The poll as the card shows it. Expects `poll.options` to be prefetched."""
    options = list(poll.options.all())
    total = sum(o.votes for o in options)
    status = status_of(poll, now)
    out = {
        "id": poll.id, "question": poll.question, "setBy": poll.set_by, "status": status,
        "endsAt": poll.ends_at.isoformat() if poll.ends_at else None, "createdAt": poll.created_at.isoformat(),
        "options": [{"id": o.id, "label": o.label, "emoji": o.emoji, "tone": o.tone, "votes": o.votes} for o in options],
        "totalVotes": total,
    }
    if status == ENDED and total:  # the crown: most votes, the earlier option wins a tie (as the card does)
        out["winnerOptionId"] = max(options, key=lambda o: (o.votes, -o.position)).id
    return out


def create_poll(admin, question, options, ends_at=None) -> Poll:
    """`options` is a list of dicts with label, and optionally emoji and tone."""
    if not MIN_OPTIONS <= len(options) <= MAX_OPTIONS:
        raise PollError(f"A poll needs {MIN_OPTIONS} to {MAX_OPTIONS} options.")
    labels = [o["label"].casefold() for o in options]
    if len(set(labels)) != len(labels):
        raise PollError("Two options have the same label.")
    now = timezone.now()
    if ends_at is not None and not now + MIN_RUNTIME <= ends_at <= now + MAX_RUNTIME:
        raise PollError("The end time must be between 5 minutes and a year from now.")
    with transaction.atomic():
        poll = Poll.objects.create(question=question, ends_at=ends_at, created_by=admin)
        PollOption.objects.bulk_create([
            PollOption(poll=poll, label=o["label"], emoji=o.get("emoji", ""), position=i,
                       tone=o.get("tone") or TONES[i % len(TONES)])  # colours cycle when none is given
            for i, o in enumerate(options)
        ])
        audit(admin, "poll.create", f"poll={poll.pk}")
    return poll


def cast_vote(member, poll, option_id) -> PollOption:
    """One vote per member per poll, on a live poll. The counter moves in the same transaction."""
    if status_of(poll) != LIVE:
        raise PollError("This poll has ended.", 409)
    option = PollOption.objects.filter(pk=option_id, poll=poll).first()
    if option is None:
        raise PollError("That option is not part of this poll.", 400)
    try:
        with transaction.atomic():
            try:
                with transaction.atomic():  # savepoint: a duplicate must not poison the outer transaction
                    PollVote.objects.create(poll=poll, option=option, member=member)
            except IntegrityError:
                raise PollError("You have already voted in this poll.", 409)
            PollOption.objects.filter(pk=option.pk).update(votes=F("votes") + 1)  # atomic add
    except PollError:
        raise
    return option


def end_poll(admin, poll) -> bool:
    """Ends a live poll now. Returns False when it had already ended."""
    if status_of(poll) != LIVE:
        return False
    with transaction.atomic():
        Poll.objects.filter(pk=poll.pk).update(is_live=False)
        audit(admin, "poll.end", f"poll={poll.pk}")
    return True
