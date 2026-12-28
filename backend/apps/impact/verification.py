"""Admin verification queue (task 3.5): turning a member's PENDING items into VERIFIED or REJECTED.

What waits here: hours a member logged, donations waiting for the desk, pledge proofs and skill
offers. QR check-ins never wait: they are verified the moment the organiser scans them.

Rules:
* Only the main admin decides (permission class in the views).
* An item is decided once. A second approve or reject is skipped, so nothing is counted twice.
* Verifying is what makes an item count in the member's stats, hours and badge goal.
"""
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from . import totals
from .hooks import audit, notify
from .models import Contribution
from .serializers import CATEGORY_LABEL

ST, K, S = Contribution.Status, Contribution.Kind, Contribution.Source
MAX_BATCH = 100  # "approve all" works on the rows on screen, never the whole table

# The admin screen groups items as hours / donation / photo proof (ApprovalRequest.type in mockData.ts)
TYPES = ("hours", "donation", "photo")


def queue_type(c: Contribution) -> str:
    if c.kind == K.DONATION:
        return "donation"
    if c.source == S.PLEDGE:
        return "photo"
    return "hours"


def type_filter(qs, t):
    if t == "donation":
        return qs.filter(kind=K.DONATION)
    if t == "photo":
        return qs.filter(source=S.PLEDGE).exclude(kind=K.DONATION)
    if t == "hours":
        return qs.exclude(kind=K.DONATION).exclude(source=S.PLEDGE)
    return qs


def search_filter(qs, q):
    q = (q or "").strip()[:60]
    if not q:
        return qs
    return qs.filter(Q(member__name__icontains=q) | Q(member__jaago_id__iexact=q) | Q(title__icontains=q))


def details_for(c: Contribution) -> str:
    """The grey line under the title, like the frontend's mock rows."""
    if c.kind == K.DONATION:
        d = getattr(c, "donation", None)
        if d is not None:
            return f"{d.quantity} × {CATEGORY_LABEL.get(d.category, d.category)} · {d.drop_point}"
        return c.title
    if c.source == S.PLEDGE:  # the member's proof, for the coordinator to judge
        e = getattr(c, "pledge_entry", None)
        return f"Proof: {e.proof_text}" if e is not None and e.proof_text else c.title
    offer = getattr(c, "skill_offer", None)
    if offer is not None:
        return f"Skill offer for {offer.org}: {offer.title}"
    if c.hours:
        return f"{c.hours.normalize():f} hrs @ {c.title}"
    return c.title


def queue_json(c: Contribution) -> dict:
    out = {
        "id": c.id, "type": queue_type(c), "kind": c.kind, "title": c.title, "details": details_for(c),
        "submittedBy": c.member.name, "memberId": c.member.jaago_id, "submittedOn": c.created_at.isoformat(),
        "date": c.occurred_on.isoformat(), "hours": float(c.hours), "pillar": c.pillar or None, "status": c.status,
    }
    if c.source == S.PLEDGE:
        e = getattr(c, "pledge_entry", None)
        if e is not None and e.proof_photo:
            try:
                out["proofPhoto"] = e.proof_photo.url
            except ValueError:
                pass
    if c.status != ST.PENDING:
        out["reviewedOn"] = c.verified_at.isoformat() if c.verified_at else None
        out["reviewNote"] = c.review_note
    return out


def decide(ids, approve: bool, admin, note: str = "") -> dict:
    """Approve or reject the PENDING items in `ids`. Returns the ids decided and the ids skipped."""
    ids = list(dict.fromkeys(ids))  # no repeats, order kept
    with transaction.atomic():
        # lock the rows so two admins clicking at once cannot both decide the same item
        rows = list(Contribution.objects.select_for_update().filter(pk__in=ids, status=ST.PENDING).select_related("member"))
        locked = {c.pk for c in rows}
        done = [i for i in ids if i in locked]  # same order the admin sent them
        if done:
            Contribution.objects.filter(pk__in=done).update(
                status=ST.VERIFIED if approve else ST.REJECTED, verified_by=admin,
                verified_at=timezone.now(), review_note="" if approve else note[:200],
            )
            if approve:
                totals.add_verified([(c.pillar, c.hours) for c in rows])  # rows are exactly the ones just decided
            audit(admin, f"verify.{'approve' if approve else 'reject'}", f"contributions={done}")  # same transaction as the decision
    if done:
        for c in rows:
            notify(c.member, "Contribution verified" if approve else "Contribution not accepted", c.title)
    return {"decided": done, "skipped": [i for i in ids if i not in locked]}
