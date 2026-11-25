"""Notification URLs, mounted under /api/v1/ by config/urls.py."""
from django.urls import path

from . import views

urlpatterns = [
    path("member/notifications/", views.NotificationListView.as_view(), name="member-notifications"),
    path("member/notifications/read-all/", views.NotificationReadAllView.as_view(), name="member-notifications-read-all"),
    path("member/notifications/<int:pk>/read/", views.NotificationReadView.as_view(), name="member-notification-read"),
]
