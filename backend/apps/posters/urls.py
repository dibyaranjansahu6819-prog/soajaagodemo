from django.urls import path

from . import views

app_name = "posters"

urlpatterns = [
    path("", views.PosterCreateView.as_view(), name="create"),
    path("mine/", views.PosterMineView.as_view(), name="mine"),
    path("admin/", views.PosterAdminListView.as_view(), name="admin-list"),
    path("admin/<int:pk>/", views.PosterAdminDetailView.as_view(), name="admin-detail"),
    path("admin/<int:pk>/approve/", views.PosterApproveView.as_view(), name="admin-approve"),
    path("admin/<int:pk>/reject/", views.PosterRejectView.as_view(), name="admin-reject"),
    path("<int:pk>/", views.PosterDetailView.as_view(), name="detail"),
]
