"""Read-only serializers for the content added for the newest frontend. Plain Serializers (never ModelSerializer) so nothing
here can write, explicit fields, camelCase keys that match the frontend types."""
import datetime as dt

from rest_framework import serializers

from .serializers import MONTHS, relative_time


class PillarDefSerializer(serializers.Serializer):
    id = serializers.CharField(source="slug", read_only=True)
    label = serializers.CharField(read_only=True)
    color = serializers.CharField(read_only=True)
    icon = serializers.CharField(read_only=True)


class InitiativeSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    title = serializers.CharField(read_only=True)
    pillar = serializers.CharField(read_only=True)
    location = serializers.CharField(read_only=True)
    lat = serializers.FloatField(read_only=True)
    lng = serializers.FloatField(read_only=True)
    description = serializers.CharField(read_only=True)


class MapMarkerSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    lat = serializers.FloatField(read_only=True)
    lng = serializers.FloatField(read_only=True)
    type = serializers.CharField(read_only=True)
    title = serializers.CharField(read_only=True)
    details = serializers.CharField(read_only=True)


def month_label(period: str) -> str:
    """"2026-08" -> "Aug 2026" (the frontend's VOLUNTEER_GROWTH.month)."""
    year, month = period.split("-")
    return f"{MONTHS[int(month) - 1]} {year}"


class GrowthPointSerializer(serializers.Serializer):
    period = serializers.CharField(read_only=True)
    month = serializers.SerializerMethodField()
    totalMembers = serializers.IntegerField(source="total_members", read_only=True)
    activeVolunteers = serializers.IntegerField(source="active_volunteers", read_only=True)
    missions = serializers.IntegerField(read_only=True)

    def get_month(self, obj):
        return month_label(obj.period)


class MissionBriefSerializer(serializers.Serializer):
    """What a squad member sees. `ready` items start unticked: ticking is the member's own, on their device."""
    id = serializers.CharField(source="mission_id", read_only=True)
    objective = serializers.CharField(read_only=True)
    meetup = serializers.CharField(read_only=True)
    time = serializers.CharField(read_only=True)
    gear = serializers.CharField(read_only=True)
    bring = serializers.CharField(read_only=True)
    lead = serializers.CharField(read_only=True)
    mix = serializers.CharField(read_only=True)
    route = serializers.ListField(child=serializers.CharField(), read_only=True)
    safety = serializers.ListField(child=serializers.CharField(), read_only=True)
    ready = serializers.SerializerMethodField()

    def get_ready(self, obj):
        return [{"label": label, "done": False} for label in obj.ready]


class EventDispatchSerializer(serializers.Serializer):
    tag = serializers.CharField(read_only=True)
    verb = serializers.CharField(read_only=True)
    note = serializers.CharField(read_only=True)


class WireItemSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    kind = serializers.CharField(read_only=True)
    when = serializers.SerializerMethodField()
    place = serializers.CharField(read_only=True)
    text = serializers.CharField(read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    def get_when(self, obj):
        return relative_time(obj.created_at)


class TeachingSessionSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    village = serializers.CharField(read_only=True)
    school = serializers.CharField(read_only=True)
    subject = serializers.CharField(read_only=True)
    topic = serializers.CharField(read_only=True)
    volunteers = serializers.IntegerField(read_only=True)
    children = serializers.IntegerField(read_only=True)
    time = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)


def parse_iso_date(value):
    """A plain ASCII YYYY-MM-DD, or None."""
    if not isinstance(value, str) or len(value) != 10 or not value.isascii():
        return None
    try:
        return dt.date.fromisoformat(value)
    except ValueError:
        return None
