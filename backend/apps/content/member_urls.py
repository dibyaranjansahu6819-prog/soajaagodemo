"""Mounted at /api/v1/ in config/urls.py. Every view is for signed-in members (IsMember)."""
from django.urls import path

from . import extra_views as x

app_name = "content_member"

urlpatterns = [
    path("sos/<int:pk>/respond/", x.SOSRespondView.as_view(), name="sos-respond"),
    path("pledges/<int:pk>/like/", x.PledgeLikeView.as_view(), name="pledge-like"),
    path("me/pledge-likes/", x.MyPledgeLikesView.as_view(), name="my-pledge-likes"),
    path("member/mission-briefs/<int:pk>/", x.MissionBriefView.as_view(), name="mission-brief"),
    path("member/event-dispatch/", x.EventDispatchView.as_view(), name="event-dispatch"),
    path("member/live-wire/", x.LiveWireView.as_view(), name="live-wire"),
]
