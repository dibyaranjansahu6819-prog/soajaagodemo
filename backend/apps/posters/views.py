"""
Poster submission API (task 2.4), mounted at /api/v1/posters/.

Default-deny: every view uses TokenAuthentication + IsEventAdmin. Anonymous -> 401, any
other role -> 403. An event admin only ever sees their own requests (someone else's -> 404).
Errors are {"error": "message"}. Lists are paginated, page size <= 100.
"""
from django.conf import settings
from django.core.files.storage import FileSystemStorage, default_storage
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import exceptions, generics, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle
from rest_framework.views import exception_handler

from apps.content.cache_utils import invalidate_public
from apps.content.models import Event

from .deps import IsEventAdmin, IsMainAdmin, log_action
from .models import PosterRequest
from .serializers import PosterAdminSerializer, PosterRequestSerializer, RejectSerializer
from .uploads import MAX_IMAGE_BYTES

MAX_ROWS = 100
MAX_BODY_BYTES = MAX_IMAGE_BYTES + 1024 * 1024  # image + room for the text fields


def _first_message(data, prefix=""):
    if isinstance(data, dict):
        for key, value in data.items():
            return _first_message(value, "" if key in ("detail", "non_field_errors") else str(key))
        return "Request failed."
    if isinstance(data, list):
        return _first_message(data[0], prefix) if data else "Request failed."
    return f"{prefix}: {data}" if prefix else str(data)


def poster_exception_handler(exc, context):
    """{"error": "message"} for every error; status codes and headers are kept."""
    response = exception_handler(exc, context)
    if response is not None:
        response.data = {"error": _first_message(response.data)}
    return response


class PosterReadThrottle(UserRateThrottle):
    scope = "poster_read"
    rate = "120/min"

    def allow_request(self, request, view):
        return request.method != "GET" or super().allow_request(request, view)


class PosterWriteThrottle(UserRateThrottle):
    scope = "poster_write"
    rate = "10/min"

    def allow_request(self, request, view):
        return request.method == "GET" or super().allow_request(request, view)


class PosterDeniedThrottle(SimpleRateThrottle):
    """Counts refused attempts per IP so the endpoints can't be probed."""
    scope = "poster_denied"
    rate = "30/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class PosterPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "pageSize"
    max_page_size = MAX_ROWS


class PosterBase:
    permission_classes = [IsEventAdmin]
    throttle_classes = [PosterReadThrottle, PosterWriteThrottle]
    renderer_classes = [JSONRenderer]
    parser_classes = [MultiPartParser, FormParser]
    serializer_class = PosterRequestSerializer

    def get_exception_handler(self):
        return poster_exception_handler

    def permission_denied(self, request, message=None, code=None):
        throttle = PosterDeniedThrottle()
        if not throttle.allow_request(request, self):
            raise exceptions.Throttled(wait=throttle.wait())
        super().permission_denied(request, message=message, code=code)

    def get_queryset(self):
        # Own requests only: another user's poster simply does not exist for the caller.
        return PosterRequest.objects.filter(created_by=self.request.user)


class PosterCreateView(PosterBase, generics.CreateAPIView):
    def create(self, request, *args, **kwargs):
        # Uploaded files must go to configured object storage in production, never local disk.
        if not settings.DEBUG and isinstance(default_storage, FileSystemStorage):
            return Response(
                {"error": "Poster uploads are unavailable: object storage is not configured."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_BODY_BYTES:
            return Response({"error": "Image must be 5 MB or smaller."}, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        with transaction.atomic():
            poster = serializer.save(created_by=self.request.user)  # status stays PENDING
            log_action(self.request.user, "poster.create", f"poster:{poster.pk}")


class PosterMineView(PosterBase, generics.ListAPIView):
    pagination_class = PosterPagination


class PosterDetailView(PosterBase, generics.RetrieveAPIView):
    pass


# ---------------------------------------------------------------- main admin (task 2.5)


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This poster has already been decided."


class PosterAdminBase(PosterBase):
    permission_classes = [IsMainAdmin]
    parser_classes = [JSONParser]
    serializer_class = PosterAdminSerializer

    def get_queryset(self):
        return PosterRequest.objects.select_related("created_by", "created_by__admin_profile")


class PosterAdminListView(PosterAdminBase, generics.ListAPIView):
    pagination_class = PosterPagination

    def get_queryset(self):
        wanted = self.request.query_params.get("status", PosterRequest.Status.PENDING).upper()
        if wanted not in PosterRequest.Status.values:
            raise exceptions.ValidationError("status must be PENDING, APPROVED or REJECTED.")
        return super().get_queryset().filter(status=wanted)


class PosterAdminDetailView(PosterAdminBase, generics.RetrieveAPIView):
    pass


class PosterDecisionView(PosterAdminBase, generics.GenericAPIView):
    """Locks the poster row, checks it is still PENDING, applies the decision, writes the
    audit row and refreshes the public events cache, all in one transaction."""
    verb = ""

    def post(self, request, pk):
        with transaction.atomic():
            poster = get_object_or_404(PosterRequest.objects.select_for_update(), pk=pk)
            if poster.status != PosterRequest.Status.PENDING:
                raise Conflict()
            self.decide(request, poster)
            poster.decided_by = request.user
            poster.decided_at = timezone.now()
            poster.save()
            log_action(request.user, f"poster.{self.verb}", f"poster:{poster.pk}")
            invalidate_public("events")
        poster = PosterRequest.objects.select_related("created_by", "created_by__admin_profile").get(pk=poster.pk)
        return Response(self.get_serializer(poster).data)


class PosterApproveView(PosterDecisionView):
    verb = "approve"

    def decide(self, request, poster):
        if poster.date is None or poster.time is None:
            raise exceptions.ValidationError("Date and time are required to approve a poster.")
        poster.event = Event.objects.create(
            title=poster.headline, description=poster.description, status=Event.Status.UPCOMING,
            image=poster.image.name, date=poster.date, start_time=poster.time, venue=poster.venue,
            contact=poster.contact, category="Event", action_label=poster.button_label,
            reg_fields=poster.reg_fields,
        )
        poster.status = PosterRequest.Status.APPROVED


class PosterRejectView(PosterDecisionView):
    verb = "reject"

    def decide(self, request, poster):
        form = RejectSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        poster.reject_reason = form.validated_data["reason"]
        poster.status = PosterRequest.Status.REJECTED
