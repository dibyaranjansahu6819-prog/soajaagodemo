"""Root URL configuration. Everything lives under /api/v1/ (work plan §2).

Each app owner adds their own `apps/<app>/urls.py` and one line to API_V1 below. Only edit
your own app's line (team rule 3: own app only).

Order matters only where two apps could answer the same URL; none do. Person 2's content API uses its own prefixes
(public/, admin/, posters/, learning/), Person 1's uses auth/, member/, admin/local-admins, admin/members, admin/trust.
"""
from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path, re_path

from .views import HealthView, api_not_found
from apps.media_store import views as media_store_views

handler404 = "config.views.not_found"
handler500 = "config.views.server_error"

API_V1 = [
    path("files/public/<str:name>/", media_store_views.public_file, name="stored-public-file"),
    path("files/private/<str:token>/", media_store_views.private_file, name="stored-private-file"),
    path("health/", HealthView.as_view(), name="health"),
    path("", include("apps.accounts.urls")),  # Person 1 — Tasks 1.3 to 1.10
    path("", include("apps.notifications.urls")),  # Person 1 — Task 1.11
    # Person 2: landing content, posters, registrations, learning content, certificates
    path("public/", include("apps.content.urls")),
    path("admin/", include("apps.content.admin_urls")),
    path("", include("apps.content.member_urls")),
    path("posters/", include("apps.posters.urls")),
    path("", include("apps.registrations.urls")),
    path("learning/", include("apps.learning.urls")),
    path("admin/learning/", include("apps.learning.admin_urls")),
    path("", include("apps.learning.cert_urls")),
    # Person 3: member impact, attendance, Voices and the admin queues
    path("", include("apps.impact.urls")),
    path("", include("apps.attendance.urls")),
    path("", include("apps.community.urls")),
]

urlpatterns = [
    path("api/v1/", include(API_V1)),
    # Catch-all for unknown API URLs. With DEBUG=True Django bypasses `handler404` and shows its
    # HTML debug page for URLs that match nothing; a URL that matches THIS route is an ordinary
    # view response, so the API answers {"error": "Not found."} in every environment.
    re_path(r"^api/", api_not_found),
]

if settings.DEBUG:  # uploaded posters are served by Django in development only
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
