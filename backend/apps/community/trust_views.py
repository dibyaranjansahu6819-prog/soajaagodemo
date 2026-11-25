"""Voices trust endpoints (task 3.13), on top of Person 1's trust records.

Person 1 owns vouching and the disclaimer, so these are NOT here any more:
    POST member/vouch/          POST admin/trust/founding/        GET member/trust/        GET/POST member/disclaimer/

What Voices adds:
    GET  community/trust/                         my Voices trust card (pending / trusted / revoked, activities, vouches given)
    GET  admin/voices/trust/                      the vouch records with status, counts, search
    GET  admin/trust/<jaagoId>/chain/             member -> voucher -> ... -> main admin, with each one's status
    POST admin/trust/<jaagoId>/revoke/            take Voices access away
    POST admin/trust/<jaagoId>/contact-voucher/   record that the voucher was contacted
    GET  admin/trust/flags/                       vouchers waiting to be contacted
    POST admin/trust/flags/<id>/contacted/
    GET  admin/members/summary/?ids=              what the Members table shows per member
"""
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from apps.accounts.profiles import IsMemberWithProfile
from apps.accounts.models import MemberProfile, TrustRecord
from apps.accounts.permissions import IsMainAdmin
from config.api.plain import PlainAPIView as APIView

from . import trust as T
from .models import VoucherFlag
from .rules import JAAGO_ID


def error(e: T.TrustError):
    return Response({"error": e.message}, status=e.status)


# ------------------------------------------------------------------------------ the member

class MyTrustView(APIView):
    """GET community/trust/: my Voices status, who vouched for me, what I still need, and the vouches I gave.
    (Person 1's member/trust/ answers the simpler "am I trusted" question.)"""

    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle]

    def get(self, request):
        return Response(T.my_trust(request.user.member_profile))


# ------------------------------------------------------------------------------ the main admin

class AdminView(APIView):
    permission_classes = [IsMainAdmin]
    throttle_classes = [UserRateThrottle]


class TrustPage(LimitOffsetPagination):
    default_limit = 50
    max_limit = 200


def member_by_id(jaago_id):
    """(member, None) or (None, error response) for a JAAGO ID taken from the URL."""
    if not JAAGO_ID.match(jaago_id or ""):
        return None, Response({"error": "That is not a JAAGO ID."}, status=400)
    member = MemberProfile.objects.filter(jaago_id=jaago_id.upper()).first()
    if member is None:
        return None, Response({"error": "Member not found."}, status=404)
    return member, None


class AdminTrustView(AdminView):
    """GET admin/voices/trust/?status=trusted|pending|revoked&q=&limit=&offset=  -> the vouch records and the counts"""

    def get(self, request):
        status = request.query_params.get("status", "")
        if status and status not in (T.TRUSTED, T.PENDING, T.REVOKED):
            return Response({"error": "status must be trusted, pending or revoked."}, status=400)
        base = TrustRecord.objects.all()
        rows = T.with_offline(base).select_related("member", "vouched_by__member_profile")
        rows = T.search(T.filter_status(rows, status), request.query_params.get("q")).order_by("-created_at", "-id")
        paginator = TrustPage()
        page = paginator.paginate_queryset(rows, request)
        data = paginator.get_paginated_response([T.row_json(t) for t in page]).data
        data["counts"] = T.counts(base)
        return Response(data)


class AdminChainView(AdminView):
    """GET admin/trust/<jaagoId>/chain/ -> member, their voucher, theirs ... up to the main admin"""

    def get(self, request, jaago_id):
        member, err = member_by_id(jaago_id)
        if err:
            return err
        links = T.chain(member)
        if not links:
            return Response({"error": "This member is not on the trust list."}, status=404)
        return Response({"chain": links})


class ReasonIn(serializers.Serializer):
    reason = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class AdminRevokeView(AdminView):
    """POST admin/trust/<jaagoId>/revoke/ {"reason": "..."} : the member can no longer post or vouch; their voucher is flagged"""

    def post(self, request, jaago_id):
        member, err = member_by_id(jaago_id)
        if err:
            return err
        s = ReasonIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            T.revoke(request.user, member, s.validated_data["reason"])
        except T.TrustError as e:
            return error(e)
        return Response({"jaagoId": member.jaago_id, "status": T.REVOKED})


class NoteIn(serializers.Serializer):
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class AdminContactVoucherView(AdminView):
    """POST admin/trust/<jaagoId>/contact-voucher/ {"note": "..."}"""

    def post(self, request, jaago_id):
        member, err = member_by_id(jaago_id)
        if err:
            return err
        s = NoteIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            flag = T.contact_voucher(request.user, member, s.validated_data["note"])
        except T.TrustError as e:
            return error(e)
        return Response({"id": flag.pk, "voucher": flag.voucher.jaago_id, "contactedAt": flag.contacted_at.isoformat()}, status=201)


def flag_json(f) -> dict:
    return {
        "id": f.id, "reason": f.reason, "detail": f.detail, "createdAt": f.created_at.isoformat(),
        "contactedAt": f.contacted_at.isoformat() if f.contacted_at else None,
        "member": {"jaagoId": f.member.jaago_id, "name": f.member.name},
        # the admin needs a way to reach the voucher; mobile numbers are shown to the main admin only
        "voucher": {"jaagoId": f.voucher.jaago_id, "name": f.voucher.name, "mobile": f.voucher.mobile},
    }


class AdminFlagsView(AdminView):
    """GET admin/trust/flags/?all=1 : vouchers waiting to be contacted (all=1 also shows the done ones)"""

    def get(self, request):
        qs = VoucherFlag.objects.select_related("member", "voucher")
        if request.query_params.get("all") != "1":
            qs = qs.filter(contacted_at__isnull=True)
        paginator = TrustPage()
        page = paginator.paginate_queryset(qs.order_by("-created_at", "-id"), request)
        return paginator.get_paginated_response([flag_json(f) for f in page])


class AdminFlagContactedView(AdminView):
    """POST admin/trust/flags/<id>/contacted/ : the voucher has been contacted"""

    def post(self, request, pk):
        flag = VoucherFlag.objects.select_related("member", "voucher").filter(pk=pk).first()
        if flag is None:
            return Response({"error": "Flag not found."}, status=404)
        try:
            T.mark_contacted(request.user, flag)
        except T.TrustError as e:
            return error(e)
        return Response(flag_json(flag))


class AdminMemberSummaryView(AdminView):
    """GET admin/members/summary/?ids=JG-2026-0042,JG-2026-0043 (at most 100): what the Members table shows
    per member: semester badge, events attended, verified hours, and Voices access (trusted or read only)."""

    def get(self, request):
        from .summaries import MAX_IDS, member_summaries

        raw = [i.strip().upper() for i in (request.query_params.get("ids") or "").split(",") if i.strip()]
        if not raw:
            return Response({"error": "Give ids, a comma-separated list of JAAGO IDs."}, status=400)
        if len(raw) > MAX_IDS:
            return Response({"error": f"At most {MAX_IDS} ids at a time."}, status=400)
        if not all(JAAGO_ID.match(i) for i in raw):
            return Response({"error": "Every id must look like JG-2026-0042."}, status=400)
        members = MemberProfile.objects.filter(jaago_id__in=raw)
        rows = member_summaries(list(members))
        return Response({"members": {r["jaagoId"]: r for r in rows.values()}})
