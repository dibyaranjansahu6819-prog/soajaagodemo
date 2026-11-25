"""CRUD tests for every admin endpoint group (task 2.3)."""
import io
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from django.test import override_settings
from PIL import Image

from apps.accounts.testing import clear_audit
from apps.accounts import roles
from apps.audit.models import AuditLog
from .base import GROUPS, AdminTestCase, admin_url, dump, public_url

OTHER_ROLES = (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER)


class AllowedTests(AdminTestCase):
    def test_main_admin_full_crud(self):
        for group, g in GROUPS.items():
            with self.subTest(group):
                made = self.create(group)
                pk = made["id"]
                detail = admin_url(g["basename"], "detail", pk=pk)
                self.assertEqual(self.client_main.get(detail).status_code, 200)
                listing = self.client_main.get(admin_url(g["basename"]))
                self.assertEqual(listing.status_code, 200)
                self.assertEqual(listing.json()["count"], 1)
                patched = self.client_main.patch(detail, g["update"], format="json")
                self.assertEqual(patched.status_code, 200, patched.content)
                for key, value in g["update"].items():
                    self.assertEqual(patched.json()[key], value)
                self.assertEqual(self.client_main.delete(detail).status_code, 204)
                self.assertEqual(self.client_main.get(detail).status_code, 404)

    def test_put_replaces_an_object(self):
        made = self.create("missions")
        body = {**GROUPS["missions"]["create"], "title": "Replaced"}
        r = self.client_main.put(admin_url("mission", "detail", pk=made["id"]), body, format="json")
        self.assertEqual((r.status_code, r.json()["title"]), (200, "Replaced"))

    def test_responses_use_camel_case_and_never_points_or_rank(self):
        keys = set(self.create("events"))
        self.assertTrue({"startTime", "endTime", "actionLabel", "actionRoute", "imageUrl",
                         "volunteersCurrent", "createdAt", "updatedAt"} <= keys)
        self.assertFalse([k for k in keys if "_" in k])
        legend = set(self.create("legends"))
        self.assertFalse(legend & {"score", "points", "rank", "podium", "reward"})

    def test_score_sent_by_the_frontend_is_ignored(self):
        made = self.create("missions", score=30)
        self.assertNotIn("score", made)

    def test_lists_are_paginated_and_capped_at_100(self):
        from ..models import Pledge
        import datetime as dt
        Pledge.objects.bulk_create(
            [Pledge(name=f"p{i}", pledge="x", date=dt.date(2026, 1, 1)) for i in range(105)]
        )
        url = admin_url("pledge")
        r = self.client_main.get(url).json()
        self.assertEqual((r["count"], len(r["results"])), (105, 20))
        self.assertEqual(len(self.client_main.get(url, {"pageSize": 1000}).json()["results"]), 100)

    def test_image_upload(self):
        buf = io.BytesIO()
        Image.new("RGB", (2, 2), "red").save(buf, "PNG")
        upload = SimpleUploadedFile("p.png", buf.getvalue(), content_type="image/png")
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            r = self.client_main.post(
                admin_url("gallery"),
                {"title": "Uploaded", "category": "Health", "image": upload}, format="multipart",
            )
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIn("/media/gallery/", r.json()["image"])

    def test_text_is_sanitised(self):
        r = self.create("events", title="<script>alert(1)</script>Hello <b>world</b>", venue="  Hall \x00 1 ")
        self.assertEqual((r["title"], r["venue"]), ("alert(1)Hello world", "Hall 1"))
        self.assertNotIn("<", dump(self.anon.get(public_url("events"))))

    def test_markup_only_text_is_rejected(self):
        r = self.client_main.post(admin_url("event"), {**GROUPS["events"]["create"], "title": "<b></b>"}, format="json")
        self.assertEqual(r.status_code, 400)


class ValidationTests(AdminTestCase):
    def bad(self, group, **overrides):
        r = self.client_main.post(admin_url(GROUPS[group]["basename"]),
                                  {**GROUPS[group]["create"], **overrides}, format="json")
        self.assertEqual(r.status_code, 400, (overrides, r.content))
        self.assertEqual(list(r.json()), ["error"])
        return r.json()["error"]

    def test_event_rules(self):
        self.bad("events", status="NOPE")
        self.bad("events", title="x" * 201)
        self.bad("events", title="")
        self.bad("events", date="not-a-date")
        self.bad("events", startTime="25:00")
        self.bad("events", endTime="08:00:00")  # before start
        self.bad("events", volunteersCurrent=11)  # above total
        self.bad("events", contact="call me <now>")
        self.bad("events", imageUrl="javascript:alert(1)")
        self.bad("events", imageUrl="//evil.example/x.png")
        self.bad("events", actionRoute="data:text/html,hi")
        self.assertIn("title", self.bad("events", title=None))

    def test_other_models(self):
        self.bad("missions", endDate="2026-01-01")  # before start
        self.bad("missions", status="Done")
        self.bad("gallery", imageUrl="")  # needs an image or url
        self.bad("gallery", year=1800)
        self.bad("stats", value=-1)
        self.bad("stats", key="has space")
        self.bad("campaigns", progress=101)
        self.bad("skill-requests", skill="Juggling")
        self.bad("skill-requests", mode="Mars")
        self.bad("pledges", pledge="x" * 1001)
        self.bad("sos", message="")
        self.bad("legends", hours=-5)

    def test_unique_stat_key(self):
        self.create("stats")
        self.bad("stats")

    def test_error_format(self):
        r = self.client_main.get(admin_url("event", "detail", pk=999999))
        self.assertEqual((r.status_code, list(r.json())), (404, ["error"]))
        r = self.client_main.post(admin_url("event"), {}, format="json")
        self.assertEqual(list(r.json()), ["error"])
        self.assertIn("required", r.json()["error"])


class ForbiddenTests(AdminTestCase):
    def requests_for(self, group):
        g = GROUPS[group]
        made = self.create(group)
        detail = admin_url(g["basename"], "detail", pk=made["id"])
        return [
            ("get", admin_url(g["basename"]), None), ("post", admin_url(g["basename"]), g["create"]),
            ("get", detail, None), ("patch", detail, g["update"]), ("put", detail, g["create"]),
            ("delete", detail, None),
        ]

    def test_other_roles_get_403_and_anonymous_gets_401(self):
        for group in GROUPS:
            calls = self.requests_for(group)
            for role in OTHER_ROLES:
                client = self.as_user(self.users[role])
                for method, url, body in calls:
                    with self.subTest(group=group, role=role, method=method):
                        r = getattr(client, method)(url, body, format="json")
                        self.assertEqual(r.status_code, 403, r.content)
                        self.assertEqual(r.json(), {"error": "You do not have permission to perform this action."})
            for method, url, body in calls:
                with self.subTest(group=group, role="anonymous", method=method):
                    r = getattr(self.anon, method)(url, body, format="json")
                    self.assertEqual(r.status_code, 401, r.content)
                    self.assertEqual(list(r.json()), ["error"])
            # nothing was changed by any refused call
            self.assertTrue(self.client_main.get(calls[2][1]).status_code == 200)

    def test_invalid_token_is_401(self):
        self.anon.credentials(HTTP_AUTHORIZATION="Token " + "0" * 40)
        self.assertEqual(self.anon.get(admin_url("event")).status_code, 401)

    def test_inactive_main_admin_is_refused(self):
        # a REAL access token: refusing a disabled account is the JWT check's job (force_authenticate would skip it)
        from apps.accounts.sessions import issue_tokens
        access, _refresh = issue_tokens(self.main)
        self.main.is_active = False
        self.main.save()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(client.get(admin_url("event")).status_code, 401)

    def test_a_member_account_with_no_profile_is_refused(self):
        from apps.accounts.models import Role
        from apps.accounts.testing import make_admin
        # there is no superuser flag any more: only the role counts
        self.assertEqual(self.as_user(make_admin(Role.MEMBER)).get(admin_url("event")).status_code, 403)


class AuditTests(AdminTestCase):
    def test_every_write_leaves_an_audit_row(self):
        for group, g in GROUPS.items():
            with self.subTest(group):
                clear_audit()
                made = self.create(group)
                detail = admin_url(g["basename"], "detail", pk=made["id"])
                target = f"{g['audit']}:{made['id']}"
                self.assertTrue(AuditLog.objects.filter(actor=self.main, action=f"{g['audit']}.create", target=target).exists())
                self.client_main.patch(detail, g["update"], format="json")
                self.assertTrue(AuditLog.objects.filter(actor=self.main, action=f"{g['audit']}.update", target=target).exists())
                self.client_main.delete(detail)
                self.assertTrue(AuditLog.objects.filter(actor=self.main, action=f"{g['audit']}.delete", target=target).exists())

    def test_reads_and_refused_or_invalid_writes_leave_no_audit_row(self):
        self.create("events")
        clear_audit()
        self.client_main.get(admin_url("event"))
        self.client_main.post(admin_url("event"), {}, format="json")  # invalid
        self.as_user(self.users[roles.MEMBER]).post(admin_url("event"), GROUPS["events"]["create"], format="json")
        self.anon.post(admin_url("event"), GROUPS["events"]["create"], format="json")
        self.assertEqual(AuditLog.objects.count(), 0)


class PublicCacheTests(AdminTestCase):
    def test_public_endpoint_shows_each_write_at_once(self):
        for group, g in GROUPS.items():
            if g["public"] is None:
                continue
            with self.subTest(group):
                public = public_url(g["public"])
                before = dump(self.anon.get(public))  # primes the cache
                self.assertNotIn(g["marker"], before)
                made = self.create(group)
                self.assertIn(g["marker"], dump(self.anon.get(public)))
                detail = admin_url(g["basename"], "detail", pk=made["id"])
                self.client_main.patch(detail, g["update"], format="json")
                self.assertIn(g["marker2"], dump(self.anon.get(public)))
                self.client_main.delete(detail)
                self.assertNotIn(g["marker2"], dump(self.anon.get(public)))

    def test_groups_without_a_public_endpoint(self):
        self.assertEqual([k for k, g in GROUPS.items() if g["public"] is None], ["campaigns", "skill-requests"])

    def test_a_write_only_refreshes_its_own_endpoint(self):
        events_url = public_url("events")
        self.anon.get(events_url)
        self.create("missions")
        from ..cache_utils import public_version
        self.assertEqual(public_version("events"), 0)
        self.assertGreater(public_version("missions"), 0)

    def test_failed_write_does_not_refresh(self):
        from ..cache_utils import public_version
        self.client_main.post(admin_url("event"), {}, format="json")
        self.assertEqual(public_version("events"), 0)


class QueryCountTests(AdminTestCase):
    # COUNT (1) + SELECT (1); the role is a column on the user, and no token lookup: the test signs in with force_authenticate
    LIST_QUERIES = 2

    def test_list_endpoints_use_a_fixed_number_of_queries(self):
        for group, g in GROUPS.items():
            with self.subTest(group):
                self.create(group)
                url = admin_url(g["basename"])
                with self.assertNumQueries(self.LIST_QUERIES):
                    self.assertEqual(self.client_main.get(url).status_code, 200)
                # more rows, same number of queries
                if group == "stats":
                    for i in range(4):
                        self.create(group, key=f"zz-stat-{i}")
                elif group == "videos":
                    for i in range(4):
                        self.create(group, youtubeUrl=f"https://youtu.be/dQw4w9WgXc{i}")
                else:
                    for _ in range(4):
                        self.create(group)
                with self.assertNumQueries(self.LIST_QUERIES):
                    self.client_main.get(url)
