"""Mounted once at /api/v1/ (see config/urls.py)."""
from django.urls import path, re_path

from . import cert_views as v

app_name = "certificates"

urlpatterns = [
    path("certificates/request/", v.RequestView.as_view(), name="request"),
    path("certificates/", v.CertificateList.as_view(), name="list"),
    path("certificates/<int:pk>/", v.CertificateDetail.as_view(), name="detail"),
    path("certificates/<int:pk>/download/", v.CertificateDownload.as_view(), name="download"),
    # Any text after verify/ (even empty, long or odd) reaches the same view and gets the same answer.
    path("public/certificates/verify/", v.VerifyView.as_view(), name="verify-empty"),
    re_path(r"^public/certificates/verify/(?P<code>.+)$", v.VerifyView.as_view(), name="verify"),
    path("admin/certificates/", v.AdminList.as_view(), name="admin-list"),
    path("admin/certificates/<int:pk>/revoke/", v.AdminRevoke.as_view(), name="admin-revoke"),
    path("admin/certificates/<int:pk>/reissue/", v.AdminReissue.as_view(), name="admin-reissue"),
]
