"""Task 1.9 — trust and vouch endpoints.

  POST member/vouch/                       trusted member   {jaagoId, regNo, note}
  GET  member/trust/                       any member       own trust state
  POST admin/trust/founding/               main admin       {jaagoIds, note?}
  GET  admin/trust/                        main admin       paginated records
  GET  admin/members/<id>/trust-chain/     main admin       the chain back to the main admin

An untrusted member (or any other role) calling POST member/vouch/ gets 403 before the body is read.
"""
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from config.api.pagination import NoCountPagination

from . import directory, trust
from .admin_views import AdminAPIView
from .models import TrustRecord
from .permissions import IsMainAdmin, IsMember, IsTrustedMember
from .throttles import VouchRateThrottle
from .trust_serializers import FoundingSeedSerializer, TrustRecordSerializer, VouchSerializer
from .views import _no_store


class VouchView(APIView):
    permission_classes = [IsTrustedMember]
    throttle_classes = [VouchRateThrottle]

    def post(self, request):
        data = VouchSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        v = data.validated_data
        record = trust.vouch(request.user, v["jaago_id"], v["reg_no"], v["note"], request=request)
        return _no_store(Response(
            {"member": {"name": record.member.name, "jaagoId": record.member.jaago_id}, "vouchedAt": record.created_at},
            status=status.HTTP_201_CREATED,
        ))


class MyTrustView(APIView):
    permission_classes = [IsMember]

    def get(self, request):
        record = trust.record_for_user(request.user)
        if record is None or not trust.is_trusted(request.user):  # a broken chain is not trusted
            body = {"trusted": False, "vouchedBy": None, "since": None}
        else:
            body = {"trusted": True, "vouchedBy": trust.voucher_label(record.vouched_by), "since": record.created_at}
        return _no_store(Response(body))


class FoundingSeedView(AdminAPIView):
    permission_classes = [IsMainAdmin]

    def post(self, request):
        data = FoundingSeedSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        created, skipped = trust.seed_founding(
            request.user, data.validated_data["jaago_ids"], data.validated_data["note"], request=request
        )
        return _no_store(Response(
            {"trusted": [p.jaago_id for p in created], "alreadyTrusted": skipped}, status=status.HTTP_200_OK
        ))


class TrustRecordListView(AdminAPIView):
    permission_classes = [IsMainAdmin]

    def get(self, request):
        queryset = TrustRecord.objects.select_related("member", "vouched_by__member_profile").order_by("-id")
        rows, meta = NoCountPagination().paginate(queryset, request)
        return _no_store(Response({"results": TrustRecordSerializer(rows, many=True).data, **meta}))


class TrustChainView(AdminAPIView):
    permission_classes = [IsMainAdmin]

    def get(self, request, pk):
        profile = directory.get_member(pk)
        records, root = trust.chain_for(profile)
        return _no_store(Response({
            "chain": TrustRecordSerializer(records, many=True).data,
            "root": {"type": "main_admin", "email": root.email},
        }))
