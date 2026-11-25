"""Admin API for the content added for the newest frontend, mounted with the rest of /api/v1/admin/ (admin_urls.py).
Everything is main-admin only (AdminBase). Writes are audited and refresh the matching public cache (admin_views.py)."""
from django.db import transaction
from rest_framework import exceptions
from rest_framework.response import Response
from config.api.plain import PlainAPIView as APIView

from . import extra_admin_serializers as ser
from . import site_content
from apps.accounts.profiles import display_name

from .admin_deps import AuditLog
from .admin_views import AdminBase, AdminCRUDViewSet
from .extra_views import Conflict, route_totals
from .models import (
    EventDispatch, GrowthPoint, Initiative, MapMarker, MissionBrief, PillarDef, SiteContent, TeachingSession, WireItem,
)
from .tracking import TOP, WINDOW_DAYS


class PillarDefViewSet(AdminCRUDViewSet):
    queryset = PillarDef.objects.all()
    serializer_class = ser.PillarDefAdminSerializer
    audit_name = "pillar"
    public_endpoints = ("pillars",)

    def perform_destroy(self, instance):
        if Initiative.objects.filter(pillar=instance.slug).exists():
            raise Conflict("Initiatives still use this pillar. Move or delete them first.")
        super().perform_destroy(instance)


class InitiativeViewSet(AdminCRUDViewSet):
    queryset = Initiative.objects.all()
    serializer_class = ser.InitiativeAdminSerializer
    audit_name = "initiative"
    public_endpoints = ("initiatives",)


class MapMarkerViewSet(AdminCRUDViewSet):
    queryset = MapMarker.objects.all()
    serializer_class = ser.MapMarkerAdminSerializer
    audit_name = "map_marker"
    public_endpoints = ("map-markers",)


class GrowthPointViewSet(AdminCRUDViewSet):
    """One row per month. `manage.py snapshot_growth` writes the current month; an admin can correct or backfill."""
    queryset = GrowthPoint.objects.all()
    serializer_class = ser.GrowthPointAdminSerializer
    audit_name = "growth"
    public_endpoints = ("growth",)


class MissionBriefViewSet(AdminCRUDViewSet):
    """No public cache: briefs are for squad members only (extra_views.MissionBriefView)."""
    queryset = MissionBrief.objects.select_related("mission")
    serializer_class = ser.MissionBriefAdminSerializer
    audit_name = "mission_brief"


class EventDispatchViewSet(AdminCRUDViewSet):
    queryset = EventDispatch.objects.select_related("event")
    serializer_class = ser.EventDispatchAdminSerializer
    audit_name = "event_dispatch"


class WireItemViewSet(AdminCRUDViewSet):
    queryset = WireItem.objects.all()
    serializer_class = ser.WireItemAdminSerializer
    audit_name = "wire"


class TeachingSessionViewSet(AdminCRUDViewSet):
    """?event=<id> narrows the list to one event."""
    serializer_class = ser.TeachingSessionAdminSerializer
    audit_name = "teaching"
    public_endpoints = ("teaching-log",)

    def get_queryset(self):
        qs = TeachingSession.objects.select_related("event")
        event = self.request.query_params.get("event")
        if event is not None:
            if not (event.isascii() and event.isdigit() and len(event) <= 9):
                raise exceptions.ValidationError("event must be an event id.")
            qs = qs.filter(event_id=int(event))
        return qs


# ---------------------------------------------------------------- About / Why JAAGO copy


class SiteContentListView(AdminBase, APIView):
    """GET /admin/site-content/ : every section the pages have, saved or not yet."""

    def get(self, request):
        saved = {row.key: row for row in SiteContent.objects.all()}
        return Response([
            {"key": key, "saved": key in saved, "data": saved[key].data if key in saved else None,
             "placeholder": saved[key].placeholder if key in saved else True,
             "updatedAt": saved[key].updated_at if key in saved else None}
            for key in site_content.KEYS
        ])


class SiteContentDetailView(AdminBase, APIView):
    """GET or PUT /admin/site-content/<key>/ . PUT {"data": ..., "placeholder": false} replaces that section."""
    audit_name = "site_content"
    public_endpoints = ("site-content",)

    def get(self, request, key):
        if key not in site_content.KEYS:
            raise exceptions.NotFound("Unknown section.")
        row = SiteContent.objects.filter(key=key).first()
        return Response({"key": key, "saved": row is not None, "data": row.data if row else None,
                         "placeholder": row.placeholder if row else True})

    def put(self, request, key):
        if key not in site_content.KEYS:
            raise exceptions.NotFound("Unknown section.")
        body = ser.SiteContentBodySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = site_content.validate_document(key, body.validated_data["data"])
        with transaction.atomic():
            row, _ = SiteContent.objects.update_or_create(
                key=key, defaults={"data": data, "placeholder": body.validated_data["placeholder"]})
            self.audit("update", row)
            self.refresh_public()
        return Response({"key": key, "saved": True, "data": row.data, "placeholder": row.placeholder})


# ---------------------------------------------------------------- analytics and activity


class AnalyticsView(AdminBase, APIView):
    """GET /admin/analytics/ . Reads running counters only: PillarTotal (kept by the ledger) and RouteView (a handful of
    rows per day), so it never adds up members or the ledger."""

    def get(self, request):
        from apps.impact.models import Pillar, PillarTotal  # late import: impact depends on content
        totals = {t.pillar: t for t in PillarTotal.objects.all()}
        return Response({
            "pillarEngagement": [{"name": p, "value": totals[p].items if p in totals else 0} for p in Pillar.values],
            "pillarHours": [{"pillar": p, "hours": float(totals[p].hours) if p in totals else 0.0} for p in Pillar.values],
            "topRoutes": [{"name": name, "views": views} for name, views in route_totals(WINDOW_DAYS, TOP)],
            "windowDays": WINDOW_DAYS,
        })


class ActivityFeedView(AdminBase, APIView):
    """GET /admin/activity/ : the newest audit rows (at most 30), for the admin overview feed."""
    LIMIT = 30

    def get(self, request):
        rows = AuditLog.objects.select_related("actor", "actor__admin_profile").order_by("-created_at", "-id")[:self.LIMIT]
        return Response([
            {"id": r.pk, "actor": display_name(r.actor) or "System", "action": r.action,
             "kind": r.action.split(".", 1)[0], "target": r.target, "createdAt": r.created_at}
            for r in rows
        ])
