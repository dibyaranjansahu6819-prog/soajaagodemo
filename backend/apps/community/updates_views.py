"""Official Updates (the notices box on Voices). Public to read; the main admin writes them."""
from django.db import transaction
from django.utils import timezone
from django.utils.cache import patch_cache_control
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.permissions import IsMainAdmin
from apps.impact.hooks import audit

from .models import OfficialUpdate
from .voices import VoicesError, plain_text

PUBLIC_LIMIT = 20  # the box shows the newest 20


def update_json(u, now=None) -> dict:
    now = now or timezone.now()
    return {"id": u.id, "title": u.title, "body": u.body, "date": u.created_at.date().isoformat(), "createdAt": u.created_at.isoformat(),
            "hoursAgo": round(max(0.0, (now - u.created_at).total_seconds() / 3600), 1)}


class PublicUpdatesView(APIView):
    """GET community/updates/ : the newest notices. The same for everybody, so it can be cached."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle]

    def get(self, request):
        now = timezone.now()
        rows = OfficialUpdate.objects.filter(is_active=True)[:PUBLIC_LIMIT]
        response = Response({"updates": [update_json(u, now) for u in rows]})
        patch_cache_control(response, public=True, max_age=60)
        return response


def _text(value):
    try:
        return plain_text(value.strip())
    except VoicesError as e:
        raise serializers.ValidationError(e.message)


class UpdateIn(serializers.Serializer):
    title = serializers.CharField(min_length=3, max_length=120)
    body = serializers.CharField(min_length=3, max_length=400)
    isActive = serializers.BooleanField(required=False, default=True)

    def validate_title(self, v):
        return _text(v)

    def validate_body(self, v):
        return _text(v)


class AdminPage(LimitOffsetPagination):
    default_limit = 50
    max_limit = 200


class AdminUpdatesView(APIView):
    """GET admin/updates/ : every notice, including unpublished ones.  POST admin/updates/ {"title", "body"} : publish one."""

    permission_classes = [IsMainAdmin]
    throttle_classes = [UserRateThrottle]

    def get(self, request):
        paginator = AdminPage()
        page = paginator.paginate_queryset(OfficialUpdate.objects.all(), request)
        return paginator.get_paginated_response([{**update_json(u), "isActive": u.is_active} for u in page])

    def post(self, request):
        s = UpdateIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        with transaction.atomic():
            u = OfficialUpdate.objects.create(title=d["title"], body=d["body"], is_active=d["isActive"], created_by=request.user)
            audit(request.user, "update.create", f"update={u.pk}")
        return Response({**update_json(u), "isActive": u.is_active}, status=201)


class AdminUpdateView(APIView):
    """PATCH admin/updates/<id>/ {"title"?, "body"?, "isActive"?}  and  DELETE admin/updates/<id>/"""

    permission_classes = [IsMainAdmin]
    throttle_classes = [UserRateThrottle]

    def patch(self, request, pk):
        u = OfficialUpdate.objects.filter(pk=pk).first()
        if u is None:
            return Response({"error": "Update not found."}, status=404)
        s = UpdateIn(data=request.data, partial=True)  # every field optional when editing
        s.is_valid(raise_exception=True)
        d = s.validated_data
        for field, attr in (("title", "title"), ("body", "body"), ("isActive", "is_active")):
            if field in d:
                setattr(u, attr, d[field])
        with transaction.atomic():
            u.save()
            audit(request.user, "update.edit", f"update={u.pk}")
        return Response({**update_json(u), "isActive": u.is_active})

    def delete(self, request, pk):
        with transaction.atomic():
            deleted, _ = OfficialUpdate.objects.filter(pk=pk).delete()
            if not deleted:
                return Response({"error": "Update not found."}, status=404)
            audit(request.user, "update.delete", f"update={pk}")
        return Response(status=204)
