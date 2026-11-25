"""Custom actions: set LIVE, SOS on/off, video reorder, YouTube parsing, settings (task 2.3)."""
import datetime as dt
from unittest import mock

from apps.accounts import roles
from apps.audit.models import AuditLog
from ..models import Event, PlatformSetting, SOSAlert, Video
from ..validators import parse_youtube_id
from .base import GROUPS, AdminTestCase, admin_url, dump, public_url

VID = "dQw4w9WgXcQ"
GOOD_YOUTUBE = [
    f"https://www.youtube.com/watch?v={VID}",
    f"https://youtube.com/watch?v={VID}&t=30s",
    f"https://m.youtube.com/watch?v={VID}",
    f"https://youtu.be/{VID}",
    f"https://youtu.be/{VID}?si=abc",
    f"https://www.youtube.com/embed/{VID}",
    f"https://www.youtube-nocookie.com/embed/{VID}",
    f"https://www.youtube.com/shorts/{VID}",
    f"https://www.youtube.com/live/{VID}",
    f"youtube.com/watch?v={VID}",
    f"  https://youtu.be/{VID}  ",
    VID,
]
BAD_YOUTUBE = [
    f"https://evil.com/watch?v={VID}",
    f"https://youtube.com.evil.com/watch?v={VID}",
    f"https://evilyoutube.com/watch?v={VID}",
    f"https://notyoutu.be/{VID}",
    f"https://vimeo.com/{VID}",
    f"javascript:alert('{VID}')",
    f"ftp://youtu.be/{VID}",
    f"https://user:pw@youtube.com/watch?v={VID}",
    f"https://youtube.com:8080/watch?v={VID}",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=" + "a" * 12,
    "https://www.youtube.com/watch",
    "https://www.youtube.com/watch?v=" + VID + "&v=" + VID,
    "https://youtu.be/",
    "https://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx",
    "https://www.youtube.com/playlist?list=PL12345678901",
    "not a link at all",
    "",
]


class YouTubeParserTests(AdminTestCase):
    def test_accepted_forms(self):
        for raw in GOOD_YOUTUBE:
            with self.subTest(raw):
                self.assertEqual(parse_youtube_id(raw), VID)

    def test_rejected_forms(self):
        for raw in BAD_YOUTUBE:
            with self.subTest(raw):
                self.assertIsNone(parse_youtube_id(raw))

    def test_api_accepts_good_links(self):
        for i, raw in enumerate(GOOD_YOUTUBE[:-1]):
            Video.objects.all().delete()
            r = self.client_main.post(admin_url("video"), {"youtubeUrl": raw, "title": f"t{i}"}, format="json")
            self.assertEqual(r.status_code, 201, (raw, r.content))
            self.assertEqual(r.json()["youtubeId"], VID)

    def test_api_rejects_bad_links_with_400(self):
        for raw in BAD_YOUTUBE:
            with self.subTest(raw):
                r = self.client_main.post(admin_url("video"), {"youtubeUrl": raw, "title": "t"}, format="json")
                self.assertEqual(r.status_code, 400, r.content)
                self.assertEqual(list(r.json()), ["error"])
        self.assertEqual(Video.objects.count(), 0)

    def test_link_is_required_and_duplicates_are_refused(self):
        r = self.client_main.post(admin_url("video"), {"title": "t"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.create("videos")
        r = self.client_main.post(admin_url("video"), {"youtubeUrl": f"https://youtu.be/{VID}", "title": "again"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("already", r.json()["error"])

    def test_changing_the_link_on_edit_is_validated(self):
        made = self.create("videos")
        detail = admin_url("video", "detail", pk=made["id"])
        self.assertEqual(self.client_main.patch(detail, {"youtubeUrl": "https://evil.com/x"}, format="json").status_code, 400)
        r = self.client_main.patch(detail, {"youtubeUrl": "https://youtu.be/abcdefghijk"}, format="json")
        self.assertEqual((r.status_code, r.json()["youtubeId"]), (200, "abcdefghijk"))


class VideoOrderTests(AdminTestCase):
    def make_three(self):
        ids = []
        for i, vid in enumerate(["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"]):
            ids.append(self.create("videos", youtubeUrl=f"https://youtu.be/{vid}", title=f"v{i}")["id"])
        return ids

    def orders(self):
        return dict(Video.objects.values_list("id", "order"))

    def test_new_video_goes_to_the_top(self):
        a, b, c = self.make_three()
        self.assertEqual([self.orders()[x] for x in (c, b, a)], [0, 1, 2])
        ids = [v["id"] for v in self.client_main.get(admin_url("video")).json()["results"]]
        self.assertEqual(ids, [c, b, a])

    def test_reorder(self):
        a, b, c = self.make_three()
        r = self.client_main.post(admin_url("video", "reorder"), {"ids": [a, c, b]}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([self.orders()[x] for x in (a, c, b)], [0, 1, 2])
        public = self.anon.get(public_url("videos")).json()
        self.assertEqual([v["youtubeId"] for v in public], ["aaaaaaaaaaa", "ccccccccccc", "bbbbbbbbbbb"])
        self.assertTrue(AuditLog.objects.filter(action="video.reorder", actor=self.main).exists())

    def test_bad_reorder_changes_nothing(self):
        a, b, c = self.make_three()
        before = self.orders()
        for ids in ([a, b], [a, b, c, 9999], [a, a, b, c], [], [a, b, "x"], "nope"):
            with self.subTest(ids=ids):
                r = self.client_main.post(admin_url("video", "reorder"), {"ids": ids}, format="json")
                self.assertEqual(r.status_code, 400, r.content)
                self.assertEqual(self.orders(), before)
        self.assertFalse(AuditLog.objects.filter(action="video.reorder").exists())

    def test_reorder_is_atomic(self):
        a, b, c = self.make_three()
        before = self.orders()
        # fail after the orders were written: everything must roll back
        with mock.patch("apps.content.admin_views.log_action", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.client_main.post(admin_url("video", "reorder"), {"ids": [a, b, c]}, format="json")
        self.assertEqual(self.orders(), before)
        with mock.patch.object(Video.objects.__class__, "bulk_update", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.client_main.post(admin_url("video", "reorder"), {"ids": [a, c, b]}, format="json")
        self.assertEqual(self.orders(), before)


class LiveEventTests(AdminTestCase):
    """Rule: only one event is LIVE. Making an event LIVE turns the previous LIVE event
    into UPCOMING. A COMPLETED event cannot be made LIVE."""

    def event(self, **kw):
        return self.create("events", **kw)["id"]

    def statuses(self):
        return dict(Event.objects.values_list("id", "status"))

    def test_set_live_demotes_the_previous_live_event(self):
        a, b, c = self.event(title="A", status="LIVE"), self.event(title="B"), self.event(title="C")
        r = self.client_main.post(admin_url("event", "set-live", pk=b))
        self.assertEqual((r.status_code, r.json()["status"]), (200, "LIVE"), r.content)
        self.assertEqual(self.statuses(), {a: "UPCOMING", b: "LIVE", c: "UPCOMING"})
        self.client_main.post(admin_url("event", "set-live", pk=c))
        self.assertEqual(self.statuses(), {a: "UPCOMING", b: "UPCOMING", c: "LIVE"})
        self.assertEqual(Event.objects.filter(status="LIVE").count(), 1)

    def test_set_live_is_idempotent(self):
        a = self.event(status="LIVE")
        for _ in range(2):
            self.assertEqual(self.client_main.post(admin_url("event", "set-live", pk=a)).status_code, 200)
        self.assertEqual(self.statuses(), {a: "LIVE"})

    def test_creating_or_editing_to_live_follows_the_same_rule(self):
        a = self.event(title="A", status="LIVE")
        b = self.event(title="B", status="LIVE")  # create
        self.assertEqual(self.statuses(), {a: "UPCOMING", b: "LIVE"})
        r = self.client_main.patch(admin_url("event", "detail", pk=a), {"status": "LIVE"}, format="json")  # edit
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.statuses(), {a: "LIVE", b: "UPCOMING"})
        # editing other fields of the LIVE event does not touch the rest
        self.client_main.patch(admin_url("event", "detail", pk=a), {"title": "A2"}, format="json")
        self.assertEqual(self.statuses(), {a: "LIVE", b: "UPCOMING"})

    def test_completed_event_cannot_go_live(self):
        a = self.event(status="COMPLETED")
        r = self.client_main.post(admin_url("event", "set-live", pk=a))
        self.assertEqual((r.status_code, list(r.json())), (400, ["error"]))
        r = self.client_main.patch(admin_url("event", "detail", pk=a), {"status": "LIVE"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.statuses(), {a: "COMPLETED"})

    def test_set_live_unknown_event_is_404(self):
        self.assertEqual(self.client_main.post(admin_url("event", "set-live", pk=424242)).status_code, 404)

    def test_audit_and_public_page(self):
        a, b = self.event(title="A", status="LIVE"), self.event(title="B")
        public = public_url("events")
        self.anon.get(public)  # prime cache
        self.client_main.post(admin_url("event", "set-live", pk=b))
        self.assertTrue(AuditLog.objects.filter(action="event.set_live", target=f"event:{b}", actor=self.main).exists())
        self.assertTrue(AuditLog.objects.filter(action="event.demote", target=f"event:{a}").exists())
        results = self.anon.get(public).json()["results"]
        self.assertEqual([(e["title"], e["status"]) for e in results][0], ("B", "LIVE"))
        self.assertEqual(sum(e["status"] == "LIVE" for e in results), 1)

    def test_set_live_is_main_admin_only(self):
        a = self.event()
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            r = self.as_user(self.users[role]).post(admin_url("event", "set-live", pk=a))
            self.assertEqual(r.status_code, 403)
        self.assertEqual(self.anon.post(admin_url("event", "set-live", pk=a)).status_code, 401)
        self.assertEqual(self.statuses(), {a: "UPCOMING"})


class SOSTests(AdminTestCase):
    BODY = {"type": "Blood Emergency", "message": "O- needed at SUM Hospital", "location": "SUM Hospital"}

    def test_broadcast_on_and_off(self):
        public = public_url("sos")
        self.assertFalse(self.anon.get(public).json()["active"])  # primes cache
        r = self.client_main.post(admin_url("sos", "broadcast"), self.BODY, format="json")
        self.assertEqual((r.status_code, r.json()["active"]), (201, True), r.content)
        live = self.anon.get(public).json()
        self.assertEqual((live["active"], live["message"]), (True, self.BODY["message"]))
        r = self.client_main.post(admin_url("sos", "deactivate", pk=r.json()["id"]))
        self.assertEqual((r.status_code, r.json()["active"]), (200, False))
        self.assertIsNotNone(r.json()["resolvedAt"])
        self.assertFalse(self.anon.get(public).json()["active"])

    def test_only_one_alert_is_active(self):
        first = self.client_main.post(admin_url("sos", "broadcast"), self.BODY, format="json").json()["id"]
        second = self.client_main.post(admin_url("sos", "broadcast"), {**self.BODY, "message": "Second"}, format="json").json()["id"]
        self.assertEqual(dict(SOSAlert.objects.values_list("id", "active")), {first: False, second: True})
        r = self.client_main.post(admin_url("sos", "activate", pk=first))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(dict(SOSAlert.objects.values_list("id", "active")), {first: True, second: False})
        # create / edit through CRUD follows the same rule
        third = self.create("sos")["id"]
        self.assertEqual(SOSAlert.objects.filter(active=True).count(), 1)
        self.assertTrue(SOSAlert.objects.get(pk=third).active)
        self.client_main.patch(admin_url("sos", "detail", pk=first), {"active": True}, format="json")
        self.assertEqual(list(SOSAlert.objects.filter(active=True).values_list("id", flat=True)), [first])

    def test_broadcast_needs_type_message_and_location(self):
        for missing in self.BODY:
            body = {k: v for k, v in self.BODY.items() if k != missing}
            r = self.client_main.post(admin_url("sos", "broadcast"), body, format="json")
            self.assertEqual(r.status_code, 400, missing)
            self.assertIn(missing, r.json()["error"])
        self.assertEqual(SOSAlert.objects.count(), 0)

    def test_message_is_sanitised(self):
        r = self.client_main.post(admin_url("sos", "broadcast"), {**self.BODY, "message": "<img src=x onerror=alert(1)>Help"}, format="json")
        self.assertEqual(r.json()["message"], "Help")

    def test_audit_rows(self):
        sid = self.client_main.post(admin_url("sos", "broadcast"), self.BODY, format="json").json()["id"]
        self.client_main.post(admin_url("sos", "deactivate", pk=sid))
        self.client_main.post(admin_url("sos", "activate", pk=sid))
        for verb in ("broadcast", "deactivate", "activate"):
            self.assertTrue(AuditLog.objects.filter(action=f"sos.{verb}", target=f"sos:{sid}", actor=self.main).exists(), verb)

    def test_main_admin_only(self):
        sos = SOSAlert.objects.create(**self.BODY)
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            c = self.as_user(self.users[role])
            self.assertEqual(c.post(admin_url("sos", "broadcast"), self.BODY, format="json").status_code, 403)
            self.assertEqual(c.post(admin_url("sos", "deactivate", pk=sos.pk)).status_code, 403)
        self.assertEqual(self.anon.post(admin_url("sos", "broadcast"), self.BODY, format="json").status_code, 401)
        sos.refresh_from_db()
        self.assertTrue(sos.active)


class SettingsTests(AdminTestCase):
    URL = "/api/v1/admin/settings/"

    def test_read_and_update(self):
        r = self.client_main.get(self.URL)
        self.assertEqual((r.status_code, r.json()["examFreezeActive"]), (200, False))
        r = self.client_main.patch(self.URL, {"examFreezeActive": True, "examFreezeResumeDate": "15 Nov 2099"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.json()["examFreezeActive"], r.json()["examFreezeResumeDate"]), (True, "2099-11-15"))
        self.assertEqual(PlatformSetting.load().exam_freeze_resume_date, dt.date(2099, 11, 15))
        r = self.client_main.put(self.URL, {"examFreezeActive": False, "examFreezeResumeDate": "2099-12-01"}, format="json")
        self.assertEqual((r.status_code, r.json()["examFreezeActive"]), (200, False))
        self.assertEqual(PlatformSetting.objects.count(), 1)

    def test_validation(self):
        for body in ({"examFreezeResumeDate": "tomorrow-ish"}, {"examFreezeResumeDate": "31 Feb 2099"},
                     {"examFreezeActive": True, "examFreezeResumeDate": "2001-01-01"},
                     {"examFreezeActive": "perhaps"}):
            with self.subTest(body=body):
                r = self.client_main.patch(self.URL, body, format="json")
                self.assertEqual(r.status_code, 400, r.content)
                self.assertEqual(list(r.json()), ["error"])
        self.assertFalse(PlatformSetting.load().exam_freeze_active)

    def test_no_create_or_delete(self):
        self.assertEqual(self.client_main.post(self.URL, {}, format="json").status_code, 405)
        self.assertEqual(self.client_main.delete(self.URL).status_code, 405)

    def test_audit_row(self):
        self.client_main.patch(self.URL, {"examFreezeActive": True}, format="json")
        self.assertTrue(AuditLog.objects.filter(action="settings.update", actor=self.main).exists())

    def test_main_admin_only(self):
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            c = self.as_user(self.users[role])
            self.assertEqual(c.get(self.URL).status_code, 403)
            self.assertEqual(c.patch(self.URL, {"examFreezeActive": True}, format="json").status_code, 403)
        self.assertEqual(self.anon.get(self.URL).status_code, 401)
        self.assertEqual(self.anon.patch(self.URL, {"examFreezeActive": True}, format="json").status_code, 401)
        self.assertFalse(PlatformSetting.load().exam_freeze_active)
