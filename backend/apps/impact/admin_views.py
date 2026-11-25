"""Verification queue endpoints (task 3.5). Main admin only."""
from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from config.api.plain import PlainAPIView as APIView

from apps.accounts.permissions import IsMainAdmin

from .models import Contribution, Donation
from .serializers import CATEGORY_LABEL
from .verification import MAX_BATCH, TYPES, decide, queue_json, search_filter, type_filter
from .views import Page

ST = Contribution.Status


class AdminView(APIView):
    permission_classes = [IsMainAdmin]


class QueueView(AdminView):
    """GET admin/verification/?status=PENDING|VERIFIED|REJECTED&type=hours|donation|photo&q=&limit=&offset="""

    def get(self, request):
        status = request.query_params.get("status", ST.PENDING).upper()
        if status not in ST.values:
            return Response({"error": "status must be PENDING, VERIFIED or REJECTED."}, status=400)
        t = request.query_params.get("type", "")
        if t and t not in TYPES:
            return Response({"error": "type must be hours, donation or photo."}, status=400)
        # QR check-ins are verified on the spot, so they never show up as waiting
        qs = Contribution.objects.filter(status=status).select_related("member", "donation", "pledge_entry", "skill_offer")
        qs = search_filter(type_filter(qs, t), request.query_params.get("q"))
        qs = qs.order_by("created_at", "id") if status == ST.PENDING else qs.order_by("-verified_at", "-id")  # oldest waits first
        paginator = Page()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response([queue_json(c) for c in page])


class SummaryView(AdminView):
    """GET admin/verification/summary/: the number on the sidebar badge, and the split by type."""

    def get(self, request):
        pending = Contribution.objects.filter(status=ST.PENDING)
        out = {t: type_filter(pending, t).count() for t in TYPES}
        return Response({"pending": sum(out.values()), "byType": out})


class NoteIn(serializers.Serializer):
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class DecideView(AdminView):
    """POST admin/verification/<id>/approve/ or /reject/ (reject may carry {"note": "why"})."""

    approve = True

    def post(self, request, pk):
        s = NoteIn(data=request.data)
        s.is_valid(raise_exception=True)
        result = decide([pk], self.approve, request.user, s.validated_data["note"])
        if result["decided"]:
            return Response({"id": pk, "status": ST.VERIFIED if self.approve else ST.REJECTED})
        exists = Contribution.objects.filter(pk=pk).exists()
        return Response({"error": "Already decided." if exists else "Item not found."}, status=409 if exists else 404)


class BatchIn(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(min_value=1), min_length=1, max_length=MAX_BATCH)
    action = serializers.ChoiceField(choices=["approve", "reject"])
    note = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")


class BatchView(AdminView):
    """POST admin/verification/batch/ {"ids": [...], "action": "approve"}: at most 100 at a time."""

    def post(self, request):
        s = BatchIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        return Response(decide(d["ids"], d["action"] == "approve", request.user, d["note"]))


# ============================================================================ donations inventory

class DonationPage(LimitOffsetPagination):
    default_limit = 50
    max_limit = 200


STATUS_LABEL = {"PENDING": "Pending", "VERIFIED": "Verified", "REJECTED": "Rejected"}  # the admin table's words


class DonationsInventoryView(AdminView):
    """GET admin/donations/?status=pending|verified|rejected&category=books&q=name&limit=&offset=

    The Donations & Inventory tab: donor, item, quantity, drop-off point, date, status. To verify one, call the
    verification queue's approve with its `contributionId`. `totals` cover every donation, whatever page is shown."""

    def get(self, request):
        status = request.query_params.get("status", "").upper()
        category = request.query_params.get("category", "")
        if status and status not in Contribution.Status.values:
            return Response({"error": "status must be pending, verified or rejected."}, status=400)
        if category and category not in Donation.Category.values:
            return Response({"error": "Unknown category."}, status=400)
        base = Donation.objects.all()
        rows = base.select_related("contribution__member")
        if status:
            rows = rows.filter(contribution__status=status)
        if category:
            rows = rows.filter(category=category)
        q = (request.query_params.get("q") or "").strip()[:60]
        if q:
            rows = rows.filter(Q(contribution__member__name__icontains=q) | Q(contribution__member__jaago_id__iexact=q)
                               | Q(description__icontains=q))
        paginator = DonationPage()
        page = paginator.paginate_queryset(rows.order_by("-id"), request)
        data = paginator.get_paginated_response([{
            "id": d.id, "contributionId": d.contribution_id, "donor": d.contribution.member.name,
            "donorId": d.contribution.member.jaago_id, "category": d.category, "categoryLabel": CATEGORY_LABEL[d.category],
            "quantity": d.quantity, "description": d.description, "dropPoint": d.drop_point,
            "date": d.contribution.occurred_on.isoformat(), "status": STATUS_LABEL[d.contribution.status],
        } for d in page]).data
        t = base.aggregate(
            verified=Coalesce(Sum("quantity", filter=Q(contribution__status=ST.VERIFIED)), 0),
            pending=Coalesce(Sum("quantity", filter=Q(contribution__status=ST.PENDING)), 0),
            pending_count=Count("id", filter=Q(contribution__status=ST.PENDING)),
        )
        data["totals"] = {"itemsVerified": t["verified"], "itemsPending": t["pending"], "waiting": t["pending_count"]}
        return Response(data)
