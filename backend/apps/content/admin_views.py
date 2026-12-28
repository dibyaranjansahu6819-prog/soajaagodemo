"""
Admin CRUD API (task 2.3), mounted at /api/v1/admin/.

Security (default-deny):
- Every view inherits AdminBase: TokenAuthentication + IsMainAdmin. Anonymous -> 401,
  any other role (attendance admin, event admin, member) -> 403.
- Denied attempts are throttled per IP; allowed users are throttled per account.

Behaviour shared by every write (create / update / delete / custom action):
- runs in one transaction with its audit row: log_action(user, action, target);
- bumps the cache version of the matching public endpoints (task 2.2), so the landing
  page shows the change at once.

Errors are {"error": "message"}. Lists are paginated, page size <= 100.
"""
from types import SimpleNamespace

from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from rest_framework import exceptions, status, viewsets
from rest_framework.decorators import action
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle
from rest_framework.permissions import SAFE_METHODS
from rest_framework.views import exception_handler

from . import admin_serializers as ser
from . import cohort
from . import extra_admin_serializers as extra_ser
from .admin_deps import IsMainAdmin, log_action
from .cache_utils import invalidate_public
from .models import (
    Campaign, Event, GalleryItem, Legend, Mission, PlatformSetting, Pledge, SiteStat,
    SkillRequest, SOSAlert, SOSResponse, TeamMember, Video,
)
from apps.registrations.models import SquadClaim

MAX_ROWS = 100


# ---------------------------------------------------------------- errors


def _first_message(data, prefix=""):
    if isinstance(data, dict):
        for key, value in data.items():
            return _first_message(value, "" if key in ("detail", "non_field_errors") else str(key))
        return "Request failed."
    if isinstance(data, list):
        return _first_message(data[0], prefix) if data else "Request failed."
    return f"{prefix}: {data}" if prefix else str(data)


def admin_exception_handler(exc, context):
    """{"error": "message"} for every error; status codes and headers are kept."""
    if isinstance(exc, IntegrityError):
        return Response({"error": "This change conflicts with existing data."}, status=status.HTTP_409_CONFLICT)
    response = exception_handler(exc, context)
    if response is not None:
        response.data = {"error": _first_message(response.data)}
    return response


# ---------------------------------------------------------------- throttles


class AdminReadThrottle(UserRateThrottle):
    scope = "admin_read"
    rate = "300/min"

    def allow_request(self, request, view):
        if request.method not in SAFE_METHODS:
            return True
        return super().allow_request(request, view)


class AdminWriteThrottle(UserRateThrottle):
    scope = "admin_write"
    rate = "60/min"

    def allow_request(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return super().allow_request(request, view)


class AdminDeniedThrottle(SimpleRateThrottle):
    """Counts refused attempts per IP so the endpoints can't be probed or guessed at."""
    scope = "admin_denied"
    rate = "30/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class AdminPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "pageSize"
    max_page_size = MAX_ROWS


# ---------------------------------------------------------------- base classes


class AdminBase:
    permission_classes = [IsMainAdmin]
    throttle_classes = [AdminReadThrottle, AdminWriteThrottle]
    renderer_classes = [JSONRenderer]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_exception_handler(self):
        return admin_exception_handler

    def permission_denied(self, request, message=None, code=None):
        throttle = AdminDeniedThrottle()
        if not throttle.allow_request(request, self):
            raise exceptions.Throttled(wait=throttle.wait())
        super().permission_denied(request, message=message, code=code)

    # shared by every write
    audit_name = ""  # e.g. "event" -> actions "event.create", targets "event:5"
    public_endpoints = ()  # public 2.2 endpoints to refresh after a write

    def audit(self, verb, obj):
        log_action(self.request.user, f"{self.audit_name}.{verb}", f"{self.audit_name}:{obj.pk}")

    def refresh_public(self):
        if self.public_endpoints:
            invalidate_public(*self.public_endpoints)


class AdminCRUDViewSet(AdminBase, viewsets.ModelViewSet):
    pagination_class = AdminPagination

    # hooks for subclasses (all run inside the write transaction)
    def before_write(self, serializer, creating):
        pass

    def save_kwargs(self, serializer, creating):
        return {}

    def after_write(self, obj, creating):
        pass

    def _write(self, serializer, creating):
        with transaction.atomic():
            self.before_write(serializer, creating)
            obj = serializer.save(**self.save_kwargs(serializer, creating))
            self.after_write(obj, creating)
            self.audit("create" if creating else "update", obj)
            self.refresh_public()

    def perform_create(self, serializer):
        self._write(serializer, creating=True)

    def perform_update(self, serializer):
        self._write(serializer, creating=False)

    def perform_destroy(self, instance):
        with transaction.atomic():
            gone = SimpleNamespace(pk=instance.pk)  # delete() clears instance.pk
            instance.delete()
            self.audit("delete", gone)
            self.refresh_public()


# ---------------------------------------------------------------- viewsets


class EventViewSet(AdminCRUDViewSet):
    """Only one event is LIVE at a time (the hero poster). Making an event LIVE, by
    set-live, create or edit, turns the previous LIVE event into UPCOMING (the same rule as
    the frontend's setEventLive). A COMPLETED event cannot be made LIVE."""
    queryset = Event.objects.all()
    serializer_class = ser.EventAdminSerializer
    audit_name = "event"
    public_endpoints = ("events",)

    @staticmethod
    def _lock():
        # The settings row doubles as a mutex, so two admins can't both end up with a LIVE event.
        PlatformSetting.load()
        PlatformSetting.objects.select_for_update().get(pk=1)

    def before_write(self, serializer, creating):
        if serializer.validated_data.get("status") == Event.Status.LIVE:
            self._lock()

    def after_write(self, obj, creating):
        if obj.status == Event.Status.LIVE:
            self._demote_others(obj)

    def _demote_others(self, obj):
        others = list(Event.objects.filter(status=Event.Status.LIVE).exclude(pk=obj.pk))
        for other in others:
            other.status = Event.Status.UPCOMING
            other.save(update_fields=["status", "updated_at"])
            self.audit("demote", other)

    @action(detail=True, methods=["post"], url_path="set-live")
    def set_live(self, request, pk=None):
        self.get_object()  # 404 early, and object-level checks
        with transaction.atomic():
            self._lock()
            event = Event.objects.select_for_update().get(pk=pk)
            if event.status == Event.Status.COMPLETED:
                raise exceptions.ValidationError("A completed event cannot be set LIVE.")
            if event.status != Event.Status.LIVE:
                event.status = Event.Status.LIVE
                event.save(update_fields=["status", "updated_at"])
            self._demote_others(event)
            self.audit("set_live", event)
            self.refresh_public()
        return Response(self.get_serializer(event).data)


class MissionViewSet(AdminCRUDViewSet):
    @staticmethod
    def mission_queryset():
        from django.db.models import Count, OuterRef, Subquery, Value, IntegerField
        from django.db.models.functions import Coalesce

        claims = SquadClaim.objects.filter(mission_id=OuterRef("pk"), status=SquadClaim.Status.CLAIMED)
        counts = claims.order_by().values("mission_id").annotate(total=Count("pk")).values("total")
        return Mission.objects.annotate(claimed_count=Coalesce(Subquery(counts), Value(0), output_field=IntegerField()))

    def get_queryset(self):
        return self.mission_queryset()
    serializer_class = ser.MissionAdminSerializer
    audit_name = "mission"
    public_endpoints = ("missions",)

    @action(detail=True, methods=["get"], url_path="squad")
    def squad(self, request, pk=None):
        mission = self.get_object()
        claims = SquadClaim.objects.filter(
            mission=mission,
            status__in=[SquadClaim.Status.CLAIMED, SquadClaim.Status.WAITLISTED],
        ).select_related("member", "member__member_profile").order_by("status", "created_at", "id")
        members = []
        for claim in claims:
            profile = getattr(claim.member, "member_profile", None)
            members.append({
                "name": profile.name if profile else claim.member.email,
                "email": claim.member.email,
                "jaagoId": profile.jaago_id if profile else "",
                "role": claim.role,
                "status": claim.status,
                "joinedAt": claim.created_at,
            })
        return Response({
            "missionId": mission.pk,
            "claimedCount": sum(row["status"] == SquadClaim.Status.CLAIMED for row in members),
            "waitlistedCount": sum(row["status"] == SquadClaim.Status.WAITLISTED for row in members),
            "members": members,
        })


class SOSViewSet(AdminCRUDViewSet):
    """One active alert at a time: activating one resolves the others."""
    queryset = SOSAlert.objects.all()
    serializer_class = ser.SOSAlertAdminSerializer
    audit_name = "sos"
    public_endpoints = ("sos",)

    def save_kwargs(self, serializer, creating):
        if "active" in serializer.validated_data:
            return {"resolved_at": None if serializer.validated_data["active"] else timezone.now()}
        return {}

    def after_write(self, obj, creating):
        if obj.active:
            self._resolve_others(obj)

    def _resolve_others(self, obj):
        now = timezone.now()
        for other in SOSAlert.objects.filter(active=True).exclude(pk=obj.pk):
            other.active, other.resolved_at = False, now
            other.save(update_fields=["active", "resolved_at", "updated_at"])
            self.audit("resolve", other)

    @action(detail=False, methods=["post"])
    def broadcast(self, request):
        """SOS ON: publish a new alert (type, message, location) and resolve any other."""
        body = ser.SOSBroadcastSerializer(data=request.data, context=self.get_serializer_context())
        body.is_valid(raise_exception=True)
        with transaction.atomic():
            alert = SOSAlert.objects.create(active=True, **body.validated_data)
            self._resolve_others(alert)
            self.audit("broadcast", alert)
            self.refresh_public()
        return Response(self.get_serializer(alert).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        self.get_object()
        with transaction.atomic():
            alert = SOSAlert.objects.select_for_update().get(pk=pk)
            alert.active, alert.resolved_at = True, None
            alert.save(update_fields=["active", "resolved_at", "updated_at"])
            self._resolve_others(alert)
            self.audit("activate", alert)
            self.refresh_public()
        return Response(self.get_serializer(alert).data)

    @action(detail=True, methods=["get"])
    def responders(self, request, pk=None):
        """Live Responder Tracking: who confirmed they are ready, oldest first. Main admin only: the blood group is a
        private field and is shown nowhere else."""
        self.get_object()
        rows = SOSResponse.objects.filter(alert_id=pk).select_related("member__member_profile").order_by("created_at", "id")
        page = self.paginate_queryset(rows)
        out = []
        for r in page:
            profile = getattr(r.member, "member_profile", None)
            out.append({"id": r.pk, "name": (profile.name if profile else "") or "Member",
                        "bloodGroup": (profile.blood_group if profile else "") or None, "respondedAt": r.created_at})
        return self.get_paginated_response(out)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        """SOS OFF."""
        self.get_object()
        with transaction.atomic():
            alert = SOSAlert.objects.select_for_update().get(pk=pk)
            alert.active, alert.resolved_at = False, timezone.now()
            alert.save(update_fields=["active", "resolved_at", "updated_at"])
            self.audit("deactivate", alert)
            self.refresh_public()
        return Response(self.get_serializer(alert).data)


class GalleryViewSet(AdminCRUDViewSet):
    queryset = GalleryItem.objects.all()
    serializer_class = ser.GalleryItemAdminSerializer
    audit_name = "gallery"
    public_endpoints = ("gallery",)


class LegendViewSet(AdminCRUDViewSet):
    queryset = Legend.objects.all()
    serializer_class = ser.LegendAdminSerializer
    audit_name = "legend"
    public_endpoints = ("legends",)

    @action(detail=False, methods=["post"], url_path="annual-reset")
    def annual_reset(self, request):
        """Start a new academic year of "Legends of the Year". Legends not stamped yet are stamped with the year that is
        ending (so they stay on the all-time wall), and the new year starts empty. Body {"newYear": "2027-28"}; it must
        be a later year than the current one."""
        body = extra_ser.LegendYearSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        new = body.validated_data["newYear"]
        if not cohort.is_valid(new):
            raise exceptions.ValidationError("newYear must look like 2027-28.")
        with transaction.atomic():
            PlatformSetting.load()
            setting = PlatformSetting.objects.select_for_update().get(pk=1)
            old = setting.legends_year or cohort.cohort_for(timezone.localdate())
            if cohort.start_year(new) <= cohort.start_year(old):
                raise exceptions.ValidationError(f"newYear must be later than the current year ({old}).")
            archived = Legend.objects.filter(cohort="").update(cohort=old)
            setting.legends_year = new
            setting.save(update_fields=["legends_year", "updated_at"])
            log_action(request.user, "legend.annual_reset", f"{old}->{new}")
            self.refresh_public()
        return Response({"previousYear": old, "currentYear": new, "archived": archived})


class TeamMemberViewSet(AdminCRUDViewSet):
    """"Meet Our Team" on the About page. New people go to the end of the list; reorder is atomic."""
    queryset = TeamMember.objects.all()
    serializer_class = ser.TeamMemberAdminSerializer
    audit_name = "team"
    public_endpoints = ("team",)

    def before_write(self, serializer, creating):
        if creating and "order" not in serializer.validated_data:
            last = TeamMember.objects.order_by("-order").values_list("order", flat=True).first()
            serializer.validated_data["order"] = 0 if last is None else last + 1

    @action(detail=False, methods=["post"], url_path="rename-group")
    def rename_group(self, request):
        """Body {"fromName": "Core Committee", "to": "Leads"}: everyone in that group moves to the new name. If the new
        name already exists the two groups merge. Names are matched exactly as saved."""
        body = ser.TeamGroupRenameSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        old, new = body.validated_data["fromName"], body.validated_data["to"]
        with transaction.atomic():
            moved = TeamMember.objects.filter(group=old).update(group=new)
            if not moved:
                raise exceptions.ValidationError("There is no group with that name.")
            log_action(request.user, "team.rename_group", f"team:{old}->{new}")
            self.refresh_public()
        return Response({"from": old, "to": new, "moved": moved})

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        """Body {"ids": [3, 1, 2]}: must list every team member exactly once. All or nothing."""
        body = ser.TeamReorderSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        ids = body.validated_data["ids"]
        with transaction.atomic():
            people = {p.pk: p for p in TeamMember.objects.select_for_update()}
            if set(ids) != set(people):
                raise exceptions.ValidationError("ids must list every team member exactly once.")
            changed = []
            for position, pk in enumerate(ids):
                if people[pk].order != position:
                    people[pk].order = position
                    changed.append(people[pk])
            TeamMember.objects.bulk_update(changed, ["order"])
            log_action(request.user, "team.reorder", f"team:{len(ids)} people")
            self.refresh_public()
        return Response([{"id": pk, "order": i} for i, pk in enumerate(ids)])


class VideoViewSet(AdminCRUDViewSet):
    """New videos go to the top (the library shows the newest first). Reorder is atomic."""
    queryset = Video.objects.all()
    serializer_class = ser.VideoAdminSerializer
    audit_name = "video"
    public_endpoints = ("videos",)

    def before_write(self, serializer, creating):
        if creating and "order" not in serializer.validated_data:
            Video.objects.update(order=F("order") + 1)
            serializer.validated_data["order"] = 0

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        """Body {"ids": [3, 1, 2]}: must list every video exactly once. All or nothing."""
        body = ser.VideoReorderSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        ids = body.validated_data["ids"]
        with transaction.atomic():
            videos = {v.pk: v for v in Video.objects.select_for_update()}
            if set(ids) != set(videos):
                raise exceptions.ValidationError("ids must list every video in the library exactly once.")
            changed = []
            for position, pk in enumerate(ids):
                if videos[pk].order != position:
                    videos[pk].order = position
                    changed.append(videos[pk])
            Video.objects.bulk_update(changed, ["order"])
            log_action(request.user, "video.reorder", f"video:{len(ids)} items")
            self.refresh_public()
        return Response([{"id": pk, "order": i} for i, pk in enumerate(ids)])


class PledgeViewSet(AdminCRUDViewSet):
    queryset = Pledge.objects.all()
    serializer_class = ser.PledgeAdminSerializer
    audit_name = "pledge"
    public_endpoints = ("pledges",)


class SiteStatViewSet(AdminCRUDViewSet):
    queryset = SiteStat.objects.all()
    serializer_class = ser.SiteStatAdminSerializer
    audit_name = "stat"
    public_endpoints = ("stats",)


class CampaignViewSet(AdminCRUDViewSet):
    """No public endpoint exists for campaigns yet, so there is no cache to refresh."""
    queryset = Campaign.objects.all()
    serializer_class = ser.CampaignAdminSerializer
    audit_name = "campaign"


class SkillRequestViewSet(AdminCRUDViewSet):
    """No public endpoint exists for skill requests yet, so there is no cache to refresh."""
    queryset = SkillRequest.objects.all()
    serializer_class = ser.SkillRequestAdminSerializer
    audit_name = "skill_request"


class PlatformSettingView(AdminBase, RetrieveUpdateAPIView):
    """GET / PUT / PATCH /admin/settings/ : the single settings row (exam freeze).
    No create or delete. There is no public settings endpoint, so no cache to refresh."""
    serializer_class = ser.PlatformSettingAdminSerializer
    audit_name = "settings"

    def get_object(self):
        return PlatformSetting.load()

    def perform_update(self, serializer):
        with transaction.atomic():
            obj = serializer.save()
            self.audit("update", obj)
