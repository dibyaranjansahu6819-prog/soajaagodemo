"""Activity ledger (task 3.1).

There is NO JAAGO score and no points any more. A member's profile shows what was
verified: events attended (QR-scanned by the organiser), hours, donations, skill work.
Clients can never write `status`, `verified_by` or `source`; only server code does.
"""
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from config.storage import proof_storage


class Pillar(models.TextChoices):
    SELF = "Self-Refinement"
    VILLAGE = "Village Development"
    EDUCATION = "Education"
    ENVIRONMENT = "Environment"
    HEALTH = "Health"
    ADDICTION = "Deliverance from Addiction"
    CUSTOMS = "Eradication of Evil Customs"
    WOMEN = "Women Empowerment"


class Contribution(models.Model):
    # Same five types the frontend uses (src/member/memberImpact.ts ContributionType)
    class Kind(models.TextChoices):
        MISSION = "mission"
        EVENT = "event"
        DONATION = "donation"
        SKILL = "skill"
        CAMPAIGN = "campaign"

    class Status(models.TextChoices):
        PENDING = "PENDING"
        VERIFIED = "VERIFIED"
        REJECTED = "REJECTED"

    class Source(models.TextChoices):
        QR_SCAN = "qr"        # organiser scanned the member's rotating QR at the venue
        MANUAL = "manual"     # attendance admin marked them present by hand (dead phone); reason in review_note
        SELF_REPORT = "self"  # member logged it; waits for an admin
        DESK = "desk"         # donation desk
        PLEDGE = "pledge"     # pledge challenge proof
        ADMIN = "admin"       # entered by an admin

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="contributions")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    source = models.CharField(max_length=8, choices=Source.choices, default=Source.SELF_REPORT)  # "manual" is 6 chars
    title = models.CharField(max_length=200)
    pillar = models.CharField(max_length=40, choices=Pillar.choices, blank=True)
    hours = models.DecimalField(max_digits=4, decimal_places=1, default=0)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    event = models.ForeignKey("content.Event", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    occurred_on = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    review_note = models.CharField(max_length=200, blank=True)  # why an admin rejected it (optional)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["member", "status"]),     # a member's own impact
            models.Index(fields=["status", "created_at"]),  # the admin verification queue
            models.Index(fields=["event", "source", "created_at"]),  # check-in count for one event
            models.Index(fields=["source", "created_at"]),           # today's check-ins across all events
        ]
        constraints = [
            # one check-in (scanned OR by hand) per member per event, enforced by the database
            models.UniqueConstraint(
                fields=["member", "event"], condition=Q(source__in=["qr", "manual"]), name="uniq_checkin_member_event"
            ),
            models.CheckConstraint(condition=Q(hours__gte=0, hours__lte=24), name="contribution_hours_0_24"),
        ]

    def __str__(self):
        return f"{self.member_id} {self.kind} {self.status}"


class GameCompletion(models.Model):
    """One counted game finish. Unique per (member, game, day), so replays add nothing."""

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="game_completions")
    game = models.CharField(max_length=10)  # quiz | riddle | sprint | memory
    day = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "game", "day"], name="uniq_game_member_day")]


class WeeklyGamePoints(models.Model):
    """A member's game points for one Monday-Sunday week, kept up to date on every completion.

    This is what makes the leaderboard scale: ranking is an indexed lookup on this table, never a
    sum over every completion of every member.
    """

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="weekly_game_points")
    week_start = models.DateField()  # the Monday
    points = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "week_start"], name="uniq_weekly_points_member_week")]
        indexes = [models.Index(fields=["week_start", "-points", "member"], name="weekly_points_rank_idx")]


class Donation(models.Model):
    """Details of a donation Contribution (what, how many, where it is dropped off).

    The admin donation desk and the "items donated" counter read these; the Contribution row
    carries the status. Categories and drop points mirror src/member/memberImpact.ts.
    """

    class Category(models.TextChoices):
        BOOKS = "books"
        CLOTHES = "clothes"
        STATIONERY = "stationery"
        TOYS = "toys"
        PLANTS = "plants"
        OTHER = "other"

    contribution = models.OneToOneField(Contribution, on_delete=models.CASCADE, related_name="donation")
    category = models.CharField(max_length=12, choices=Category.choices)
    quantity = models.PositiveSmallIntegerField()
    description = models.CharField(max_length=80, blank=True)
    drop_point = models.CharField(max_length=80)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(quantity__gte=1, quantity__lte=500), name="donation_qty_1_500")]


# ============================================================================ pledge challenges and skill offers (3.11)

def pledge_proof_photo_upload_path(instance, filename):
    """A random name under media/pledge_proofs/, never the member's own filename."""
    return f"pledge_proofs/{uuid.uuid4().hex}.jpg"


class PledgeEntry(models.Model):
    """A member took a pledge challenge: "do it on your own time and send simple proof" (Learn & Act, Pledges).

    The steps on screen are Pledge taken, Doing it, Proof sent, Verified. They are worked out from the dates and
    from the status of the linked ledger row, so nothing has to be kept in step by hand."""

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="pledges")
    challenge_ref = models.CharField(max_length=20)   # the challenge's id in the catalog (catalog.py)
    title = models.CharField(max_length=120)          # copied at the time, so later edits do not rewrite history
    days = models.PositiveSmallIntegerField()
    pillar = models.CharField(max_length=40, blank=True)
    taken_at = models.DateTimeField(auto_now_add=True)
    due_at = models.DateTimeField()
    proof_text = models.CharField(max_length=300, blank=True)
    proof_photo = models.ImageField(upload_to=pledge_proof_photo_upload_path, storage=proof_storage, blank=True, max_length=255)
    proof_sent_at = models.DateTimeField(null=True, blank=True)
    contribution = models.OneToOneField(Contribution, null=True, blank=True, on_delete=models.SET_NULL, related_name="pledge_entry")

    class Meta:
        ordering = ["-taken_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["member", "challenge_ref"], name="uniq_pledge_member_challenge")]


class LearningProgress(models.Model):
    """The Learn tab's personal progress (best Math Sprint score, skill bites and manuals read, learning paths,
    Memory Match levels, day streaks), kept so it follows the member from phone to laptop.

    NOTHING IN HERE EARNS ANYTHING. Points that count (the game leaderboard) live in GameCompletion and cannot be
    set from this document; "learning pts" in Memory Match are practice only. So the document is validated for
    shape and size, never trusted for rank. `version` guards against two devices overwriting each other."""

    member = models.OneToOneField("accounts.MemberProfile", on_delete=models.CASCADE, related_name="learning")
    data = models.JSONField(default=dict)
    version = models.PositiveIntegerField(default=1)
    updated_at = models.DateTimeField(auto_now=True)


class SkillOffer(models.Model):
    """A member offered their skill for a request ("Offer sent"). It waits in the verification queue as a
    pending skill contribution until the coordinator approves what was delivered."""

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="skill_offers")
    request_ref = models.CharField(max_length=20)
    title = models.CharField(max_length=200)
    org = models.CharField(max_length=80)
    skill = models.CharField(max_length=30)
    contribution = models.OneToOneField(Contribution, on_delete=models.CASCADE, related_name="skill_offer")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["member", "request_ref"], name="uniq_offer_member_request")]


class PillarTotal(models.Model):
    """Running totals of VERIFIED contributions per pillar, for the admin analytics. Kept up to date with F() in the same
    transaction that verifies a row (see totals.py), so no request ever has to add up the whole ledger. Rows without a
    pillar are not counted. Only ever grows: a verified item is never un-verified."""

    pillar = models.CharField(max_length=40, unique=True, blank=True)
    items = models.PositiveBigIntegerField(default=0)
    hours = models.DecimalField(max_digits=12, decimal_places=1, default=0)
