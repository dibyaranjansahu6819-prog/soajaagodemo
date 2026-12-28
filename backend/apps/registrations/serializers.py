import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db.models import Case, Count, IntegerField, OuterRef, Q, Subquery, Value, When
from django.db.models.functions import Coalesce
from rest_framework import serializers

from .models import CampaignJoin, EventRegistration, SquadClaim

CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")


def with_position(queryset, parent_field):
    """Adds `position`: 1-based place in the waitlist (oldest first), NULL when not waitlisted."""
    model = queryset.model
    older = (
        model.objects.filter(**{parent_field: OuterRef(parent_field)}, status="WAITLISTED")
        .filter(Q(queued_at__lt=OuterRef("queued_at")) | Q(queued_at=OuterRef("queued_at"), id__lt=OuterRef("id")))
        .order_by().values(parent_field).annotate(c=Count("id")).values("c")
    )
    return queryset.annotate(position=Case(
        When(status="WAITLISTED", then=Coalesce(Subquery(older, output_field=IntegerField()), Value(0)) + 1),
        default=None, output_field=IntegerField(),
    ))


class EventRegistrationSerializer(serializers.ModelSerializer):
    eventId = serializers.IntegerField(source="event_id", read_only=True)
    position = serializers.IntegerField(read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    answers = serializers.JSONField(read_only=True)

    class Meta:
        model = EventRegistration
        fields = ["id", "eventId", "status", "position", "createdAt", "answers"]
        read_only_fields = fields


class SquadClaimSerializer(serializers.ModelSerializer):
    missionId = serializers.IntegerField(source="mission_id", read_only=True)
    position = serializers.IntegerField(read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = SquadClaim
        fields = ["id", "missionId", "role", "status", "position", "createdAt"]
        read_only_fields = fields


class CampaignJoinSerializer(serializers.ModelSerializer):
    campaignId = serializers.IntegerField(source="campaign_id", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = CampaignJoin
        fields = ["id", "campaignId", "createdAt"]
        read_only_fields = fields


class ClaimInputSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=SquadClaim.Role.choices)


class AnswersInputSerializer(serializers.Serializer):
    """Validates a member's submitted answers against one event's custom registration
    questions (content.Event.reg_fields, copied there from a PosterRequest on approval)."""
    answers = serializers.DictField(required=False, default=dict)

    def validate_answers(self, value):
        cleaned = {}
        for field in self.context["reg_fields"]:
            label = field["label"]
            raw = value.get(label)
            blank = raw is None or str(raw).strip() == ""
            if field.get("required") and blank:
                raise serializers.ValidationError(f'"{label}" is required.')
            if blank:
                continue
            raw = str(raw).strip()
            if len(raw) > 300 or CONTROL_CHARS.search(raw) or "<" in raw:
                raise serializers.ValidationError(f'"{label}" is not a valid answer.')
            if field["type"] == "number" and not re.fullmatch(r"-?\d+(\.\d+)?", raw):
                raise serializers.ValidationError(f'"{label}" must be a number.')
            if field["type"] == "choice" and raw not in field.get("choices", []):
                raise serializers.ValidationError(f'"{label}" must be one of the given options.')
            if field["type"] == "email":
                try:
                    validate_email(raw)
                except DjangoValidationError:
                    raise serializers.ValidationError(f'"{label}" must be a valid email address.')
            if field["type"] == "phone":
                raw = re.sub(r"[\s-]", "", raw)
                if not PHONE_RE.match(raw):
                    raise serializers.ValidationError(f'"{label}" must be a valid phone number (10 to 15 digits).')
            cleaned[label] = raw
        return cleaned
