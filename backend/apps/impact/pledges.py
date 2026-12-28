"""Pledge challenges and skill offers (task 3.11). Mirrors the Pledges and Skill-based tabs in
src/member/dashboard/LearnTab.tsx and OpportunitiesTab.tsx.

PLEDGE: take a challenge (7 to 14 days), do it on your own time, send simple proof before the deadline, a coordinator
verifies it in the admin queue. SKILL OFFER: offer your skill for a request; the coordinator verifies what you delivered.
Both end as ordinary ledger rows, so they count the same way as everything else once verified.
"""
import math
import re
from datetime import timedelta

from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.utils import timezone

from . import catalog
from .models import Contribution, PledgeEntry, Pillar, SkillOffer
from .proof_photos import ProofPhotoError, normalise_proof_photo
from .services import MAX_PENDING, record_activity, too_many_pending

K, S, ST = Contribution.Kind, Contribution.Source, Contribution.Status
MAX_OPEN_PLEDGES = 5    # pledges still being done (no proof yet, deadline not passed)
MAX_OPEN_OFFERS = 5     # offers still waiting for a coordinator
MIN_PROOF, MAX_PROOF = 10, 300
TAG = re.compile(r"<[a-zA-Z/!?]")  # what a browser reads as the start of an HTML tag

PLEDGE_STATUS = {ST.PENDING: "proof_sent", ST.VERIFIED: "verified", ST.REJECTED: "not_accepted"}
# the four steps on screen: 0 Pledge taken, 1 Doing it, 2 Proof sent, 3 Verified
STEP = {"doing": 1, "expired": 1, "proof_sent": 2, "not_accepted": 2, "verified": 3}


class PledgeError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


def _plain(text: str) -> str:
    if TAG.search(text) or any(ord(c) < 32 and c not in "\n\t" for c in text):
        raise PledgeError("Use plain text only. HTML is not allowed.")
    return text


# ----------------------------------------------------------------------------- pledges

def pledge_status(entry, now=None) -> str:
    now = now or timezone.now()
    if entry.proof_sent_at is None:
        return "doing" if now <= entry.due_at else "expired"
    return PLEDGE_STATUS[entry.contribution.status if entry.contribution_id else ST.PENDING]


def _photo_url(photo) -> str | None:
    if not photo:
        return None
    try:
        return photo.url
    except ValueError:
        return None


def pledge_json(entry, now=None) -> dict:
    """Expects `entry.contribution` to be loaded."""
    now = now or timezone.now()
    status = pledge_status(entry, now)
    ch = catalog.get_challenge(entry.challenge_ref) or {}
    return {
        "id": entry.id, "challengeId": entry.challenge_ref, "title": entry.title, "days": entry.days, "cause": entry.pillar or None,
        "proofHint": ch.get("proof", ""), "status": status, "step": STEP[status],
        "takenAt": entry.taken_at.isoformat(), "dueAt": entry.due_at.isoformat(),
        "daysLeft": max(0, math.ceil((entry.due_at - now).total_seconds() / 86400)) if status == "doing" else 0,
        "proof": entry.proof_text or None, "proofPhoto": _photo_url(entry.proof_photo),
        "proofSentAt": entry.proof_sent_at.isoformat() if entry.proof_sent_at else None,
    }


def take_pledge(member, challenge_ref) -> PledgeEntry:
    ch = catalog.get_challenge(challenge_ref)
    if ch is None:
        raise PledgeError("That challenge was not found.", 404)
    now = timezone.now()
    open_now = PledgeEntry.objects.filter(member=member, proof_sent_at__isnull=True, due_at__gte=now).count()
    if open_now >= MAX_OPEN_PLEDGES:
        raise PledgeError(f"You are already doing {MAX_OPEN_PLEDGES} pledges. Finish one first.", 409)
    try:
        with transaction.atomic():
            return PledgeEntry.objects.create(
                member=member, challenge_ref=challenge_ref, title=ch["title"], days=ch["days"],
                pillar=ch["cause"] if ch["cause"] in Pillar.values else "", due_at=now + timedelta(days=ch["days"]),
            )
    except IntegrityError:
        raise PledgeError("You already took this pledge.", 409)


def send_proof(member, entry_id, proof, photo_bytes) -> PledgeEntry:
    entry = PledgeEntry.objects.filter(pk=entry_id, member=member).first()
    if entry is None:
        raise PledgeError("Pledge not found.", 404)
    if entry.proof_sent_at is not None:
        raise PledgeError("You already sent your proof.", 409)
    now = timezone.now()
    if now > entry.due_at:
        raise PledgeError("The deadline for this pledge has passed.", 409)
    proof = _plain((proof or "").strip())
    if not MIN_PROOF <= len(proof) <= MAX_PROOF:
        raise PledgeError(f"Describe what you did in {MIN_PROOF} to {MAX_PROOF} characters.")
    if not photo_bytes:
        raise PledgeError("Attach a photo as proof.")
    try:
        photo_jpeg = normalise_proof_photo(photo_bytes)
    except ProofPhotoError as e:
        raise PledgeError(str(e))
    if too_many_pending(member):
        raise PledgeError("You have too many items waiting for verification.", 429)
    entry.proof_photo.save("proof.jpg", ContentFile(photo_jpeg), save=False)  # writes the file, picks the random name
    with transaction.atomic():
        c = record_activity(member, K.CAMPAIGN, title=entry.title, source=S.PLEDGE, pillar=entry.pillar, status=ST.PENDING)
        # only the first of two simultaneous sends gets through; the other rolls the ledger row back
        updated = PledgeEntry.objects.filter(pk=entry.pk, proof_sent_at__isnull=True).update(
            proof_text=proof, proof_photo=entry.proof_photo.name, proof_sent_at=now, contribution=c,
        )
        if not updated:
            raise PledgeError("You already sent your proof.", 409)
    return PledgeEntry.objects.select_related("contribution").get(pk=entry.pk)


# ----------------------------------------------------------------------------- skill offers

def offer_json(o) -> dict:
    """Expects `o.contribution` to be loaded."""
    status = {ST.PENDING: "pending", ST.VERIFIED: "verified", ST.REJECTED: "not_accepted"}[o.contribution.status]
    return {"id": o.id, "requestId": o.request_ref, "title": o.title, "org": o.org, "skill": o.skill, "status": status,
            "offeredAt": o.created_at.isoformat()}


def make_offer(member, request_ref) -> SkillOffer:
    req = catalog.get_skill_request(request_ref)
    if req is None:
        raise PledgeError("That request was not found.", 404)
    if SkillOffer.objects.filter(member=member, contribution__status=ST.PENDING).count() >= MAX_OPEN_OFFERS:
        raise PledgeError(f"You already have {MAX_OPEN_OFFERS} offers waiting. Wait for a coordinator first.", 409)
    if too_many_pending(member):
        raise PledgeError("You have too many items waiting for verification.", 429)
    try:
        with transaction.atomic():
            c = record_activity(member, K.SKILL, title=req["title"], source=S.SELF_REPORT, status=ST.PENDING)
            return SkillOffer.objects.create(member=member, request_ref=request_ref, title=req["title"], org=req["org"],
                                             skill=req["skill"], contribution=c)
    except IntegrityError:
        raise PledgeError("You already sent an offer for this request.", 409)
