"""
Landing-page content models (task 2.1, work plan v3).

Field names mirror the React frontend (snake_case here, camelCase in the API):
  Event / Mission / SOSAlert / Legend / Pledge / SiteStat -> src/data/mockData.ts
                                                            (+ EXTENDED_PLEDGES in PledgeDonate.tsx)
  GalleryItem -> src/data/galleryData.ts (+ `pillar` from mockData.ts)
  Video       -> src/data/videoLibrary.ts
  Campaign / SkillRequest -> src/member/memberImpact.ts
  PlatformSetting (exam freeze) -> AppContext.tsx / AdminDashboard.tsx

v3 rules: no points, scores or rewards anywhere. Legend is an honour wall with no
rank, podium or score; it is shown in admin-chosen `order`.

Images: upload to `image` (ImageField) OR point `image_url` at an existing
path / external URL such as "/images/drift-wall/x.jpg" or an Unsplash link.

Serializers for these models must list fields explicitly (never fields = '__all__').
"""
from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class TimeStamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Event(TimeStamped):
    class Status(models.TextChoices):
        LIVE = "LIVE", "Live"
        UPCOMING = "UPCOMING", "Upcoming"
        COMPLETED = "COMPLETED", "Completed"

    title = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.UPCOMING, db_index=True
    )
    image = models.ImageField(upload_to="events/", blank=True)
    image_url = models.CharField(max_length=500, blank=True)
    date = models.DateField(db_index=True)
    start_time = models.TimeField()
    end_time = models.TimeField(null=True, blank=True)
    venue = models.CharField(max_length=200)
    contact = models.CharField(max_length=50, blank=True)
    category = models.CharField(max_length=60)
    action_label = models.CharField(max_length=60, default="Register")
    action_route = models.CharField(max_length=200, blank=True)
    volunteers_current = models.PositiveIntegerField(null=True, blank=True)
    volunteers_total = models.PositiveIntegerField(null=True, blank=True)
    # Optional custom registration questions, set by a poster request's local admin and
    # copied over on approval. Empty list = plain one-click registration, unchanged.
    reg_fields = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["-date", "-start_time"]
        indexes = [
            # public/events filters by status and sorts by date
            models.Index(fields=["status", "-date"], name="event_status_date_idx"),
        ]

    def __str__(self):
        return f"{self.title} ({self.status})"


class Mission(TimeStamped):
    class Status(models.TextChoices):
        ONGOING = "Ongoing", "Ongoing"
        COMPLETED = "Completed", "Completed"
        UPCOMING = "Upcoming", "Upcoming"

    title = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.ONGOING, db_index=True
    )
    image = models.ImageField(upload_to="missions/", blank=True)
    image_url = models.CharField(max_length=500, blank=True)
    pillar = models.CharField(max_length=60)  # free text: data also has "Awareness", "Arts & Awareness"
    location = models.CharField(max_length=200)
    start_date = models.DateField(db_index=True)
    end_date = models.DateField()
    volunteers_current = models.PositiveIntegerField(default=0)
    volunteers_total = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-start_date"]

    def __str__(self):
        return self.title


class SOSAlert(TimeStamped):
    active = models.BooleanField(default=True, db_index=True)
    type = models.CharField(max_length=80)
    message = models.TextField()
    location = models.CharField(max_length=200)
    resolved_at = models.DateTimeField(null=True, blank=True)
    responded_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "SOS alert"

    def __str__(self):
        return f"{self.type} - {self.location}"


class GalleryItem(TimeStamped):
    class Placement(models.TextChoices):
        BOTH = "both", "Landing dome and gallery page"
        DOME = "dome", "Landing page dome only"
        PAGE = "page", "Gallery page only"

    image = models.ImageField(upload_to="gallery/", blank=True)
    image_url = models.CharField(max_length=500, blank=True)
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=60, db_index=True)
    pillar = models.CharField(max_length=60, blank=True, default="")  # mockData.ts GalleryItem.pillar
    description = models.TextField(blank=True)
    event = models.CharField(max_length=200, blank=True)  # groups photos on /gallery; falls back to category
    year = models.PositiveSmallIntegerField(null=True, blank=True, db_index=True)
    order = models.PositiveIntegerField(default=0, db_index=True)  # admin display order
    placement = models.CharField(max_length=4, choices=Placement.choices, default=Placement.BOTH)  # where the photo is shown

    class Meta:
        ordering = ["order", "-year", "-created_at"]

    def __str__(self):
        return self.title


class Legend(TimeStamped):
    """Honour wall entry. No rank, podium or score: shown in admin-chosen order."""
    name = models.CharField(max_length=120)
    org = models.CharField(max_length=160)
    dept_badge = models.CharField(max_length=80, blank=True, default="")  # frontend deptBadge, e.g. "ITER CSE"
    avatar = models.ImageField(upload_to="legends/", blank=True)
    avatar_url = models.CharField(max_length=500, blank=True)
    hours = models.PositiveIntegerField(default=0)
    missions = models.PositiveIntegerField(default=0)
    quote = models.TextField(blank=True)
    order = models.PositiveIntegerField(default=0, db_index=True)  # display order only, not a rank
    cohort = models.CharField(max_length=7, blank=True, default="", db_index=True)  # academic year honoured, "2026-27"; blank = the current year until the annual reset stamps it

    class Meta:
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class TeamMember(TimeStamped):
    """One person in "Meet Our Team" on the About page. Shown in admin-chosen order, under a group name the admin types
    (add a new group by typing a new name; rename a group with team/rename-group/)."""

    name = models.CharField(max_length=120)
    designation = models.CharField(max_length=120)
    group = models.CharField(max_length=120)
    photo = models.ImageField(upload_to="team/", blank=True)
    order = models.PositiveIntegerField(default=0, db_index=True)  # display order only

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.name} ({self.designation})"


class Video(TimeStamped):
    youtube_id = models.CharField(max_length=11, unique=True)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    tag = models.CharField(max_length=60, blank=True)
    date = models.CharField(max_length=20, blank=True)  # shown as text, e.g. "2017"
    order = models.PositiveIntegerField(default=0, db_index=True)  # admin reordering in the video library

    class Meta:
        ordering = ["order", "-created_at"]

    def __str__(self):
        return self.title


class Pledge(TimeStamped):
    """Public pledge card. No points, rewards or score."""
    name = models.CharField(max_length=120)
    role = models.CharField(max_length=120, blank=True)  # e.g. "Student, ITER CSE"
    avatar = models.ImageField(upload_to="pledges/", blank=True)
    avatar_url = models.CharField(max_length=500, blank=True)
    date = models.DateField(db_index=True)
    category = models.CharField(max_length=60, blank=True)
    category_emoji = models.CharField(max_length=8, blank=True)
    pledge = models.TextField()
    initial_likes = models.PositiveIntegerField(default=0)  # frontend: initialLikes
    like_count = models.PositiveIntegerField(default=0)  # members' likes, kept in step with PledgeLike (F() in one transaction)

    class Meta:
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"{self.name}: {self.pledge[:40]}"


class SiteStat(TimeStamped):
    """One row per landing-page counter (GLOBAL_STATS), e.g. key='peopleReached'."""
    key = models.SlugField(max_length=60, unique=True)
    label = models.CharField(max_length=120, blank=True)
    value = models.BigIntegerField(default=0)

    class Meta:
        ordering = ["key"]

    def __str__(self):
        return f"{self.key} = {self.value}"


class PlatformSetting(TimeStamped):
    """Single-row settings table. Use PlatformSetting.load().

    Exam freeze (frontend examFreeze: {active, resumeDate}).
    """
    exam_freeze_active = models.BooleanField(default=False)
    exam_freeze_resume_date = models.DateField(null=True, blank=True)
    legends_year = models.CharField(max_length=7, blank=True, default="")  # year shown as "Legends of the Year"; blank = worked out from today

    class Meta:
        verbose_name = "platform setting"

    def save(self, *args, **kwargs):
        self.pk = 1  # force a single row
        if self.created_at is None:
            # A fresh instance saved over the existing row would otherwise write
            # created_at = NULL (auto_now_add only fills it on insert).
            self.created_at = (
                type(self).objects.filter(pk=1).values_list("created_at", flat=True).first()
            )
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        pass  # the settings row can't be deleted

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def __str__(self):
        return "Platform settings"


class Campaign(TimeStamped):
    """Member-joinable campaign (memberImpact.ts CAMPAIGNS)."""
    title = models.CharField(max_length=200)
    cause = models.CharField(max_length=60, db_index=True)  # pillar, e.g. "Environment"
    goal = models.CharField(max_length=120)  # shown as text, e.g. "1,000 items"
    progress = models.PositiveSmallIntegerField(
        default=0, validators=[MaxValueValidator(100)]
    )  # percent 0-100
    ends = models.DateField(null=True, blank=True, db_index=True)
    image = models.ImageField(upload_to="campaigns/", blank=True)
    image_url = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ["ends", "-created_at"]

    def __str__(self):
        return self.title


class SkillRequest(TimeStamped):
    """An organisation asking for a member's skill (memberImpact.ts SKILL_REQUESTS)."""

    class Skill(models.TextChoices):
        CODING = "Coding", "Coding"
        DESIGN = "Design", "Design"
        PHOTOGRAPHY = "Photography", "Photography"
        TEACHING = "Teaching", "Teaching"
        CONTENT_WRITING = "Content writing", "Content writing"

    class Mode(models.TextChoices):
        REMOTE = "Remote", "Remote"
        ON_SITE = "On-site", "On-site"
        HYBRID = "Hybrid", "Hybrid"

    skill = models.CharField(max_length=20, choices=Skill.choices, db_index=True)
    title = models.CharField(max_length=200)
    org = models.CharField(max_length=160)
    effort = models.CharField(max_length=60, blank=True)  # e.g. "6–8 hrs"
    mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.REMOTE, db_index=True)
    deadline = models.CharField(max_length=40, blank=True)  # text: "30 Nov" or "Ongoing"

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["-created_at"], name="skillrequest_created_idx"),
        ]

    def __str__(self):
        return f"{self.skill}: {self.title}"


# ---------------------------------------------------------------- tasks added for the newest frontend


class SOSResponse(models.Model):
    """A member confirming they are ready to respond to an SOS alert ("Respond to SOS"). One per member per alert."""
    alert = models.ForeignKey(SOSAlert, on_delete=models.CASCADE, related_name="responses")
    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["alert", "member"], name="uniq_sos_response")]
        indexes = [models.Index(fields=["alert", "created_at"], name="sosresponse_alert_idx")]


class PledgeLike(models.Model):
    pledge = models.ForeignKey(Pledge, on_delete=models.CASCADE, related_name="likes")
    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["pledge", "member"], name="uniq_pledge_like")]
        indexes = [models.Index(fields=["member"], name="pledgelike_member_idx")]  # "which ones did I like"


class PillarDef(TimeStamped):
    """One of the pillar chips on the impact map (initiatives.ts `pillars`)."""
    slug = models.SlugField(max_length=40, unique=True)  # the frontend's id, e.g. "education"
    label = models.CharField(max_length=60)
    color = models.CharField(max_length=7, default="#2563eb")  # hex
    icon = models.CharField(max_length=8, blank=True, default="")  # a short glyph
    order = models.PositiveIntegerField(default=0, db_index=True)

    class Meta:
        ordering = ["order", "label"]

    def __str__(self):
        return self.label


class Initiative(TimeStamped):
    """A place-based initiative on the impact map (initiatives.ts `initiatives`)."""
    title = models.CharField(max_length=200)
    pillar = models.CharField(max_length=60, db_index=True)  # a PillarDef.slug
    location = models.CharField(max_length=200)
    lat = models.FloatField(validators=[MinValueValidator(-90), MaxValueValidator(90)])
    lng = models.FloatField(validators=[MinValueValidator(-180), MaxValueValidator(180)])
    description = models.TextField(blank=True)
    order = models.PositiveIntegerField(default=0, db_index=True)

    class Meta:
        ordering = ["order", "title"]

    def __str__(self):
        return self.title


class MapMarker(TimeStamped):
    """A pin on the hero map (mockData.ts MAP_MARKERS)."""
    lat = models.FloatField(validators=[MinValueValidator(-90), MaxValueValidator(90)])
    lng = models.FloatField(validators=[MinValueValidator(-180), MaxValueValidator(180)])
    type = models.CharField(max_length=60)  # a pillar name, e.g. "Education"
    title = models.CharField(max_length=200)
    details = models.CharField(max_length=300, blank=True, default="")

    class Meta:
        ordering = ["title", "id"]

    def __str__(self):
        return self.title


class GrowthPoint(TimeStamped):
    """One month of the landing "growth" chart (mockData.ts VOLUNTEER_GROWTH). Written once a month by
    `manage.py snapshot_growth` (or by an admin), never worked out per request."""
    period = models.CharField(max_length=7, unique=True)  # "2026-08"
    total_members = models.PositiveIntegerField(default=0)
    active_volunteers = models.PositiveIntegerField(default=0)
    missions = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["period"]


class MissionBrief(TimeStamped):
    """What a squad member sees for a mission they joined (fieldData.ts MissionBrief)."""
    mission = models.OneToOneField(Mission, on_delete=models.CASCADE, related_name="brief")
    objective = models.TextField()
    meetup = models.CharField(max_length=200, blank=True, default="")
    time = models.CharField(max_length=80, blank=True, default="")
    gear = models.CharField(max_length=200, blank=True, default="")
    bring = models.CharField(max_length=200, blank=True, default="")
    lead = models.CharField(max_length=120, blank=True, default="")
    mix = models.CharField(max_length=120, blank=True, default="")
    route = models.JSONField(default=list)  # up to 12 short steps
    safety = models.JSONField(default=list)  # up to 12 short lines
    ready = models.JSONField(default=list)  # up to 12 checklist labels


class EventDispatch(TimeStamped):
    """The one-line field call on an event card (fieldData.ts EventDispatch)."""
    event = models.OneToOneField(Event, on_delete=models.CASCADE, related_name="dispatch")
    tag = models.CharField(max_length=40)
    verb = models.CharField(max_length=40)
    note = models.CharField(max_length=300)


class WireItem(TimeStamped):
    """A line in the member dashboard's "Live Wire" (fieldData.ts LIVE_WIRE)."""

    class Kind(models.TextChoices):
        WIN = "win", "Win"
        FIELD = "field", "From the field"
        NOTICE = "notice", "Notice"

    kind = models.CharField(max_length=6, choices=Kind.choices, default=Kind.FIELD)
    place = models.CharField(max_length=120, blank=True, default="")
    text = models.CharField(max_length=300)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["-created_at"], name="wire_newest_idx")]


class SiteContent(TimeStamped):
    """Editable copy for the About and Why JAAGO pages, one row per section (aboutContent.ts). `data` is plain JSON
    that is checked for shape, size and markup when saved (site_content.py); `placeholder` keeps the frontend's
    "Placeholder" tag on until a real text is saved."""
    key = models.SlugField(max_length=60, unique=True)
    data = models.JSONField(default=dict)
    placeholder = models.BooleanField(default=False)


class TeachingSession(TimeStamped):
    """A row of "Today's teaching log" on an event page (mockData.ts TeachingSession)."""

    class Status(models.TextChoices):
        DONE = "DONE", "Done"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        NEXT = "NEXT", "Next"

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="teaching_sessions")
    date = models.DateField(db_index=True)
    village = models.CharField(max_length=120)
    school = models.CharField(max_length=160, blank=True, default="")
    subject = models.CharField(max_length=80)
    topic = models.CharField(max_length=200, blank=True, default="")
    volunteers = models.PositiveSmallIntegerField(default=0)
    children = models.PositiveSmallIntegerField(default=0)
    time = models.CharField(max_length=20, blank=True, default="")  # "10:00 AM"
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEXT)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["date", "order", "id"]
        indexes = [models.Index(fields=["event", "date"], name="teaching_event_date_idx")]


class RouteView(models.Model):
    """Page views per page per day, for the admin "most visited" chart. Bumped with F() from the public track endpoint,
    only for pages in the allow-list (tracking.py), so a stranger cannot make up pages."""
    route = models.CharField(max_length=30)
    day = models.DateField()
    views = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["route", "day"], name="uniq_routeview_route_day")]
        indexes = [models.Index(fields=["day", "route"], name="routeview_day_idx")]
