"""Report and moderation endpoints (task 3.9)."""
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.profiles import display_name
from apps.accounts.models import MemberProfile
from apps.accounts.permissions import IsMainAdmin

from . import moderation as M
from .models import ModerationLog, Mute
from .permissions import IsVoicesMember
from .rules import JAAGO_ID


def fail(e: M.ModerationError):
    return Response({"error": e.message}, status=e.status)


# ------------------------------------------------------------------------------ the member

class ReportIn(serializers.Serializer):
    type = serializers.ChoiceField(choices=["post", "reply"])
    targetId = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(max_length=60)


class ReportView(APIView):
    """POST community/reports/ {"type": "post", "targetId": 12, "reason": "Spam or self-promotion"}

    Any signed-in member may report, whatever their posting level. Who reported is never shown to anyone
    but the database."""

    permission_classes = [IsVoicesMember]
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"

    def post(self, request):
        s = ReportIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            result = M.report(request.user.member_profile, d["type"], d["targetId"], d["reason"])
        except M.ModerationError as e:
            return fail(e)
        return Response(result, status=201)


# ------------------------------------------------------------------------------ the main admin

class AdminView(APIView):
    permission_classes = [IsMainAdmin]
    throttle_classes = [UserRateThrottle]


class AdminPage(LimitOffsetPagination):
    default_limit = 50
    max_limit = 200


class QueueView(AdminView):
    """GET admin/moderation/?type=post|reply&limit=&offset= : the Voices report queue, most reported first"""

    def get(self, request):
        kind = request.query_params.get("type", "")
        if kind not in ("", "post", "reply"):
            return Response({"error": "type must be post or reply."}, status=400)
        paginator = AdminPage()
        page = paginator.paginate_queryset(M.open_groups(kind), request)
        return paginator.get_paginated_response(M.queue_rows(page))


class KeepView(AdminView):
    """POST admin/moderation/<post|reply>/<id>/keep/ : the item stays live; its reports are cleared"""

    def post(self, request, kind, pk):
        try:
            return Response(M.keep(request.user, kind, pk))
        except M.ModerationError as e:
            return fail(e)


class NoteIn(serializers.Serializer):
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class RemoveView(AdminView):
    """POST admin/moderation/<post|reply>/<id>/remove/ {"note": "..."} : take it down, mute the author, flag the voucher"""

    def post(self, request, kind, pk):
        s = NoteIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            return Response(M.remove_and_mute(request.user, kind, pk, s.validated_data["note"]))
        except M.ModerationError as e:
            return fail(e)


def mute_json(m) -> dict:
    return {"jaagoId": m.member.jaago_id, "name": m.member.name, "reason": m.reason, "since": m.created_at.isoformat(),
            "liftedAt": m.lifted_at.isoformat() if m.lifted_at else None}


class MutesView(AdminView):
    """GET admin/mutes/?all=1 : members who are muted (all=1 adds the lifted ones)"""

    def get(self, request):
        qs = Mute.objects.select_related("member")
        if request.query_params.get("all") != "1":
            qs = qs.filter(lifted_at__isnull=True)
        paginator = AdminPage()
        page = paginator.paginate_queryset(qs.order_by("-created_at", "-id"), request)
        return paginator.get_paginated_response([mute_json(m) for m in page])


class LiftMuteView(AdminView):
    """POST admin/mutes/<jaagoId>/lift/"""

    def post(self, request, jaago_id):
        if not JAAGO_ID.match(jaago_id or ""):
            return Response({"error": "That is not a JAAGO ID."}, status=400)
        member = MemberProfile.objects.filter(jaago_id=jaago_id.upper()).first()
        if member is None:
            return Response({"error": "Member not found."}, status=404)
        try:
            m = M.lift_mute(request.user, member)
        except M.ModerationError as e:
            return fail(e)
        return Response(mute_json(m))


class LogView(AdminView):
    """GET admin/moderation/log/ : what moderation did, newest first (read only)"""

    def get(self, request):
        qs = ModerationLog.objects.select_related("admin", "author", "voucher").order_by("-created_at", "-id")
        paginator = AdminPage()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response([{
            "id": r.id, "action": r.action, "type": r.target_type or None, "targetId": r.target_id,
            "author": r.author.jaago_id if r.author else None, "voucher": r.voucher.jaago_id if r.voucher else None,
            "by": display_name(r.admin) if r.admin else "system", "note": r.note, "at": r.created_at.isoformat(),
        } for r in page])
