from django.conf import settings
from django.db import models
from django.utils import timezone


class _Base(models.Model):
    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True


class _Queued(_Base):
    # Waitlist order. Reset when someone re-joins after leaving, so they go to the back.
    queued_at = models.DateTimeField(default=timezone.now)

    class Meta:
        abstract = True


class EventRegistration(_Queued):
    class Status(models.TextChoices):
        REGISTERED = "REGISTERED"
        WAITLISTED = "WAITLISTED"
        CANCELLED = "CANCELLED"

    event = models.ForeignKey("content.Event", on_delete=models.CASCADE, related_name="+")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.WAITLISTED)
    # The member's answers to the event's custom registration questions, if any: {label: value}.
    answers = models.JSONField(default=dict, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "event"], name="uniq_member_event")]
        indexes = [
            models.Index(fields=["member", "status"]),
            models.Index(fields=["event", "status"]),
        ]


class SquadClaim(_Queued):
    class Status(models.TextChoices):
        CLAIMED = "CLAIMED"
        WAITLISTED = "WAITLISTED"
        LEFT = "LEFT"

    class Role(models.TextChoices):  # keys match the frontend FIELD_ROLES
        GROUND = "ground"
        MEDIA = "media"
        FIRSTAID = "firstaid"
        LOGISTICS = "logistics"

    mission = models.ForeignKey("content.Mission", on_delete=models.CASCADE, related_name="+")
    role = models.CharField(max_length=10, choices=Role.choices)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.WAITLISTED)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "mission"], name="uniq_member_mission")]
        indexes = [
            models.Index(fields=["member", "status"]),
            models.Index(fields=["mission", "status"]),
        ]


class CampaignJoin(_Base):
    campaign = models.ForeignKey("content.Campaign", on_delete=models.CASCADE, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "campaign"], name="uniq_member_campaign")]
