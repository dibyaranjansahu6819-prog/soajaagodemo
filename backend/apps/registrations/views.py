"""
Member sign-ups (task 2.6), mounted at /api/v1/.

Default-deny: every view uses TokenAuthentication + IsMember. Anonymous -> 401, other roles
-> 403. Every query is scoped to the signed-in member. Capacity is enforced in services.py
with a row lock. Errors are {"error": "message"}.
"""
from django.core.paginator import EmptyPage, Paginator
from django.db import transaction
from django.utils import timezone
from rest_framework import exceptions, status
from rest_framework.parsers import JSONParser
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView, exception_handler

from apps.content.models import Campaign, Event, Mission

from . import services
from .deps import IsMember, log_action
from .models import CampaignJoin, EventRegistration, SquadClaim
from .serializers import (
    AnswersInputSerializer, CampaignJoinSerializer, ClaimInputSerializer, EventRegistrationSerializer,
    SquadClaimSerializer, with_position,
)

MAX_ROWS = 100
MAX_LIST = 500  # safety cap on rows read per source for the commitments list


class Conflict(exceptions.APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This action is not available."


def _first_message(data, prefix=""):
    if isinstance(data, dict):
        for key, value in data.items():
            return _first_message(value, "" if key in ("detail", "non_field_errors") else str(key))
        return "Request failed."
    if isinstance(data, list):
        return _first_message(data[0], prefix) if data else "Request failed."
    return f"{prefix}: {data}" if prefix else str(data)


def registration_exception_handler(exc, context):
    """{"error": "message"} for every error; status codes and headers are kept."""
    response = exception_handler(exc, context)
    if response is not None:
        response.data = {"error": _first_message(response.data)}
    return response


class IPThrottle(SimpleRateThrottle):
    """About 40 requests a minute per IP across the sign-up endpoints."""
    scope = "registrations"
    rate = "40/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class DeniedThrottle(IPThrottle):
    """Counts refused attempts per IP so the endpoints can't be probed."""
    scope = "registrations_denied"
    rate = "30/min"


class MemberBase(APIView):
    permission_classes = [IsMember]
    throttle_classes = [IPThrottle]
    renderer_classes = [JSONRenderer]
    parser_classes = [JSONParser]

    def get_exception_handler(self):
        return registration_exception_handler

    def permission_denied(self, request, message=None, code=None):
        throttle = DeniedThrottle()
        if not throttle.allow_request(request, self):
            raise exceptions.Throttled(wait=throttle.wait())
        super().permission_denied(request, message=message, code=code)

    def respond(self, kind, serializer_class, record_id, created):
        queryset = kind.model.objects.filter(member=self.request.user)
        record = with_position(queryset, kind.parent_field).get(pk=record_id)
        return Response(serializer_class(record).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


def _event_closed(event):
    return "This event has ended." if event.status == Event.Status.COMPLETED else None


def _mission_closed(mission):
    return "This mission has ended." if mission.status == Mission.Status.COMPLETED else None


class EventRegisterView(MemberBase):
    def post(self, request, pk):
        event = Event.objects.filter(pk=pk).first()
        if event is None:
            raise exceptions.NotFound("Event not found.")
        extra = {}
        if event.reg_fields:
            form = AnswersInputSerializer(data=request.data, context={"reg_fields": event.reg_fields})
            form.is_valid(raise_exception=True)
            extra["answers"] = form.validated_data["answers"]
        try:
            record_id, created = services.join(services.EVENTS, Event, request.user, pk, _event_closed, **extra)
        except LookupError:
            raise exceptions.NotFound("Event not found.")
        except services.Closed as exc:
            raise Conflict(str(exc))
        return self.respond(services.EVENTS, EventRegistrationSerializer, record_id, created)


class EventCancelView(MemberBase):
    def post(self, request, pk):
        try:
            record_id = services.leave(services.EVENTS, Event, request.user, pk)
        except LookupError:
            raise exceptions.NotFound("Registration not found.")
        return self.respond(services.EVENTS, EventRegistrationSerializer, record_id, False)


class MissionClaimView(MemberBase):
    def post(self, request, pk):
        form = ClaimInputSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        try:
            record_id, created = services.join(
                services.MISSIONS, Mission, request.user, pk, _mission_closed, role=form.validated_data["role"])
        except LookupError:
            raise exceptions.NotFound("Mission not found.")
        except services.Closed as exc:
            raise Conflict(str(exc))
        return self.respond(services.MISSIONS, SquadClaimSerializer, record_id, created)


class MissionLeaveView(MemberBase):
    def post(self, request, pk):
        try:
            record_id = services.leave(services.MISSIONS, Mission, request.user, pk)
        except LookupError:
            raise exceptions.NotFound("Squad claim not found.")
        return self.respond(services.MISSIONS, SquadClaimSerializer, record_id, False)


class CampaignJoinView(MemberBase):
    def post(self, request, pk):
        with transaction.atomic():
            campaign = Campaign.objects.filter(pk=pk).first()
            if campaign is None:
                raise exceptions.NotFound("Campaign not found.")
            if campaign.ends and campaign.ends < timezone.localdate():
                raise Conflict("This campaign has ended.")
            join, created = CampaignJoin.objects.get_or_create(member=request.user, campaign=campaign)
            if created:
                log_action(request.user, "campaign.join", f"campaign:{campaign.pk}")
        return Response(CampaignJoinSerializer(join).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class CommitmentsView(MemberBase):
    """The member's upcoming events, missions and campaigns, soonest first. Paginated."""

    def get(self, request):
        today = timezone.localdate()
        me = request.user
        items = []
        events = with_position(EventRegistration.objects.filter(
            member=me, status__in=["REGISTERED", "WAITLISTED"], event__date__gte=today,
        ).exclude(event__status=Event.Status.COMPLETED).select_related("event"), "event")
        for r in events[:MAX_LIST]:
            items.append(dict(type="event", id=r.event_id, title=r.event.title, date=r.event.date,
                              status=r.status, position=r.position, role=None))
        missions = with_position(SquadClaim.objects.filter(
            member=me, status__in=["CLAIMED", "WAITLISTED"], mission__end_date__gte=today,
        ).exclude(mission__status=Mission.Status.COMPLETED).select_related("mission"), "mission")
        for r in missions[:MAX_LIST]:
            items.append(dict(type="mission", id=r.mission_id, title=r.mission.title, date=r.mission.start_date,
                              status=r.status, position=r.position, role=r.role))
        joins = CampaignJoin.objects.filter(member=me).select_related("campaign")
        for r in joins.exclude(campaign__ends__lt=today)[:MAX_LIST]:
            items.append(dict(type="campaign", id=r.campaign_id, title=r.campaign.title, date=r.campaign.ends,
                              status="JOINED", position=None, role=None))
        items.sort(key=lambda i: (i["date"] is None, i["date"], i["type"], i["id"]))
        for i in items:
            i["date"] = i["date"].isoformat() if i["date"] else None

        try:
            size = min(max(int(request.query_params.get("pageSize", 20)), 1), MAX_ROWS)
            number = int(request.query_params.get("page", 1))
        except ValueError:
            raise exceptions.ValidationError("page and pageSize must be numbers.")
        paginator = Paginator(items, size)
        try:
            page = paginator.page(number)
        except EmptyPage:
            raise exceptions.NotFound("Invalid page.")
        return Response({"count": paginator.count, "results": list(page)})
