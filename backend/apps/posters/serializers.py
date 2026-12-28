import re

from django.utils import timezone
from django.utils.html import strip_tags
from rest_framework import serializers

from apps.accounts.profiles import display_name
from .models import PosterRequest
from .uploads import validate_poster_image

CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
BUTTON_LABELS = ["Register", "Explore", "Join mission", "Donate items", "Learn more"]
REG_FIELD_TYPES = ["text", "number", "choice", "email", "phone"]
MAX_REG_FIELDS = 10

# Every event's registration form always asks these three, correctly formatted and required,
# whether or not the local admin added any questions of their own. Not editable or removable
# from "New poster update" — always prepended in PosterRequestSerializer.validate().
BASELINE_FIELDS = [
    {"label": "Full name", "type": "text", "required": True},
    {"label": "Email", "type": "email", "required": True},
    {"label": "Phone number", "type": "phone", "required": True},
]
BASELINE_LABELS = {f["label"].lower() for f in BASELINE_FIELDS}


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
    # Sent as a JSON-encoded string in the multipart body (same request as the image).
    regFields = serializers.JSONField(source="reg_fields", required=False, binary=True)

    class Meta:
        model = PosterRequest
        fields = [
            "id", "image", "headline", "description", "date", "time", "venue", "contact",
            "buttonLabel", "status", "createdAt", "decidedAt", "rejectReason", "regFields",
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

    def validate_regFields(self, value):
        """The local admin's own extra questions, on top of the baseline name/email/phone
        (prepended in validate() below, regardless of what is submitted here)."""
        if not value:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Must be a list of questions.")
        if len(value) > MAX_REG_FIELDS:
            raise serializers.ValidationError(f"At most {MAX_REG_FIELDS} questions.")
        cleaned = []
        for item in value:
            if not isinstance(item, dict):
                raise serializers.ValidationError("Each question must be an object.")
            label = clean_text(item.get("label", ""))
            if not label or label.lower() in BASELINE_LABELS:
                continue  # blank, or duplicates a baseline question: dropped, not an error
            if len(label) > 120:
                raise serializers.ValidationError("A question label is too long.")
            field_type = item.get("type")
            if field_type not in REG_FIELD_TYPES:
                raise serializers.ValidationError("A question's type must be text, number, choice, email or phone.")
            cleaned_item = {"label": label, "type": field_type, "required": bool(item.get("required", False))}
            if field_type == "choice":
                choices = [clean_text(c) for c in (item.get("choices") or [])]
                choices = [c for c in choices if c]
                if not (2 <= len(choices) <= 10):
                    raise serializers.ValidationError("A choice question needs 2 to 10 options.")
                cleaned_item["choices"] = choices
            cleaned.append(cleaned_item)
        return cleaned

    def validate(self, attrs):
        attrs["reg_fields"] = BASELINE_FIELDS + attrs.get("reg_fields", [])
        return attrs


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
