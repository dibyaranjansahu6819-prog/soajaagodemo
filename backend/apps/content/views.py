"""
Public read APIs (task 2.2): GET /api/v1/public/<events|missions|sos|stats|gallery|videos|legends|pledges>/

- No login, explicit AllowAny, GET/HEAD only (other methods -> 405).
- No authentication classes, so the session is never read: no cookies, no Vary: Cookie.
- Each response is cached for 60 s in the default Django cache (Redis once Person 1
  configures CACHES; until then the per-process local-memory default). The key includes
  host, endpoint and the normalised query string (page, pageSize, status).
  A cache hit makes 0 database queries.
- Cache-Control: public, s-maxage=60 so the CDN can serve it.
- Errors are {"error": "message"}.
- These models have no foreign keys, so select_related / prefetch_related are not needed:
  each endpoint is one SELECT (plus one COUNT when paginated).
"""
import hashlib
import json

from django.core.cache import cache
from django.core.serializers.json import DjangoJSONEncoder
from django.db.models import Case, CharField, DateField, F, IntegerField, Q, Value, When
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import exception_handler
from config.api.plain import PlainAPIView as APIView

from . import cohort
from . import serializers as s
from .cache_utils import public_version
from .models import Event, GalleryItem, Legend, Mission, PlatformSetting, Pledge, SiteStat, SOSAlert, TeamMember, Video

CACHE_SECONDS = 60
CACHE_CONTROL = f"public, s-maxage={CACHE_SECONDS}"
MAX_ROWS = 100
YOUTUBE_ID_RE = r"^[A-Za-z0-9_-]{11}$"


def error_exception_handler(exc, context):
    """DRF errors as {"error": "message"}; status codes and headers (Retry-After) kept."""
    response = exception_handler(exc, context)
    if response is not None:
        data = response.data
        if isinstance(data, dict) and "detail" in data:
            message = str(data["detail"])
        elif isinstance(data, list) and data:
            message = str(data[0])
        elif isinstance(data, dict) and data:
            first = next(iter(data.values()))
            message = str(first[0] if isinstance(first, list) and first else first)
        else:
            message = "Request failed."
        response.data = {"error": message}
    return response


class PublicReadThrottle(AnonRateThrottle):
    """Per-IP limit for public reads. Generous because the CDN absorbs most traffic and
    a whole venue can share one IP at an event."""
    scope = "public_read"
    rate = "600/min"


class PublicPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "pageSize"
    max_page_size = MAX_ROWS


class PublicReadView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicReadThrottle]
    renderer_classes = [JSONRenderer]
    http_method_names = ["get", "head"]
    cache_name = ""  # set by subclasses

    def get_exception_handler(self):
        return error_exception_handler

    def cache_key(self, request):
        query = sorted((k, v) for k, values in request.GET.lists() for v in values)
        raw = json.dumps([request.get_host(), self.cache_name, query, public_version(self.cache_name)])
        return f"content:public:v1:{self.cache_name}:{hashlib.sha256(raw.encode()).hexdigest()}"

    def get(self, request):
        key = self.cache_key(request)
        data = cache.get(key)
        if data is None:
            # Plain JSON types only, so the cached value never holds a serializer.
            data = json.loads(json.dumps(self.build(request), cls=DjangoJSONEncoder))
            cache.set(key, data, CACHE_SECONDS)
        response = Response(data)
        response["Cache-Control"] = CACHE_CONTROL
        return response

    def build(self, request):
        raise NotImplementedError

    def paginated(self, request, queryset, serializer_class):
        paginator = PublicPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = serializer_class(page, many=True, context={"request": request}).data
        return paginator.get_paginated_response(rows).data

    def capped(self, request, queryset, serializer_class):
        return serializer_class(queryset[:MAX_ROWS], many=True, context={"request": request}).data


class PublicEventsView(PublicReadView):
    """LIVE first, then UPCOMING soonest first, then COMPLETED newest first
    (HeroSection sorts by status; SOSMarquee takes the first 3 UPCOMING).
    Optional ?status=LIVE|UPCOMING|COMPLETED. Paginated."""
    cache_name = "events"

    def build(self, request):
        qs = Event.objects.annotate(
            status_rank=Case(
                When(status=Event.Status.LIVE, then=Value(0)),
                When(status=Event.Status.UPCOMING, then=Value(1)),
                default=Value(2),
                output_field=IntegerField(),
            ),
            upcoming_date=Case(
                When(status=Event.Status.COMPLETED, then=Value(None)),
                default=F("date"),
                output_field=DateField(),
            ),
        ).order_by(
            "status_rank", F("upcoming_date").asc(nulls_last=True), F("date").desc(),
            "start_time", "id",
        )
        status = request.query_params.get("status")
        if status is not None:
            status = status.upper()
            if status not in Event.Status.values:
                raise ValidationError("status must be LIVE, UPCOMING or COMPLETED.")
            qs = qs.filter(status=status)
        return self.paginated(request, qs, s.EventSerializer)


class PublicMissionsView(PublicReadView):
    cache_name = "missions"

    def build(self, request):
        return self.capped(request, Mission.objects.order_by("-start_date", "id"), s.MissionSerializer)


class PublicSOSView(PublicReadView):
    """Only the newest active, unresolved alert; an inactive placeholder otherwise."""
    cache_name = "sos"

    def build(self, request):
        alert = (SOSAlert.objects.filter(active=True, resolved_at__isnull=True)
                 .order_by("-created_at", "-id").first())
        return s.SOSAlertSerializer(alert).data if alert else dict(s.SOS_NONE)


class PublicStatsView(PublicReadView):
    """Flat {key: value} object, the GLOBAL_STATS shape."""
    cache_name = "stats"

    def build(self, request):
        return dict(SiteStat.objects.order_by("key").values_list("key", "value")[:MAX_ROWS])


class PublicGalleryView(PublicReadView):
    cache_name = "gallery"

    def build(self, request):
        qs = GalleryItem.objects.order_by(
            "order", F("year").desc(nulls_last=True), "-created_at", "id"
        )
        return self.paginated(request, qs, s.GalleryItemSerializer)


class PublicTeamView(PublicReadView):
    """The people on the About page, in the admin's saved order."""
    cache_name = "team"

    def build(self, request):
        return self.capped(request, TeamMember.objects.order_by("order", "id"), s.TeamMemberSerializer)


class PublicVideosView(PublicReadView):
    """YouTube ids only, in the admin's saved order."""
    cache_name = "videos"

    def build(self, request):
        qs = Video.objects.filter(youtube_id__regex=YOUTUBE_ID_RE).order_by("order", "-created_at", "id")
        return self.capped(request, qs, s.VideoSerializer)


class PublicLegendsView(PublicReadView):
    """Honour wall in display order. No ranking.

    Default: the current year's legends ("Legends of the Year"). ?year=2025-26 shows one past year; ?scope=all is the
    all-time wall (newest year first). A legend with no year stamped yet belongs to the current year."""
    cache_name = "legends"

    def build(self, request):
        # read the setting without creating it: a public GET never writes
        stored = PlatformSetting.objects.filter(pk=1).values_list("legends_year", flat=True).first()
        current = stored or cohort.cohort_for(timezone.localdate())
        year, scope = request.query_params.get("year"), request.query_params.get("scope")
        qs = Legend.objects.all()
        if scope == "all":
            qs = qs.annotate(year_shown=Case(When(cohort="", then=Value(current)), default=F("cohort"),
                                             output_field=CharField())).order_by(
                "-year_shown", "order", "name", "id")
        else:
            if scope not in (None, ""):
                raise ValidationError("scope can only be 'all'.")
            if year is not None and not cohort.is_valid(year):
                raise ValidationError("year must look like 2026-27.")
            wanted = year or current
            match = Q(cohort=wanted)
            if wanted == current:
                match |= Q(cohort="")  # not stamped yet: still this year's
            qs = qs.filter(match).order_by("order", "name", "id")
        return s.LegendSerializer(qs[:MAX_ROWS], many=True, context={"request": request, "current_cohort": current}).data


class PublicPledgesView(PublicReadView):
    cache_name = "pledges"

    def build(self, request):
        return self.capped(request, Pledge.objects.order_by("-date", "-created_at", "id"), s.PledgeSerializer)
