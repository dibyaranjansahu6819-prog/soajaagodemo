"""
Admin write serializers (task 2.3).

- Fields are listed explicitly in every Meta.fields (never '__all__').
- JSON keys are camelCase (the frontend's names); `AdminModelSerializer` renames the
  snake_case model fields, so validation errors use the camelCase names too.
- Every text field is stripped of markup and control characters (CleanCharField).
- No points, scores, ranks or rewards anywhere (v3).
"""
import re

from django.db import models
from django.utils import timezone
from rest_framework import serializers

from . import cohort
from .models import (
    Campaign, Event, GalleryItem, Legend, Mission, PlatformSetting, Pledge, SiteStat,
    SkillRequest, SOSAlert, TeamMember, Video,
)
from .validators import (
    clean_text, parse_display_date, parse_youtube_id, validate_image_file, validate_media_url,
)

MAX_COUNT = 10_000_000
MAX_STAT = 10**12


def camel(name):
    head, *rest = name.split("_")
    return head + "".join(p.title() for p in rest)


class CleanCharField(serializers.CharField):
    """CharField that stores plain text only."""
    multiline = False

    def to_internal_value(self, data):
        value = clean_text(super().to_internal_value(data), self.multiline)
        if not value and not self.allow_blank:
            self.fail("blank")
        return value


class CleanTextField(CleanCharField):
    multiline = True


class FlexibleDateField(serializers.DateField):
    """Accepts '2027-11-15' and the frontend's '15 Nov 2027'; always returns ISO."""

    def to_internal_value(self, value):
        return parse_display_date(value)


class AdminModelSerializer(serializers.ModelSerializer):
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.CharField: CleanCharField,
        models.TextField: CleanTextField,
    }

    def get_fields(self):
        fields = super().get_fields()
        renamed = {}
        for name, field in fields.items():
            key = camel(name)
            if key != name and field.source is None:
                field.source = name
            renamed[key] = field
        return renamed


MEDIA_URL = {"validators": [validate_media_url], "required": False}
IMAGE = {"required": False, "allow_null": True, "validators": [validate_image_file]}
COUNT = {"max_value": MAX_COUNT}


def pick(serializer, attrs, name):
    """Value being saved for `name`: the incoming one, else what the instance already has."""
    if name in attrs:
        return attrs[name]
    return getattr(serializer.instance, name, None)


class EventAdminSerializer(AdminModelSerializer):
    class Meta:
        model = Event
        fields = (
            "id", "title", "description", "status", "image", "image_url", "date", "start_time",
            "end_time", "venue", "contact", "category", "action_label", "action_route",
            "volunteers_current", "volunteers_total", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "image": IMAGE,
            "image_url": MEDIA_URL,
            "action_route": MEDIA_URL,
            "volunteers_current": {**COUNT, "required": False},
            "volunteers_total": {**COUNT, "required": False},
        }

    def validate_contact(self, value):
        if not re.fullmatch(r"[0-9+()\-. ]{0,50}", value):
            raise serializers.ValidationError("Use digits, spaces and + - ( ) only.")
        return value

    def validate(self, attrs):
        start, end = pick(self, attrs, "start_time"), pick(self, attrs, "end_time")
        if start and end and end <= start:
            raise serializers.ValidationError({"endTime": "End time must be after the start time."})
        cur, tot = pick(self, attrs, "volunteers_current"), pick(self, attrs, "volunteers_total")
        if cur is not None and tot is not None and cur > tot:
            raise serializers.ValidationError({"volunteersCurrent": "Cannot exceed volunteersTotal."})
        if (attrs.get("status") == Event.Status.LIVE and self.instance is not None
                and self.instance.status == Event.Status.COMPLETED):
            raise serializers.ValidationError({"status": "A completed event cannot be set LIVE."})
        return attrs


class MissionAdminSerializer(AdminModelSerializer):
    volunteers_current = serializers.SerializerMethodField(method_name="get_volunteers_current")

    class Meta:
        model = Mission
        fields = (
            "id", "title", "description", "status", "image", "image_url", "pillar", "location",
            "start_date", "end_date", "volunteers_current", "volunteers_total",
            "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "image": IMAGE,
            "image_url": MEDIA_URL,
            "volunteers_total": COUNT,
        }

    def get_volunteers_current(self, obj):
        # Report the actual active squad size; the legacy model field is not updated by mission signups.
        if hasattr(obj, "claimed_count"):
            return obj.claimed_count
        from apps.registrations.models import SquadClaim

        return SquadClaim.objects.filter(mission=obj, status=SquadClaim.Status.CLAIMED).count()

    def validate(self, attrs):
        start, end = pick(self, attrs, "start_date"), pick(self, attrs, "end_date")
        if start and end and end < start:
            raise serializers.ValidationError({"endDate": "End date cannot be before the start date."})
        cur, tot = pick(self, attrs, "volunteers_current"), pick(self, attrs, "volunteers_total")
        if cur is not None and tot is not None and cur > tot:
            raise serializers.ValidationError({"volunteersCurrent": "Cannot exceed volunteersTotal."})
        return attrs


class SOSAlertAdminSerializer(AdminModelSerializer):
    class Meta:
        model = SOSAlert
        fields = (
            "id", "active", "type", "message", "location", "resolved_at", "responded_count",
            "created_at", "updated_at",
        )
        read_only_fields = ("id", "resolved_at", "responded_count", "created_at", "updated_at")
        extra_kwargs = {"message": {"max_length": 1000}}


class SOSBroadcastSerializer(AdminModelSerializer):
    """Body of POST /admin/sos/broadcast/. All three are required."""

    class Meta:
        model = SOSAlert
        fields = ("type", "message", "location")
        extra_kwargs = {"message": {"max_length": 1000}}


class GalleryItemAdminSerializer(AdminModelSerializer):
    class Meta:
        model = GalleryItem
        fields = (
            "id", "image", "image_url", "title", "category", "pillar", "description", "event",
            "year", "order", "placement", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "image": IMAGE,
            "image_url": MEDIA_URL,
            "year": {"min_value": 1990, "max_value": 2100},
            "order": COUNT,
        }

    def validate(self, attrs):
        if self.instance is None and not attrs.get("image") and not attrs.get("image_url"):
            raise serializers.ValidationError({"imageUrl": "Upload an image or give an imageUrl."})
        return attrs


class LegendAdminSerializer(AdminModelSerializer):
    """Honour wall entry: no score or rank. `order` is display order only."""

    class Meta:
        model = Legend
        fields = (
            "id", "name", "org", "dept_badge", "avatar", "avatar_url", "hours", "missions",
            "quote", "order", "cohort", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "avatar": IMAGE,
            "avatar_url": MEDIA_URL,
            "hours": COUNT,
            "missions": COUNT,
            "order": COUNT,
        }

    def validate_cohort(self, value):
        if value and not cohort.is_valid(value):
            raise serializers.ValidationError("Use an academic year like 2026-27, or leave it blank for the current year.")
        return value


class TeamMemberAdminSerializer(AdminModelSerializer):
    """A person on the About page's "Meet Our Team". Name, designation and group are required; the photo is optional.
    `order` is display order only (new people go to the end)."""

    class Meta:
        model = TeamMember
        fields = ("id", "name", "designation", "group", "photo", "order", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"photo": IMAGE, "order": {**COUNT, "required": False}}


class TeamGroupRenameSerializer(serializers.Serializer):
    """Rename a group: every person in `fromName` moves to `to` (an existing name merges the two groups)."""
    fromName = CleanCharField(max_length=120)
    to = CleanCharField(max_length=120)


class TeamReorderSerializer(serializers.Serializer):
    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), allow_empty=False, max_length=500
    )

    def validate_ids(self, value):
        if len(set(value)) != len(value):
            raise serializers.ValidationError("Each team member id may appear only once.")
        return value


class VideoAdminSerializer(AdminModelSerializer):
    """Send `youtubeUrl` (watch, youtu.be, embed, shorts, live URL or a bare id); the
    11-character `youtubeId` is extracted and returned."""
    youtubeUrl = serializers.CharField(write_only=True, required=False, max_length=300)

    class Meta:
        model = Video
        fields = (
            "id", "youtubeUrl", "youtube_id", "title", "description", "tag", "date", "order",
            "created_at", "updated_at",
        )
        read_only_fields = ("id", "youtube_id", "created_at", "updated_at")
        extra_kwargs = {"order": {**COUNT, "required": False}}

    def validate_youtubeUrl(self, value):
        video_id = parse_youtube_id(value)
        if not video_id:
            raise serializers.ValidationError(
                "Enter a YouTube link (youtube.com/watch?v=..., youtu.be/..., or an embed link)."
            )
        return video_id

    def validate(self, attrs):
        if self.instance is None and "youtubeUrl" not in attrs:
            raise serializers.ValidationError({"youtubeUrl": "This field is required."})
        video_id = attrs.pop("youtubeUrl", None)
        if video_id:
            clash = Video.objects.filter(youtube_id=video_id)
            if self.instance is not None:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                raise serializers.ValidationError({"youtubeUrl": "This video is already in the library."})
            attrs["youtube_id"] = video_id
        return attrs


class VideoReorderSerializer(serializers.Serializer):
    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), allow_empty=False, max_length=500
    )

    def validate_ids(self, value):
        if len(set(value)) != len(value):
            raise serializers.ValidationError("Each video id may appear only once.")
        return value


class PledgeAdminSerializer(AdminModelSerializer):
    """Public pledge card. No points, rewards or score."""

    class Meta:
        model = Pledge
        fields = (
            "id", "name", "role", "avatar", "avatar_url", "date", "category", "category_emoji",
            "pledge", "initial_likes", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {
            "avatar": IMAGE,
            "avatar_url": MEDIA_URL,
            "date": {"required": False},
            "initial_likes": COUNT,
            "pledge": {"max_length": 1000},
        }

    def validate(self, attrs):
        if self.instance is None and "date" not in attrs:
            attrs["date"] = timezone.localdate()
        return attrs


class SiteStatAdminSerializer(AdminModelSerializer):
    class Meta:
        model = SiteStat
        fields = ("id", "key", "label", "value", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"value": {"min_value": 0, "max_value": MAX_STAT}}


class PlatformSettingAdminSerializer(AdminModelSerializer):
    exam_freeze_resume_date = FlexibleDateField(required=False, allow_null=True)

    class Meta:
        model = PlatformSetting
        fields = ("exam_freeze_active", "exam_freeze_resume_date", "legends_year", "updated_at")
        read_only_fields = ("legends_year", "updated_at")  # the year only moves through legends/annual-reset/

    def validate(self, attrs):
        active = pick(self, attrs, "exam_freeze_active")
        resume = pick(self, attrs, "exam_freeze_resume_date")
        if active and resume and resume < timezone.localdate():
            raise serializers.ValidationError(
                {"examFreezeResumeDate": "The resume date cannot be in the past while the freeze is active."}
            )
        return attrs


class CampaignAdminSerializer(AdminModelSerializer):
    class Meta:
        model = Campaign
        fields = (
            "id", "title", "cause", "goal", "progress", "ends", "image", "image_url",
            "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"image": IMAGE, "image_url": MEDIA_URL}


class SkillRequestAdminSerializer(AdminModelSerializer):
    class Meta:
        model = SkillRequest
        fields = (
            "id", "skill", "title", "org", "effort", "mode", "deadline", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
