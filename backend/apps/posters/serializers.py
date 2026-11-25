import re

from django.utils import timezone
from django.utils.html import strip_tags
from rest_framework import serializers

from apps.accounts.profiles import display_name
from .models import PosterRequest
from .uploads import validate_poster_image

CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
BUTTON_LABELS = ["Register", "Explore", "Join mission", "Donate items", "Learn more"]


def clean_text(value):
    """Plain text only: tags stripped, control characters removed, whitespace tidied."""
    return re.sub(r"\s+", " ", strip_tags(CONTROL_CHARS.sub("", str(value)))).strip()


class PosterRequestSerializer(serializers.ModelSerializer):
    """camelCase JSON. status / createdAt / decidedAt are read-only; created_by and
    decided_by are never accepted from the client."""
    image = serializers.FileField(validators=[validate_poster_image])
    headline = serializers.CharField(max_length=120)
    description = serializers.CharField(max_length=160, required=False, allow_blank=True)
    venue = serializers.CharField(max_length=200, required=False, allow_blank=True)
    contact = serializers.CharField(max_length=50, required=False, allow_blank=True)
    date = serializers.DateField(required=False, allow_null=True)
    time = serializers.TimeField(required=False, allow_null=True)
    buttonLabel = serializers.ChoiceField(source="button_label", choices=BUTTON_LABELS, required=False)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    decidedAt = serializers.DateTimeField(source="decided_at", read_only=True)
    rejectReason = serializers.CharField(source="reject_reason", read_only=True)

    class Meta:
        model = PosterRequest
        fields = [
            "id", "image", "headline", "description", "date", "time", "venue", "contact",
            "buttonLabel", "status", "createdAt", "decidedAt", "rejectReason",
        ]
        read_only_fields = ["id", "status"]

    def validate_headline(self, value):
        value = clean_text(value)
        if not value:
            raise serializers.ValidationError("This field may not be blank.")
        return value

    def validate_description(self, value):
        return clean_text(value)

    def validate_venue(self, value):
        return clean_text(value)

    def validate_contact(self, value):
        return clean_text(value)

    def validate_date(self, value):
        if value and value < timezone.localdate():
            raise serializers.ValidationError("Date cannot be in the past.")
        return value


class PosterAdminSerializer(PosterRequestSerializer):
    """What the main admin sees: the poster plus who sent it and the linked Event."""
    submittedBy = serializers.SerializerMethodField()
    eventId = serializers.IntegerField(source="event_id", read_only=True)

    class Meta(PosterRequestSerializer.Meta):
        fields = PosterRequestSerializer.Meta.fields + ["submittedBy", "eventId"]
        read_only_fields = fields

    def get_submittedBy(self, obj):
        return display_name(obj.created_by)


class RejectSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)

    def validate_reason(self, value):
        value = clean_text(value)
        if not value:
            raise serializers.ValidationError("A reason is required.")
        return value
