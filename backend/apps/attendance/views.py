from datetime import datetime, timedelta
from datetime import time as dtime

from django.db.models import Count
from django.utils import timezone
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.profiles import IsMemberWithProfile, avatar_url
from apps.accounts.models import MemberProfile
from apps.accounts.permissions import IsAttendanceAdmin, IsMainAdmin
from apps.impact.models import Contribution

from . import totp
from .qr import BARE, clean_code, member_ref, parse_payload
from .services import (CheckinError, check_in_manually, check_in_with_code, checked_in_count, resolve_event)


def _done(member, event, manual=False):
    """The answer the scanner screen shows: who was marked, with the photo so the desk can compare faces."""
    out = {
        "ok": True, "jaagoId": member.jaago_id, "name": member.name, "avatar": avatar_url(member),
        "event": {"id": event.pk, "title": event.title},
        "checkedIn": checked_in_count(event),  # the screen's "Checked in N / capacity"
        "at": timezone.localtime().strftime("%H:%M"),
    }
    if manual:
        out["manual"] = True
    return out


class DeskView(APIView):
    permission_classes = [IsAttendanceAdmin | IsMainAdmin]
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "scan"


class ScanIn(serializers.Serializer):
    payload = serializers.CharField(max_length=200)  # longer input is rejected by the parser, not truncated
    code = serializers.CharField(max_length=20, required=False, allow_blank=True)  # typed code, when the ID was typed
    eventId = serializers.IntegerField(required=False, min_value=1)


class ScanView(DeskView):
    """POST attendance/scan/

    Camera:  {"payload": "JAAGO|JG-2026-0042|7|483920"}
    Typed:   {"payload": "JG-2026-0042", "code": "483920"}   (the code shown on the member's card)
    """

    def post(self, request):
        s = ScanIn(data=request.data)
        s.is_valid(raise_exception=True)
        parsed = parse_payload(s.validated_data["payload"])
        if parsed is None:
            return Response({"error": "Not a JAAGO member QR."}, status=400)  # same words as the scanner screen
        code = parsed.code or clean_code(s.validated_data.get("code"))
        if code is None:
            msg = ("This QR is out of date. Ask the member to open their card again." if parsed.member_ref
                   else "Enter the 6-digit code shown on the member's card.")
            return Response({"error": msg}, status=400)
        try:
            event = resolve_event(s.validated_data.get("eventId"))
            member = MemberProfile.objects.select_related("user").filter(jaago_id=parsed.jaago_id).first()
            if member is None:
                raise CheckinError("Member not found.", 404)
            if parsed.member_ref is not None and parsed.member_ref != member_ref(member):
                raise CheckinError("This QR does not match the member.", 400)  # a forged or edited QR
            check_in_with_code(member, event, request.user, code)
        except CheckinError as e:
            return Response({"error": e.message}, status=e.status)
        return Response(_done(member, event), status=201)


class ManualIn(serializers.Serializer):
    jaagoId = serializers.RegexField(BARE, max_length=12)
    reason = serializers.CharField(max_length=200, trim_whitespace=True)
    eventId = serializers.IntegerField(required=False, min_value=1)


class ManualView(DeskView):
    """POST attendance/manual/ {"jaagoId": "JG-2026-0042", "reason": "Phone battery died"}

    For a member whose phone cannot show the code. It needs a reason, is capped per admin per event,
    is flagged "manual" and goes to the audit log."""

    throttle_scope = "manual"

    def post(self, request):
        s = ManualIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            event = resolve_event(d.get("eventId"))
            member = MemberProfile.objects.select_related("user").filter(jaago_id=d["jaagoId"].upper()).first()
            if member is None:
                raise CheckinError("Member not found.", 404)
            check_in_manually(member, event, request.user, d["reason"])
        except CheckinError as e:
            return Response({"error": e.message}, status=e.status)
        return Response(_done(member, event, manual=True), status=201)


class TodayPage(LimitOffsetPagination):
    default_limit = 50
    max_limit = 200


class TodayView(APIView):
    """GET attendance/today/?eventId=&limit=&offset=

    Everyone marked present today (QR scans and manual ones, from every desk), newest first. This is the
    scanner's "Check-in log", the "N checked in today" counters, and the main admin's overview card.
    `total` and `byEvent` cover the whole day whatever page is asked for."""

    permission_classes = [IsAttendanceAdmin | IsMainAdmin]
    throttle_classes = [UserRateThrottle]

    def get(self, request):
        event_id = request.query_params.get("eventId")
        if event_id is not None and not (event_id.isascii() and event_id.isdigit() and int(event_id) > 0):
            return Response({"error": "eventId must be a positive number."}, status=400)
        today = timezone.localdate()
        start = timezone.make_aware(datetime.combine(today, dtime.min))
        # a time range on created_at (not occurred_on) so the (source, created_at) index is used
        day = Contribution.objects.filter(
            source__in=[Contribution.Source.QR_SCAN, Contribution.Source.MANUAL], status=Contribution.Status.VERIFIED,
            created_at__gte=start, created_at__lt=start + timedelta(days=1),
        )
        by_event = [
            {"eventId": r["event_id"], "title": r["event__title"], "count": r["n"]}
            for r in day.values("event_id", "event__title").annotate(n=Count("id")).order_by("-n", "event_id")
        ]
        rows = day.filter(event_id=int(event_id)) if event_id else day
        paginator = TodayPage()
        page = paginator.paginate_queryset(rows.select_related("member", "event").order_by("-created_at", "-id"), request)
        data = paginator.get_paginated_response([
            {"jaagoId": c.member.jaago_id, "name": c.member.name, "avatar": avatar_url(c.member),
             "at": timezone.localtime(c.created_at).strftime("%H:%M"),
             "event": {"id": c.event_id, "title": c.event.title if c.event else None},
             "manual": c.source == Contribution.Source.MANUAL,
             "reason": c.review_note if c.source == Contribution.Source.MANUAL else ""}
            for c in page
        ]).data
        data.update({"date": today.isoformat(), "total": sum(e["count"] for e in by_event), "byEvent": by_event})
        return Response(data)


class MemberQrView(APIView):
    """GET member/qr/: what the member's card needs to draw a rotating QR, even with no signal later.

    The secret belongs to this member only. The card keeps it on the phone and computes a new code
    every 15 seconds (the exact algorithm is in totp.py). `serverTime` lets the phone correct its clock."""

    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "qr"

    def get(self, request):
        me = request.user.member_profile
        return Response({
            "jaagoId": me.jaago_id, "memberRef": member_ref(me),
            "secret": totp.secret_b64(me), "algorithm": "HMAC-SHA256",
            "stepSeconds": totp.STEP_SECONDS, "digits": totp.DIGITS,
            "serverTime": int(totp._now()),
        })
