"""Mounted at /api/v1/admin/ in config/urls.py. Every view is main-admin only."""
from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import admin_views as v
from . import extra_admin_views as x

app_name = "content_admin"

# SimpleRouter on purpose: DefaultRouter adds an API-root view with the project's default
# permissions, which would be an open door.
router = SimpleRouter()
router.register("events", v.EventViewSet, basename="event")
router.register("missions", v.MissionViewSet, basename="mission")
router.register("sos", v.SOSViewSet, basename="sos")
router.register("gallery", v.GalleryViewSet, basename="gallery")
router.register("legends", v.LegendViewSet, basename="legend")
router.register("videos", v.VideoViewSet, basename="video")
router.register("team", v.TeamMemberViewSet, basename="team")
router.register("pledges", v.PledgeViewSet, basename="pledge")
router.register("stats", v.SiteStatViewSet, basename="stat")
router.register("campaigns", v.CampaignViewSet, basename="campaign")
router.register("skill-requests", v.SkillRequestViewSet, basename="skill-request")
router.register("pillars", x.PillarDefViewSet, basename="pillar")
router.register("initiatives", x.InitiativeViewSet, basename="initiative")
router.register("map-markers", x.MapMarkerViewSet, basename="map-marker")
router.register("growth", x.GrowthPointViewSet, basename="growth")
router.register("mission-briefs", x.MissionBriefViewSet, basename="mission-brief")
router.register("event-dispatch", x.EventDispatchViewSet, basename="event-dispatch")
router.register("live-wire", x.WireItemViewSet, basename="live-wire")
router.register("teaching-sessions", x.TeachingSessionViewSet, basename="teaching-session")

urlpatterns = [
    path("settings/", v.PlatformSettingView.as_view(), name="settings"),
    path("site-content/", x.SiteContentListView.as_view(), name="site-content-list"),
    path("site-content/<slug:key>/", x.SiteContentDetailView.as_view(), name="site-content"),
    path("analytics/", x.AnalyticsView.as_view(), name="analytics"),
    path("activity/", x.ActivityFeedView.as_view(), name="activity"),
    path("", include(router.urls)),
]
