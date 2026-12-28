"""
Read-only public serializers (task 2.2).

Output keys are camelCase and match the frontend types exactly:
  EventItem / Mission / SOSAlert / Legend (mockData.ts), PledgeItem (PledgeDonate.tsx),
  GalleryItem (galleryData.ts + mockData.ts), JaagoVideo (videoLibrary.ts).

Rules: explicit fields only (never '__all__'), plain Serializer (not ModelSerializer) so
nothing here can write, no admin-only fields (created_at, updated_at, order, raw *_url),
no points, score, rank or podium.
"""
from django.utils import timezone
from rest_framework import serializers

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def format_date(d):
    """date(2026, 2, 22) -> "22 Feb 2026": the format EventsPage.tsx parses."""
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}" if d else None


def format_time(t):
    """time(9, 0) -> "9:00 AM": the format EventsPage.tsx clock() parses."""
    if t is None:
        return None
    return f"{t.hour % 12 or 12}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'}"


def relative_time(dt, now=None):
    """created_at -> "2 hours ago" (PledgeItem.relativeTime)."""
    seconds = max(0, int(((now or timezone.now()) - dt).total_seconds()))
    for size, unit in ((31536000, "year"), (2592000, "month"), (86400, "day"),
                       (3600, "hour"), (60, "minute")):
        if seconds >= size:
            n = seconds // size
            return f"{n} {unit}{'' if n == 1 else 's'} ago"
    return "just now"


class DisplayDateField(serializers.Field):
    def __init__(self, **kwargs):
        super().__init__(read_only=True, **kwargs)

    def to_representation(self, value):
        return format_date(value)


class DisplayTimeField(serializers.Field):
    def __init__(self, **kwargs):
        super().__init__(read_only=True, **kwargs)

    def to_representation(self, value):
        return format_time(value)


class ImageOrUrlField(serializers.Field):
    """One image string for the frontend: the uploaded file's URL, else the *_url text."""

    def __init__(self, file_attr="image", url_attr="image_url", **kwargs):
        self.file_attr, self.url_attr = file_attr, url_attr
        super().__init__(source="*", read_only=True, **kwargs)

    def to_representation(self, obj):
        from config.storage import available_file_url

        f = getattr(obj, self.file_attr)
        url = available_file_url(f)
        if url:
            request = self.context.get("request")
            return request.build_absolute_uri(url) if request else url
        return getattr(obj, self.url_attr)


def volunteers(current, total):
    if current is None or total is None:
        return None
    return {"current": current, "total": total}


class EventSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    title = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    image = ImageOrUrlField()
    date = DisplayDateField()
    startTime = DisplayTimeField(source="start_time")
    endTime = DisplayTimeField(source="end_time")
    venue = serializers.CharField(read_only=True)
    contact = serializers.CharField(read_only=True)
    category = serializers.CharField(read_only=True)
    actionLabel = serializers.CharField(source="action_label", read_only=True)
    actionRoute = serializers.CharField(source="action_route", read_only=True)
    volunteers = serializers.SerializerMethodField()
    regFields = serializers.JSONField(source="reg_fields", read_only=True)

    def get_volunteers(self, obj):
        return volunteers(obj.volunteers_current, obj.volunteers_total)


class MissionSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    title = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    image = ImageOrUrlField()
    pillar = serializers.CharField(read_only=True)
    location = serializers.CharField(read_only=True)
    startDate = DisplayDateField(source="start_date")
    endDate = DisplayDateField(source="end_date")
    volunteers = serializers.SerializerMethodField()

    def get_volunteers(self, obj):
        return volunteers(obj.volunteers_current, obj.volunteers_total)


class SOSAlertSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    active = serializers.BooleanField(read_only=True)
    type = serializers.CharField(read_only=True)
    message = serializers.CharField(read_only=True)
    location = serializers.CharField(read_only=True)
    resolvedAt = serializers.DateTimeField(source="resolved_at", read_only=True)
    respondedCount = serializers.IntegerField(source="responded_count", read_only=True)


# Returned when no alert is active: the SOS ribbon always expects an object.
SOS_NONE = {"id": None, "active": False, "type": "", "message": "", "location": "",
            "resolvedAt": None, "respondedCount": 0}


class GalleryItemSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    image = ImageOrUrlField()
    title = serializers.CharField(read_only=True)
    category = serializers.CharField(read_only=True)
    pillar = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True)
    event = serializers.CharField(read_only=True)
    year = serializers.IntegerField(read_only=True)
    placement = serializers.CharField(read_only=True)  # both | dome | page: which public surfaces show the photo


class LegendSerializer(serializers.Serializer):
    """Honour wall: no score, rank, podium or delta."""
    id = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    org = serializers.CharField(read_only=True)
    deptBadge = serializers.CharField(source="dept_badge", read_only=True)
    avatar = ImageOrUrlField(file_attr="avatar", url_attr="avatar_url")
    hours = serializers.IntegerField(read_only=True)
    missions = serializers.IntegerField(read_only=True)
    quote = serializers.CharField(read_only=True)
    cohort = serializers.SerializerMethodField()  # "2026-27"; a legend not yet stamped belongs to the current year

    def get_cohort(self, obj):
        return obj.cohort or self.context.get("current_cohort", "")


class TeamMemberSerializer(serializers.Serializer):
    """"Meet Our Team": the frontend's {name, role, photo} plus the group the person belongs to."""
    id = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    role = serializers.CharField(source="designation", read_only=True)
    group = serializers.CharField(read_only=True)
    photo = serializers.SerializerMethodField()

    def get_photo(self, obj):
        from config.storage import available_file_url

        url = available_file_url(obj.photo)
        if not url:
            return ""
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url


class VideoSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    youtubeId = serializers.CharField(source="youtube_id", read_only=True)
    title = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True)
    tag = serializers.CharField(read_only=True)
    date = serializers.CharField(read_only=True)


class PledgeSerializer(serializers.Serializer):
    """No points, rewards or score."""
    id = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    role = serializers.CharField(read_only=True)
    avatar = ImageOrUrlField(file_attr="avatar", url_attr="avatar_url")
    date = DisplayDateField()
    relativeTime = serializers.SerializerMethodField()
    category = serializers.CharField(read_only=True)
    categoryEmoji = serializers.CharField(source="category_emoji", read_only=True)
    pledge = serializers.CharField(read_only=True)
    initialLikes = serializers.IntegerField(source="initial_likes", read_only=True)
    likes = serializers.SerializerMethodField()  # the starting number plus members' likes: what the card shows

    def get_relativeTime(self, obj):
        return relative_time(obj.created_at)

    def get_likes(self, obj):
        return obj.initial_likes + obj.like_count
