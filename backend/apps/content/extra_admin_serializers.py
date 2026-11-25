"""Admin write serializers for the content added for the newest frontend. Same rules as admin_serializers.py: explicit
fields (never '__all__'), camelCase keys, plain text only."""
import re

from rest_framework import serializers

from .admin_serializers import COUNT, AdminModelSerializer, CleanCharField, pick
from .models import (
    EventDispatch, GrowthPoint, Initiative, MapMarker, MissionBrief, PillarDef, TeachingSession, WireItem,
)

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
PERIOD = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$", re.ASCII)
MAX_LINES = 12


class LineList(serializers.ListField):
    """A short list of plain-text lines (route steps, safety notes, checklist labels)."""

    def __init__(self, **kwargs):
        kwargs.setdefault("child", CleanCharField(max_length=200))
        kwargs.setdefault("max_length", MAX_LINES)
        kwargs.setdefault("required", False)
        super().__init__(**kwargs)


class PillarDefAdminSerializer(AdminModelSerializer):
    class Meta:
        model = PillarDef
        fields = ("id", "slug", "label", "color", "icon", "order", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"order": COUNT}

    def validate_color(self, value):
        if not HEX.match(value):
            raise serializers.ValidationError("Use a colour like #2563eb.")
        return value

    def validate(self, attrs):
        if self.instance is not None and "slug" in attrs and attrs["slug"] != self.instance.slug:
            raise serializers.ValidationError({"slug": "The id cannot be changed once created."})
        return attrs


class InitiativeAdminSerializer(AdminModelSerializer):
    class Meta:
        model = Initiative
        fields = ("id", "title", "pillar", "location", "lat", "lng", "description", "order", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"order": COUNT, "description": {"max_length": 1000}}

    def validate_pillar(self, value):
        if not PillarDef.objects.filter(slug=value).exists():
            raise serializers.ValidationError("Choose one of the pillars (create it first).")
        return value


class MapMarkerAdminSerializer(AdminModelSerializer):
    class Meta:
        model = MapMarker
        fields = ("id", "lat", "lng", "type", "title", "details", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")


class GrowthPointAdminSerializer(AdminModelSerializer):
    class Meta:
        model = GrowthPoint
        fields = ("id", "period", "total_members", "active_volunteers", "missions", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"total_members": COUNT, "active_volunteers": COUNT, "missions": COUNT}

    def validate_period(self, value):
        if not PERIOD.match(value):
            raise serializers.ValidationError("Use a month like 2026-08.")
        return value

    def validate(self, attrs):
        total, active = pick(self, attrs, "total_members"), pick(self, attrs, "active_volunteers")
        if total is not None and active is not None and active > total:
            raise serializers.ValidationError({"activeVolunteers": "Cannot exceed totalMembers."})
        return attrs


class MissionBriefAdminSerializer(AdminModelSerializer):
    route = LineList()
    safety = LineList()
    ready = LineList()

    class Meta:
        model = MissionBrief
        fields = ("id", "mission", "objective", "meetup", "time", "gear", "bring", "lead", "mix", "route", "safety",
                  "ready", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"objective": {"max_length": 600}}


class EventDispatchAdminSerializer(AdminModelSerializer):
    class Meta:
        model = EventDispatch
        fields = ("id", "event", "tag", "verb", "note", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")


class WireItemAdminSerializer(AdminModelSerializer):
    class Meta:
        model = WireItem
        fields = ("id", "kind", "place", "text", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")


class TeachingSessionAdminSerializer(AdminModelSerializer):
    class Meta:
        model = TeachingSession
        fields = ("id", "event", "date", "village", "school", "subject", "topic", "volunteers", "children", "time",
                  "status", "order", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"volunteers": {"max_value": 5000}, "children": {"max_value": 5000}, "order": COUNT}


class SiteContentBodySerializer(serializers.Serializer):
    data = serializers.JSONField()
    placeholder = serializers.BooleanField(required=False, default=False)


class LegendYearSerializer(serializers.Serializer):
    newYear = serializers.CharField(max_length=7)
