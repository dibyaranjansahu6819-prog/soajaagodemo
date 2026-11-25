"""Public, member and tracking endpoints added for the newest frontend.

Public (no login, cached like the rest of apps/content/views.py), mounted at /api/v1/public/:
    pillars/  initiatives/  map-markers/  growth/  site-content/  teaching-log/?event=<id>[&date=YYYY-MM-DD]
    track/    POST {"route": "events"} counts one page view (allow-listed pages only)

Members only (IsMemberWithProfile), mounted at /api/v1/:
    POST   sos/<id>/respond/            "Respond to SOS": confirm you are ready (once per alert)
    POST   pledges/<id>/like/           like a pledge card;  DELETE the same URL takes it back
    GET    me/pledge-likes/             the ids of the pledges I liked
    GET    member/mission-briefs/<id>/  the brief of a mission I have joined (squad members only)
    GET    member/event-dispatch/       the field call for each event, keyed by event id
    GET    member/live-wire/            the newest Live Wire lines

Every write is one transaction; counters move with F() in the same transaction as the row they count, and a second
request that would repeat the action answers 409.
"""
import datetime as dt

from django.db import IntegrityError, transaction
from django.db.models import F, Sum
from django.utils import timezone
from rest_framework import exceptions, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, SimpleRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from . import extra_serializers as es
from .admin_deps import IsMemberWithProfile
from .cache_utils import invalidate_public
from .models import (
    EventDispatch, GrowthPoint, Initiative, MapMarker, MissionBrief, PillarDef, Pledge, PledgeLike, RouteView,
    SiteContent, SOSAlert, SOSResponse, TeachingSession, WireItem,
)
from .tracking import ROUTES
from .views import MAX_ROWS, PublicReadView, error_exception_handler

MAX_LIKES_LISTED = 500
WIRE_LINES = 30
GROWTH_MONTHS = 36


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Already done."


# ---------------------------------------------------------------- public reads


class PublicPillarsView(PublicReadView):
    cache_name = "pillars"

    def build(self, request):
        return self.capped(request, PillarDef.objects.all(), es.PillarDefSerializer)


class PublicInitiativesView(PublicReadView):
    cache_name = "initiatives"

    def build(self, request):
        return self.capped(request, Initiative.objects.all(), es.InitiativeSerializer)


class PublicMapMarkersView(PublicReadView):
    cache_name = "map-markers"

    def build(self, request):
        return self.capped(request, MapMarker.objects.all(), es.MapMarkerSerializer)


class PublicGrowthView(PublicReadView):
    """The newest 36 months, oldest first (the chart's left-to-right order)."""
    cache_name = "growth"

    def build(self, request):
        rows = list(GrowthPoint.objects.order_by("-period")[:GROWTH_MONTHS])[::-1]
        return es.GrowthPointSerializer(rows, many=True).data


class PublicSiteContentView(PublicReadView):
    """{section: {"data": ..., "placeholder": bool}} for every section that has been saved."""
    cache_name = "site-content"

    def build(self, request):
        return {row.key: {"data": row.data, "placeholder": row.placeholder} for row in SiteContent.objects.all()[:MAX_ROWS]}


class PublicTeachingLogView(PublicReadView):
    """Today's teaching sessions for one event (or another day with ?date=). The event id is a query parameter so it is
    part of the cache key."""
    cache_name = "teaching-log"

    def build(self, request):
        event = request.query_params.get("event", "")
        if not (event.isascii() and event.isdigit() and len(event) <= 9):
            raise exceptions.ValidationError("event must be an event id.")
        raw = request.query_params.get("date")
        day = es.parse_iso_date(raw) if raw is not None else timezone.localdate()
        if day is None:
            raise exceptions.ValidationError("date must look like 2026-11-21.")
        rows = list(TeachingSession.objects.filter(event_id=int(event), date=day)[:MAX_ROWS])
        return {
            "date": day.isoformat(),
            "sessions": es.TeachingSessionSerializer(rows, many=True).data,
            "children": sum(r.children for r in rows),
            "volunteers": sum(r.volunteers for r in rows),
        }


# ---------------------------------------------------------------- page-view tracking


class TrackThrottle(SimpleRateThrottle):
    """Per IP, so one visitor (or a script) cannot swamp the counters."""
    scope = "track"
    rate = "120/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class TrackView(APIView):
    """POST /public/track/ {"route": "events"}. Only pages listed in tracking.ROUTES count; nothing about the visitor is
    stored, only a per-page, per-day number."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [TrackThrottle]
    http_method_names = ["post", "options"]

    def get_exception_handler(self):
        return error_exception_handler

    def post(self, request):
        route = request.data.get("route") if isinstance(request.data, dict) else None
        if not isinstance(route, str) or route not in ROUTES:
            raise exceptions.ValidationError("Unknown page.")
        today = timezone.localdate()
        if not RouteView.objects.filter(route=route, day=today).update(views=F("views") + 1):
            try:
                with transaction.atomic():
                    RouteView.objects.create(route=route, day=today, views=1)
            except IntegrityError:  # another visitor created today's row a moment ago
                RouteView.objects.filter(route=route, day=today).update(views=F("views") + 1)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- members


class MemberView(APIView):
    """A member-only read: default-deny, the normal per-user throttle."""
    permission_classes = [IsMemberWithProfile]


class MemberWriteView(MemberView):
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"


class SOSRespondView(MemberWriteView):
    """Confirm you are ready to respond to the active SOS alert. Once per member per alert (409 after that)."""

    def post(self, request, pk):
        with transaction.atomic():
            alert = SOSAlert.objects.select_for_update().filter(pk=pk).first()
            if alert is None:
                raise exceptions.NotFound("Alert not found.")
            if not alert.active or alert.resolved_at is not None:
                raise Conflict("This alert is no longer active.")
            try:
                with transaction.atomic():
                    SOSResponse.objects.create(alert=alert, member=request.user)
            except IntegrityError:
                raise Conflict("You have already confirmed you can respond.")
            SOSAlert.objects.filter(pk=pk).update(responded_count=F("responded_count") + 1)
            count = SOSAlert.objects.values_list("responded_count", flat=True).get(pk=pk)
        invalidate_public("sos")  # the banner shows the count; an emergency is when it should be fresh
        return Response({"responded": True, "respondedCount": count}, status=status.HTTP_201_CREATED)


class PledgeLikeView(MemberWriteView):
    """POST likes a pledge card (409 if already liked). DELETE takes the like back (404 if there was none)."""

    def post(self, request, pk):
        with transaction.atomic():
            pledge = Pledge.objects.filter(pk=pk).first()
            if pledge is None:
                raise exceptions.NotFound("Pledge not found.")
            try:
                with transaction.atomic():
                    PledgeLike.objects.create(pledge=pledge, member=request.user)
            except IntegrityError:
                raise Conflict("You already liked this pledge.")
            Pledge.objects.filter(pk=pk).update(like_count=F("like_count") + 1)
            pledge.refresh_from_db(fields=["initial_likes", "like_count"])
        return Response({"liked": True, "likes": pledge.initial_likes + pledge.like_count}, status=status.HTTP_201_CREATED)

    def delete(self, request, pk):
        with transaction.atomic():
            pledge = Pledge.objects.filter(pk=pk).first()
            if pledge is None:
                raise exceptions.NotFound("Pledge not found.")
            removed, _ = PledgeLike.objects.filter(pledge=pledge, member=request.user).delete()
            if not removed:
                raise exceptions.NotFound("You have not liked this pledge.")
            Pledge.objects.filter(pk=pk, like_count__gt=0).update(like_count=F("like_count") - 1)
            pledge.refresh_from_db(fields=["initial_likes", "like_count"])
        return Response({"liked": False, "likes": pledge.initial_likes + pledge.like_count})


class MyPledgeLikesView(MemberView):
    def get(self, request):
        ids = PledgeLike.objects.filter(member=request.user).order_by("-created_at").values_list("pledge_id", flat=True)
        return Response({"ids": list(ids[:MAX_LIKES_LISTED])})


class MissionBriefView(MemberView):
    """The brief of mission <id>, only for a member who has joined its squad (status CLAIMED). Anyone else: 403, and the
    same answer whether or not a brief exists, so it does not reveal which missions have one."""
    def get(self, request, pk):
        from apps.registrations.models import SquadClaim  # late import: registrations imports content
        if not SquadClaim.objects.filter(member=request.user, mission_id=pk, status=SquadClaim.Status.CLAIMED).exists():
            raise exceptions.PermissionDenied("Join the squad to see the brief.")
        brief = MissionBrief.objects.filter(mission_id=pk).first()
        if brief is None:
            raise exceptions.NotFound("No brief has been written for this mission yet.")
        return Response(es.MissionBriefSerializer(brief).data)


class EventDispatchView(MemberView):
    def get(self, request):
        rows = EventDispatch.objects.all()[:MAX_ROWS * 2]
        return Response({"dispatch": {str(r.event_id): es.EventDispatchSerializer(r).data for r in rows}})


class LiveWireView(MemberView):
    def get(self, request):
        return Response({"items": es.WireItemSerializer(WireItem.objects.all()[:WIRE_LINES], many=True).data})


def window_start(days):
    return timezone.localdate() - dt.timedelta(days=days - 1)


def route_totals(days, top):
    """[(name, views)] for the busiest pages in the last `days` days. Reads the small RouteView table only."""
    rows = (RouteView.objects.filter(day__gte=window_start(days)).values("route")
            .annotate(total=Sum("views")).order_by("-total", "route")[:top])
    return [(ROUTES.get(r["route"], r["route"]), r["total"]) for r in rows]
