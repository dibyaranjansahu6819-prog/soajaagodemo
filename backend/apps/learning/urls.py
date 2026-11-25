from django.urls import path

from . import views

app_name = "learning"

urlpatterns = [
    path("today/", views.TodayView.as_view(), name="today"),
    path("skill-bites/", views.SkillBiteList.as_view(), name="bites"),
    path("skill-bites/<int:pk>/", views.SkillBiteDetail.as_view(), name="bite"),
    path("manuals/", views.ManualList.as_view(), name="manuals"),
    path("manuals/<int:pk>/", views.ManualDetail.as_view(), name="manual"),
    path("paths/", views.PathList.as_view(), name="paths"),
    path("paths/<int:pk>/", views.PathDetail.as_view(), name="path"),
]
