"""Task 1.11 — notification endpoints.

    python manage.py test apps.notifications.tests.test_api
"""
from unittest import mock

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from apps.accounts.models import Role, Team
from apps.accounts.tests.helpers import FAST_HASHER, client_for, make_admin, make_member
from apps.audit.models import AuditLog
from apps.notifications.models import Notification
from apps.notifications.services import notify
from apps.notifications.throttles import NotificationReadThrottle, NotificationWriteThrottle

LIST = "/api/v1/member/notifications/"
READ_ALL = "/api/v1/member/notifications/read-all/"


def read_url(pk):
    return f"/api/v1/member/notifications/{pk}/read/"


def another_member(email="b@example.com"):
    return make_member(email, reg_no="2301010043", mobile="9876543211", name="Bela Das")


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class NotificationBase(TestCase):
    def setUp(self):
        cache.clear()
        for throttle, scope in ((NotificationReadThrottle, "notifications_read"), (NotificationWriteThrottle, "notifications_write")):
            patcher = mock.patch.object(throttle, "THROTTLE_RATES", {scope: "10000/min"})  # real limits: ThrottleTests only
            patcher.start()
            self.addCleanup(patcher.stop)
        self.member = make_member("asha@example.com")
        self.profile = self.member.member_profile
        self.client = client_for(self.member)
        self.other = another_member()
        self.other_client = client_for(self.other)

    def add(self, n, member=None):
        return [notify(member or self.member, f"Title {i}", f"Body {i}") for i in range(n)]


# ===================================================================== listing
class ListTests(NotificationBase):
    def test_the_list_returns_only_my_notifications_newest_first(self):
        mine = self.add(3)
        theirs = notify(self.other, "Secret for Bela", "not for Asha")
        response = self.client.get(LIST)
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual([r["id"] for r in body["results"]], [n.pk for n in reversed(mine)])
        self.assertEqual([r["title"] for r in body["results"]], ["Title 2", "Title 1", "Title 0"])
        self.assertNotIn(theirs.pk, [r["id"] for r in body["results"]])
        self.assertNotIn(b"Secret for Bela", response.content)

    def test_each_item_has_exactly_the_agreed_fields(self):
        row = self.add(1)[0]
        item = self.client.get(LIST).json()["results"][0]
        self.assertEqual(set(item), {"id", "title", "body", "read", "createdAt"})
        self.assertEqual((item["id"], item["title"], item["body"], item["read"]), (row.pk, "Title 0", "Body 0", False))
        self.assertTrue(item["createdAt"])

    def test_the_response_shape_is_count_free_with_an_unread_count(self):
        self.add(2)
        body = self.client.get(LIST).json()
        self.assertEqual(set(body), {"results", "page", "pageSize", "hasNext", "unreadCount"})
        self.assertNotIn("count", body)
        self.assertEqual((body["page"], body["pageSize"], body["hasNext"], body["unreadCount"]), (1, 25, False, 2))

    def test_an_empty_list(self):
        self.assertEqual(self.client.get(LIST).json(), {"results": [], "page": 1, "pageSize": 25, "hasNext": False, "unreadCount": 0})

    def test_unread_filter_and_unread_count(self):
        a, b, c = self.add(3)
        self.client.post(read_url(b.pk))
        everything = self.client.get(LIST).json()
        unread = self.client.get(LIST, {"unread": "true"}).json()
        self.assertEqual([r["id"] for r in unread["results"]], [c.pk, a.pk])
        self.assertTrue(all(r["read"] is False for r in unread["results"]))
        self.assertEqual([r["read"] for r in everything["results"]], [False, True, False])
        self.assertEqual((everything["unreadCount"], unread["unreadCount"]), (2, 2))  # the member's total, whatever the page

    def test_unread_count_is_this_members_only(self):
        self.add(2)
        self.add(5, self.other)
        self.assertEqual(self.client.get(LIST).json()["unreadCount"], 2)
        self.assertEqual(self.other_client.get(LIST).json()["unreadCount"], 5)

    def test_unread_filter_accepts_only_true(self):
        for value in ("false", "1", "yes", "TRUE", "maybe"):
            with self.subTest(value=value):
                self.assertEqual(self.client.get(LIST, {"unread": value}).status_code, 400)

    def test_an_empty_unread_parameter_means_no_filter(self):
        a, b = self.add(2)
        self.client.post(read_url(a.pk))
        self.assertEqual(len(self.client.get(LIST, {"unread": ""}).json()["results"]), 2)

    def test_pagination(self):
        self.add(30)
        first = self.client.get(LIST).json()
        self.assertEqual((len(first["results"]), first["hasNext"]), (25, True))
        second = self.client.get(LIST, {"page": 2}).json()
        self.assertEqual((len(second["results"]), second["hasNext"], second["page"]), (5, False, 2))
        ids = [r["id"] for r in first["results"] + second["results"]]
        self.assertEqual(ids, sorted(ids, reverse=True))
        self.assertEqual(len(set(ids)), 30)
        small = self.client.get(LIST, {"pageSize": 10}).json()
        self.assertEqual((len(small["results"]), small["pageSize"], small["hasNext"]), (10, 10, True))

    def test_page_size_is_capped_at_100(self):
        self.add(105)
        self.assertEqual(len(self.client.get(LIST, {"pageSize": 100}).json()["results"]), 100)
        self.assertEqual(self.client.get(LIST, {"pageSize": 101}).status_code, 400)
        self.assertEqual(self.client.get(LIST, {"pageSize": 0}).status_code, 400)
        self.assertEqual(self.client.get(LIST, {"pageSize": "x"}).status_code, 400)
        self.assertEqual(self.client.get(LIST, {"page": 0}).status_code, 400)

    def test_query_count_does_not_grow_with_the_number_of_notifications(self):
        def queries():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.client.get(LIST, {"pageSize": 100}).status_code, 200)
            return len(ctx)

        self.add(3)
        small = queries()
        self.add(90)
        self.add(40, self.other)
        self.assertEqual(queries(), small)

    def test_the_list_never_runs_a_table_wide_count(self):
        self.add(3)
        self.add(3, self.other)
        with CaptureQueriesContext(connection) as ctx:
            self.client.get(LIST)
        for query in ctx.captured_queries:
            if "notifications_notification" in query["sql"]:
                self.assertIn("member_id", query["sql"].lower().replace('"', "").replace("`", ""))  # always scoped to one member
        import re
        counts = [q for q in ctx.captured_queries if re.search(r"COUNT\(", q["sql"].upper())]
        self.assertEqual(len(counts), 1)  # only the member's own unread count
        self.assertIn("read_at", counts[0]["sql"])

    def test_responses_are_not_cached(self):
        self.assertEqual(self.client.get(LIST)["Cache-Control"], "no-store")


# ===================================================================== permissions
class PermissionTests(NotificationBase):
    def endpoints(self, pk=1):
        return [("get", LIST), ("post", read_url(pk)), ("post", READ_ALL)]

    def test_anonymous_gets_401_everywhere(self):
        row = self.add(1)[0]
        for method, url in self.endpoints(row.pk):
            with self.subTest(url=url):
                self.assertEqual(getattr(client_for(), method)(url).status_code, 401)
        self.assertEqual(Notification.objects.get().read_at, None)

    def test_admins_and_local_admins_get_403_everywhere(self):
        row = self.add(1)[0]
        for role, team in ((Role.MAIN_ADMIN, None), (Role.LOCAL_ADMIN, Team.ATTENDANCE), (Role.LOCAL_ADMIN, Team.EVENTS)):
            admin = client_for(make_admin(f"{role}{team}@example.com", role, team))
            for method, url in self.endpoints(row.pk):
                with self.subTest(role=role, team=team, url=url):
                    self.assertEqual(getattr(admin, method)(url).status_code, 403)
        self.assertEqual(Notification.objects.get().read_at, None)

    def test_a_member_who_has_not_onboarded_gets_403(self):
        newcomer = client_for(make_member("new@example.com", profile=False))
        for method, url in self.endpoints():
            with self.subTest(url=url):
                response = getattr(newcomer, method)(url)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json(), {"error": "Complete onboarding first."})

    def test_a_disabled_member_is_refused(self):
        self.add(1)
        self.member.is_active = False
        self.member.save()
        for method, url in self.endpoints():
            with self.subTest(url=url):
                self.assertIn(getattr(self.client, method)(url).status_code, (401, 403))

    def test_other_methods_are_not_allowed(self):
        row = self.add(1)[0]
        for method in ("post", "put", "patch", "delete"):
            self.assertEqual(getattr(self.client, method)(LIST, {}, format="json").status_code, 405)
        for method in ("get", "put", "patch", "delete"):
            self.assertEqual(getattr(self.client, method)(read_url(row.pk), {}, format="json").status_code, 405)
            self.assertEqual(getattr(self.client, method)(READ_ALL, {}, format="json").status_code, 405)
        self.assertEqual(Notification.objects.count(), 1)


# ===================================================================== marking as read
class MarkReadTests(NotificationBase):
    def test_mark_one_as_read(self):
        a, b = self.add(2)
        response = self.client.post(read_url(a.pk))
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(set(body), {"id", "read", "readAt"})
        self.assertEqual((body["id"], body["read"]), (a.pk, True))
        a.refresh_from_db(), b.refresh_from_db()
        self.assertIsNotNone(a.read_at)
        self.assertIsNone(b.read_at)  # only that one
        self.assertEqual(self.client.get(LIST).json()["unreadCount"], 1)

    def test_it_is_idempotent_and_keeps_the_original_read_time(self):
        row = self.add(1)[0]
        first = self.client.post(read_url(row.pk)).json()
        row.refresh_from_db()
        original = row.read_at
        second = self.client.post(read_url(row.pk))
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.json(), first)
        row.refresh_from_db()
        self.assertEqual(row.read_at, original)

    def test_a_second_simultaneous_read_cannot_overwrite_the_first_time(self):
        row = self.add(1)[0]
        self.client.post(read_url(row.pk))
        row.refresh_from_db()
        original = row.read_at
        # A request that loaded the row while it was still unread and then updates: the update is conditional.
        stale = Notification.objects.get(pk=row.pk)
        stale.read_at = None
        with mock.patch("apps.notifications.views._own") as own:
            own.return_value.filter.return_value.first.return_value = stale
            self.client.post(read_url(row.pk))
        row.refresh_from_db()
        self.assertEqual(row.read_at, original)

    def test_another_members_notification_is_404_and_untouched(self):
        theirs = notify(self.other, "Private", "Not yours")
        response = self.client.post(read_url(theirs.pk))
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json(), {"error": "Notification not found."})
        theirs.refresh_from_db()
        self.assertIsNone(theirs.read_at)

    def test_an_unknown_id_looks_the_same_as_someone_elses(self):
        theirs = notify(self.other, "Private", "Not yours")
        unknown = self.client.post(read_url(999999))
        someone_elses = self.client.post(read_url(theirs.pk))
        self.assertEqual((unknown.status_code, someone_elses.status_code), (404, 404))
        self.assertEqual(unknown.content, someone_elses.content)

    def test_a_non_numeric_id_is_404(self):
        self.assertEqual(self.client.post("/api/v1/member/notifications/abc/read/").status_code, 404)

    def test_the_request_body_is_ignored(self):
        row = self.add(1)[0]
        self.client.post(read_url(row.pk), {"title": "hacked", "body": "hacked", "member": self.other.member_profile.pk,
                                            "read": False, "readAt": None, "createdAt": "2001-01-01T00:00:00Z"}, format="json")
        row.refresh_from_db()
        self.assertEqual((row.title, row.body, row.member), ("Title 0", "Body 0", self.profile))
        self.assertIsNotNone(row.read_at)
        self.assertGreater(row.created_at.year, 2020)

    def test_mark_all_marks_only_the_callers_unread_notifications(self):
        mine = self.add(3)
        theirs = self.add(2, self.other)
        self.client.post(read_url(mine[0].pk))
        for row in mine:
            row.refresh_from_db()
        already = mine[0].read_at
        response = self.client.post(READ_ALL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"updated": 2})
        for row in mine:
            row.refresh_from_db()
            self.assertIsNotNone(row.read_at)
        self.assertEqual(mine[0].read_at, already)  # an earlier read time is not overwritten
        for row in theirs:
            row.refresh_from_db()
            self.assertIsNone(row.read_at)  # nothing of Bela's changed
        self.assertEqual(self.other_client.get(LIST).json()["unreadCount"], 2)
        self.assertEqual(self.client.get(LIST).json()["unreadCount"], 0)

    def test_mark_all_is_idempotent(self):
        self.add(2)
        self.client.post(READ_ALL)
        self.assertEqual(self.client.post(READ_ALL).json(), {"updated": 0})
        self.assertEqual(self.client_with_none_unread(), 0)

    def client_with_none_unread(self):
        return self.client.get(LIST, {"unread": "true"}).json()["unreadCount"]

    def test_mark_all_with_no_notifications(self):
        self.assertEqual(self.client.post(READ_ALL).json(), {"updated": 0})

    def test_read_state_changes_are_not_audited(self):
        row = self.add(2)[0]
        self.client.post(read_url(row.pk))
        self.client.post(READ_ALL)
        self.assertFalse(AuditLog.objects.exists())


# ===================================================================== clients cannot write content
class NoClientWritesTests(NotificationBase):
    def test_a_client_cannot_create_a_notification(self):
        body = {"title": "Fake", "body": "Fake", "member": self.profile.pk, "memberId": self.profile.pk, "read": False}
        for url in (LIST, READ_ALL, "/api/v1/member/notifications/new/", "/api/v1/notifications/"):
            for method in ("post", "put"):
                response = getattr(self.client, method)(url, body, format="json")
                self.assertIn(response.status_code, (404, 405, 200), url)  # read-all is a no-op without notifications
        self.assertFalse(Notification.objects.exists())

    def test_a_client_cannot_edit_or_delete_notification_content(self):
        row = self.add(1)[0]
        for method in ("put", "patch", "delete"):
            for url in (read_url(row.pk), f"/api/v1/member/notifications/{row.pk}/"):
                self.assertIn(getattr(self.client, method)(url, {"title": "hacked", "body": "hacked"}, format="json").status_code, (404, 405))
        row.refresh_from_db()
        self.assertEqual((row.title, row.body), ("Title 0", "Body 0"))

    def test_the_serializer_exposes_no_member_or_read_timestamp_in_the_list(self):
        self.add(1)
        item = self.client.get(LIST).json()["results"][0]
        for hidden in ("member", "memberId", "readAt", "read_at", "userId"):
            self.assertNotIn(hidden, item)


# ===================================================================== throttling
class ThrottleTests(NotificationBase):
    def test_write_endpoints_are_throttled_per_member(self):
        row = self.add(1)[0]
        with mock.patch.object(NotificationWriteThrottle, "THROTTLE_RATES", {"notifications_write": "3/min"}):
            codes = [self.client.post(read_url(row.pk)).status_code for _ in range(3)] + [self.client.post(READ_ALL).status_code]
            others = self.other_client.post(READ_ALL).status_code
            reading = self.client.get(LIST).status_code
        self.assertEqual(codes, [200, 200, 200, 429])  # one shared budget for mark-one and mark-all
        self.assertEqual(others, 200)  # another member is unaffected
        self.assertEqual(reading, 200)  # reading has its own budget

    def test_the_429_uses_the_error_convention(self):
        with mock.patch.object(NotificationWriteThrottle, "THROTTLE_RATES", {"notifications_write": "1/min"}):
            self.client.post(READ_ALL)
            response = self.client.post(READ_ALL)
        self.assertEqual(response.status_code, 429)
        self.assertIn("error", response.json())

    def test_polling_is_generous_and_still_bounded(self):
        with mock.patch.object(NotificationReadThrottle, "THROTTLE_RATES", {"notifications_read": "5/min"}):
            codes = [self.client.get(LIST).status_code for _ in range(6)]
            other = self.other_client.get(LIST).status_code
        self.assertEqual(codes, [200] * 5 + [429])
        self.assertEqual(other, 200)

    def test_the_default_rates_suit_polling_and_stay_small_for_writes(self):
        from django.conf import settings

        rates = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        self.assertEqual(rates["notifications_read"], "120/min")  # a poll every 5 seconds is 12/min
        self.assertEqual(rates["notifications_write"], "30/min")
