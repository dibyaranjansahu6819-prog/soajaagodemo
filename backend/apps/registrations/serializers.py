from django.db.models import Case, Count, IntegerField, OuterRef, Q, Subquery, Value, When
from django.db.models.functions import Coalesce
from rest_framework import serializers

from .models import CampaignJoin, EventRegistration, SquadClaim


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

    class Meta:
        model = EventRegistration
        fields = ["id", "eventId", "status", "position", "createdAt"]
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
