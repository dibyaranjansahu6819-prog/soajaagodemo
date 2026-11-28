"""Mounted at /api/v1/public/ in config/urls.py."""
from django.urls import path

from . import extra_views as x
from . import views

app_name = "content_public"

urlpatterns = [
    path("events/", views.PublicEventsView.as_view(), name="events"),
    path("missions/", views.PublicMissionsView.as_view(), name="missions"),
    path("sos/", views.PublicSOSView.as_view(), name="sos"),
    path("stats/", views.PublicStatsView.as_view(), name="stats"),
    path("gallery/", views.PublicGalleryView.as_view(), name="gallery"),
    path("videos/", views.PublicVideosView.as_view(), name="videos"),
    path("team/", views.PublicTeamView.as_view(), name="team"),
    path("legends/", views.PublicLegendsView.as_view(), name="legends"),
    path("pledges/", views.PublicPledgesView.as_view(), name="pledges"),
    path("pillars/", x.PublicPillarsView.as_view(), name="pillars"),
    path("initiatives/", x.PublicInitiativesView.as_view(), name="initiatives"),
    path("map-markers/", x.PublicMapMarkersView.as_view(), name="map-markers"),
    path("growth/", x.PublicGrowthView.as_view(), name="growth"),
    path("site-content/", x.PublicSiteContentView.as_view(), name="site-content"),
    path("teaching-log/", x.PublicTeachingLogView.as_view(), name="teaching-log"),
    path("track/", x.TrackView.as_view(), name="track"),
]
