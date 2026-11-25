from django.urls import path

from . import views

app_name = "registrations"

urlpatterns = [
    path("events/<int:pk>/register/", views.EventRegisterView.as_view(), name="event-register"),
    path("events/<int:pk>/cancel/", views.EventCancelView.as_view(), name="event-cancel"),
    path("missions/<int:pk>/claim/", views.MissionClaimView.as_view(), name="mission-claim"),
    path("missions/<int:pk>/leave/", views.MissionLeaveView.as_view(), name="mission-leave"),
    path("campaigns/<int:pk>/join/", views.CampaignJoinView.as_view(), name="campaign-join"),
    path("me/commitments/", views.CommitmentsView.as_view(), name="commitments"),
]
