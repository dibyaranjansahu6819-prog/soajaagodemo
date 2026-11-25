from datetime import timedelta
from unittest import mock

from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member

from .models import OfficialUpdate

PUBLIC, ADMIN = "/api/v1/community/updates/", "/api/v1/admin/updates/"


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.admin_user = make_admin()
        self.admin = client_for(self.admin_user)

    def make(self, title="A notice", body="Some words for everyone.", hours_ago=0, **kw):
        u = OfficialUpdate.objects.create(title=title, body=body, **kw)
        if hours_ago:
            OfficialUpdate.objects.filter(pk=u.pk).update(created_at=timezone.now() - timedelta(hours=hours_ago))
        return u

    def titles(self):
        return [u["title"] for u in APIClient().get(PUBLIC).json()["updates"]]


class PublicTests(Base):
    def test_anyone_reads_the_newest_first(self):
        self.make("Old one", hours_ago=120)
        self.make("Newest", hours_ago=1)
        self.make("Middle", hours_ago=48)
        self.assertEqual(self.titles(), ["Newest", "Middle", "Old one"])

    def test_shape(self):
        u = self.make("Community Guidelines updated", "3 distinct reports now auto-hide a post for review.", hours_ago=170)
        row = APIClient().get(PUBLIC).json()["updates"][0]
        self.assertEqual((row["id"], row["title"], row["body"], row["date"]), (u.pk, "Community Guidelines updated",
                                                                              "3 distinct reports now auto-hide a post for review.",
                                                                              (timezone.now() - timedelta(hours=170)).date().isoformat()))
        self.assertAlmostEqual(row["hoursAgo"], 170.0, delta=0.2)
        self.assertEqual(set(row), {"id", "title", "body", "date", "createdAt", "hoursAgo"})

    def test_unpublished_notices_are_not_shown(self):
        self.make("Hidden", is_active=False)
        self.make("Shown")
        self.assertEqual(self.titles(), ["Shown"])

    def test_only_the_newest_twenty(self):
        for i in range(25):
            self.make(f"Notice {i:02d}", hours_ago=i)
        self.assertEqual(len(self.titles()), 20)
        self.assertEqual(self.titles()[0], "Notice 00")

    def test_it_is_public_and_can_be_cached_and_cheap(self):
        self.make()
        r = APIClient().get(PUBLIC)
        self.assertEqual(r.status_code, 200)
        self.assertIn("max-age=60", r["Cache-Control"])
        with self.assertNumQueries(1):  # no session lookup for a visitor
            APIClient().get(PUBLIC)

    def test_an_empty_box(self):
        self.assertEqual(APIClient().get(PUBLIC).json(), {"updates": []})


class AdminTests(Base):
    def post(self, client=None, **over):
        return (client or self.admin).post(ADMIN, {"title": "Hall of Fame is now an honour wall", "body": "No scores, only verified hours.", **over}, format="json")

    def test_the_main_admin_publishes(self):
        with mock.patch("apps.community.updates_views.audit") as audit:
            r = self.post()
        self.assertEqual(r.status_code, 201)
        self.assertEqual((r.json()["title"], r.json()["isActive"]), ("Hall of Fame is now an honour wall", True))
        u = OfficialUpdate.objects.get()
        self.assertEqual(u.created_by, self.admin_user)
        audit.assert_called_once_with(self.admin_user, "update.create", f"update={u.pk}")
        self.assertEqual(self.titles(), ["Hall of Fame is now an honour wall"])

    def test_it_can_be_saved_unpublished(self):
        self.assertEqual(self.post(isActive=False).json()["isActive"], False)
        self.assertEqual(self.titles(), [])

    def test_validation(self):
        for over in (dict(title=""), dict(title="Hi"), dict(title="x" * 121), dict(body=""), dict(body="ok"), dict(body="x" * 401),
                     dict(title="<b>Bold</b> title"), dict(body="<script>alert(1)</script> and more"), dict(title="Line\nbreak"), dict(title=None)):
            self.assertEqual(self.post(**over).status_code, 400, over)
        self.assertEqual(self.post(title="x" * 120, body="y" * 400).status_code, 201)
        self.assertEqual(OfficialUpdate.objects.count(), 1)

    def test_the_admin_sees_unpublished_ones_too(self):
        self.make("Live")
        self.make("Draft", is_active=False)
        rows = self.admin.get(ADMIN).json()["results"]
        self.assertEqual({(r["title"], r["isActive"]) for r in rows}, {("Live", True), ("Draft", False)})

    def test_edit_one_field_at_a_time(self):
        u = self.make("Old title", "Old body text.")
        r = self.admin.patch(f"{ADMIN}{u.pk}/", {"title": "New title"}, format="json")
        self.assertEqual((r.status_code, r.json()["title"], r.json()["body"]), (200, "New title", "Old body text."))
        self.admin.patch(f"{ADMIN}{u.pk}/", {"isActive": False}, format="json")
        self.assertEqual(self.titles(), [])
        self.admin.patch(f"{ADMIN}{u.pk}/", {"isActive": True, "body": "Fresh body text."}, format="json")
        self.assertEqual(self.titles(), ["New title"])
        self.assertEqual(self.admin.patch(f"{ADMIN}{u.pk}/", {"title": "<i>x</i> bad"}, format="json").status_code, 400)
        self.assertEqual(self.admin.patch(f"{ADMIN}99999/", {"title": "Nope nope"}, format="json").status_code, 404)

    def test_delete(self):
        u = self.make()
        with mock.patch("apps.community.updates_views.audit") as audit:
            self.assertEqual(self.admin.delete(f"{ADMIN}{u.pk}/").status_code, 204)
        audit.assert_called_once_with(self.admin_user, "update.delete", f"update={u.pk}")
        self.assertEqual(self.admin.delete(f"{ADMIN}{u.pk}/").status_code, 404)
        self.assertEqual(self.titles(), [])

    def test_only_the_main_admin_may_write_or_see_the_unpublished(self):
        u = self.make("Original", is_active=False)
        outsiders = (client_for(make_member("M").user), client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)),
                     client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)), APIClient())
        for c in outsiders:
            self.assertIn(self.post(c).status_code, (401, 403))
            self.assertIn(c.get(ADMIN).status_code, (401, 403))
            self.assertIn(c.patch(f"{ADMIN}{u.pk}/", {"title": "Hijacked title"}, format="json").status_code, (401, 403))
            self.assertIn(c.delete(f"{ADMIN}{u.pk}/").status_code, (401, 403))
        u.refresh_from_db()
        self.assertEqual((u.title, OfficialUpdate.objects.count()), ("Original", 1))
