"""Tests for task 2.4 (poster submission)."""
import io
from unittest import mock

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.accounts.testing import client_for, make_role_user
from apps.audit.models import AuditLog
from apps.posters import views
from apps.posters.models import PosterRequest

# In-memory storage: nothing is written to disk, and it counts as "object storage".
MEMORY = {
    "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}


def image_file(fmt="JPEG", name="poster.jpg", size=(40, 30)):
    buf = io.BytesIO()
    Image.new("RGB", size, "red").save(buf, fmt)
    return SimpleUploadedFile(name, buf.getvalue())


def body(**overrides):
    data = dict(image=image_file(), headline="Mega Blood Camp", description="Give blood",
                date="2999-01-01", time="09:30", venue="SUM Hospital", contact="Asha · 99999",
                buttonLabel="Register")
    data.update(overrides)
    return data


@override_settings(STORAGES=MEMORY)
class PosterTests(TestCase):
    def setUp(self):
        cache.clear()
        for throttle in (views.PosterReadThrottle, views.PosterWriteThrottle, views.PosterDeniedThrottle):
            patcher = mock.patch.object(throttle, "rate", "100000/min")
            patcher.start()
            self.addCleanup(patcher.stop)
        self.users = {name: make_role_user(roles.EVENT_ADMIN if name == "event_admin_2" else name)
                      for name in (*roles.ALL_ROLES, "event_admin_2")}
        self.event = self.as_user(self.users[roles.EVENT_ADMIN])
        self.event2 = self.as_user(self.users["event_admin_2"])
        self.url = reverse("posters:create")
        self.mine = reverse("posters:mine")

    def as_user(self, user):
        return client_for(user)

    def post(self, client=None, **overrides):
        return (client or self.event).post(self.url, body(**overrides), format="multipart")

    # ------------------------------------------------------------ allowed
    def test_valid_jpg_and_png_create_pending_and_show_in_mine(self):
        jpg = self.post(image=image_file("JPEG", "a.jpg"))
        png = self.post(image=image_file("PNG", "b.png"))
        for r in (jpg, png):
            self.assertEqual(r.status_code, 201, r.content)
            self.assertEqual(r.json()["status"], "PENDING")
        data = jpg.json()
        self.assertEqual(data["headline"], "Mega Blood Camp")
        self.assertEqual(data["buttonLabel"], "Register")
        mine = self.event.get(self.mine).json()
        self.assertEqual(mine["count"], 2)
        self.assertEqual({p["id"] for p in mine["results"]}, {jpg.json()["id"], png.json()["id"]})
        self.assertEqual(self.event.get(reverse("posters:detail", args=[data["id"]])).status_code, 200)

    def test_only_headline_and_image_are_required(self):
        r = self.event.post(self.url, dict(image=image_file(), headline="Just a title"), format="multipart")
        self.assertEqual(r.status_code, 201, r.content)

    def test_text_is_sanitised(self):
        r = self.post(headline="<script>alert(1)</script>Camp")
        self.assertEqual(r.json()["headline"], "alert(1)Camp")

    # ------------------------------------------------------------ forbidden
    def test_other_roles_and_anonymous_are_refused(self):
        for role in (roles.ATTENDANCE_ADMIN, roles.MEMBER, roles.MAIN_ADMIN):
            client = self.as_user(self.users[role])
            self.assertEqual(self.post(client).status_code, 403, role)
            self.assertEqual(client.get(self.mine).status_code, 403, role)
        anon = APIClient()
        self.assertEqual(anon.post(self.url, body(), format="multipart").status_code, 401)
        self.assertEqual(anon.get(self.mine).status_code, 401)
        self.assertEqual(PosterRequest.objects.count(), 0)

    def test_other_admins_poster_is_404_and_not_listed(self):
        pid = self.post(self.event2).json()["id"]
        self.assertEqual(self.event.get(reverse("posters:detail", args=[pid])).status_code, 404)
        self.assertEqual(self.event.get(self.mine).json()["count"], 0)
        self.assertEqual(self.event2.get(reverse("posters:detail", args=[pid])).status_code, 200)

    def test_client_cannot_set_status_or_owner(self):
        r = self.post(status="APPROVED", created_by=self.users[roles.MEMBER].pk,
                      decidedAt="2030-01-01T00:00:00Z")
        self.assertEqual(r.status_code, 201)
        poster = PosterRequest.objects.get()
        self.assertEqual(poster.status, "PENDING")
        self.assertEqual(poster.created_by, self.users[roles.EVENT_ADMIN])
        self.assertIsNone(poster.decided_at)

    # ------------------------------------------------------------ bad uploads
    def assert_bad_image(self, upload):
        r = self.post(image=upload)
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("error", r.json())
        self.assertEqual(PosterRequest.objects.count(), 0)

    def test_txt_renamed_to_jpg_rejected(self):
        self.assert_bad_image(SimpleUploadedFile("evil.jpg", b"just some text, not an image"))

    def test_gif_rejected(self):
        self.assert_bad_image(image_file("GIF", "a.gif"))
        self.assert_bad_image(image_file("GIF", "a.jpg"))  # GIF renamed to .jpg

    def test_svg_rejected(self):
        svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        self.assert_bad_image(SimpleUploadedFile("a.svg", svg, content_type="image/svg+xml"))
        self.assert_bad_image(SimpleUploadedFile("a.png", svg, content_type="image/png"))

    def test_corrupt_image_rejected(self):
        good = image_file("PNG", "a.png").read()
        self.assert_bad_image(SimpleUploadedFile("a.png", good[: len(good) // 2]))

    def test_over_5mb_rejected(self):
        self.assert_bad_image(SimpleUploadedFile("big.jpg", b"\xff\xd8\xff" + b"0" * (5 * 1024 * 1024)))

    def test_decompression_bomb_rejected(self):
        with mock.patch("apps.posters.uploads.MAX_PIXELS", 100):
            self.assert_bad_image(image_file("PNG", "a.png", size=(50, 50)))

    def test_invalid_fields_rejected(self):
        for bad in (dict(headline=""), dict(headline="x" * 121), dict(description="x" * 161),
                    dict(date="2000-01-01"), dict(date="nope"), dict(time="25:99"),
                    dict(buttonLabel="Hack")):
            self.assertEqual(self.post(**bad).status_code, 400, bad)

    def test_stored_file_name_is_random(self):
        self.post(image=image_file("JPEG", "../../my secret name.jpg"))
        name = PosterRequest.objects.get().image.name
        self.assertRegex(name, r"^posters/[0-9a-f]{32}\.jpg$")

    # ------------------------------------------------------------ audit, list, storage
    def test_audit_row_written(self):
        pid = self.post().json()["id"]
        row = AuditLog.objects.get(action="poster.create")
        self.assertEqual(row.target, f"poster:{pid}")
        self.assertEqual(row.actor, self.users[roles.EVENT_ADMIN])

    def test_failed_create_writes_no_audit_row(self):
        self.post(headline="")
        self.assertFalse(AuditLog.objects.filter(action="poster.create").exists())

    def test_list_query_count_is_constant(self):
        for _ in range(3):
            self.post()
        with self.assertNumQueries(2):  # count, rows (no token lookup: the test signs in with force_authenticate)
            self.assertEqual(self.event.get(self.mine).status_code, 200)
        for _ in range(3):
            self.post()
        with self.assertNumQueries(2):
            self.event.get(self.mine)

    def test_page_size_capped_at_100(self):
        r = self.event.get(self.mine, {"pageSize": 100000})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(views.PosterPagination.max_page_size, 100)

    @override_settings(DEBUG=False, STORAGES={
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    })
    def test_local_disk_refused_in_production(self):
        with mock.patch.object(views, "default_storage", __import__("django.core.files.storage", fromlist=["x"]).FileSystemStorage()):
            r = self.post()
        self.assertEqual(r.status_code, 503)
        self.assertEqual(PosterRequest.objects.count(), 0)

    def test_throttle_limits_creates(self):
        with mock.patch.object(views.PosterWriteThrottle, "rate", "2/min"):
            codes = [self.post().status_code for _ in range(3)]
        self.assertEqual(codes, [201, 201, 429])
