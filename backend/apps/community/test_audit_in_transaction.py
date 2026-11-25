"""Person 1's rule (apps/audit/services.py): the audit row is written in the SAME transaction as the change, so a failed
audit entry rolls the change back. This sweeps every admin write of Person 3's apps, and the member writes that are audited
too, with two checks each:

  1. the real audit log gets exactly one row with the expected action;
  2. with the audit write forced to fail, the change is NOT left behind (and the error is not swallowed).
"""
from unittest import mock

from rest_framework.test import APIClient

from apps.accounts.models import Role, Team
from apps.accounts.testing import client_for, make_admin, make_event, make_member
from apps.attendance.qr import attendance_payload
from apps.audit.models import AuditLog
from apps.impact.models import Contribution
from apps.impact.services import record_activity

from . import moderation as M
from .models import DailyUsage, ModerationLog, Mute, OfficialUpdate, Poll, Post, Report
from .test_moderation import QUEUE, ModBase

AUDIT = "audit down"


def failing(path):
    return mock.patch(path, side_effect=RuntimeError(AUDIT))


class Sweep(ModBase):
    def rows(self, action):
        return AuditLog.objects.filter(action=action).count()

    # ------------------------------------------------------------------ moderation
    def test_keep(self):
        for c in self.reporters(2):
            self.send(c)
        with failing("apps.community.moderation.audit"), self.assertRaises(RuntimeError):
            self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/")
        self.assertEqual((Report.objects.filter(resolved_at__isnull=True).count(), ModerationLog.objects.count()), (2, 0))
        self.assertEqual(self.admin.post(f"{QUEUE}post/{self.post.pk}/keep/").status_code, 200)
        self.assertEqual(self.rows("voices.keep"), 1)

    def test_remove_and_mute(self):
        for c in self.reporters(2):
            self.send(c)
        with failing("apps.community.moderation.audit"), self.assertRaises(RuntimeError):
            self.admin.post(f"{QUEUE}post/{self.post.pk}/remove/", {"note": "spam"}, format="json")
        self.refresh()
        self.assertEqual((self.post.hidden, Mute.objects.count(), ModerationLog.objects.count()), (False, 0, 0))
        self.assertEqual(self.admin.post(f"{QUEUE}post/{self.post.pk}/remove/", {"note": "spam"}, format="json").status_code, 200)
        self.assertEqual(self.rows("voices.remove"), 1)

    def test_unmute(self):
        M.mute(self.author, self.admin_user, "test")
        url = f"/api/v1/admin/mutes/{self.author.jaago_id}/lift/"
        with failing("apps.community.moderation.audit"), self.assertRaises(RuntimeError):
            self.admin.post(url)
        self.assertTrue(Mute.objects.filter(member=self.author, lifted_at__isnull=True).exists())
        self.assertEqual(self.admin.post(url).status_code, 200)
        self.assertEqual(self.rows("voices.unmute"), 1)

    # ------------------------------------------------------------------ polls
    def test_poll_create_and_end(self):
        body = {"question": "Best day for the drive?", "options": [{"label": "Saturday"}, {"label": "Sunday"}]}
        with failing("apps.community.services.audit"), self.assertRaises(RuntimeError):
            self.admin.post("/api/v1/admin/polls/", body, format="json")
        self.assertEqual(Poll.objects.count(), 0)
        pk = self.admin.post("/api/v1/admin/polls/", body, format="json").json()["id"]
        self.assertEqual(self.rows("poll.create"), 1)
        with failing("apps.community.services.audit"), self.assertRaises(RuntimeError):
            self.admin.post(f"/api/v1/admin/polls/{pk}/end/")
        self.assertTrue(Poll.objects.get(pk=pk).is_live)
        self.assertEqual(self.admin.post(f"/api/v1/admin/polls/{pk}/end/").status_code, 200)
        self.assertEqual(self.rows("poll.end"), 1)

    # ------------------------------------------------------------------ official updates
    def test_updates_create_edit_delete(self):
        body = {"title": "Plantation on Sunday", "body": "Meet at Gate 2."}
        with failing("apps.community.updates_views.audit"), self.assertRaises(RuntimeError):
            self.admin.post("/api/v1/admin/updates/", body, format="json")
        self.assertEqual(OfficialUpdate.objects.count(), 0)
        pk = self.admin.post("/api/v1/admin/updates/", body, format="json").json()["id"]
        with failing("apps.community.updates_views.audit"), self.assertRaises(RuntimeError):
            self.admin.patch(f"/api/v1/admin/updates/{pk}/", {"title": "Changed"}, format="json")
        self.assertEqual(OfficialUpdate.objects.get(pk=pk).title, "Plantation on Sunday")
        self.assertEqual(self.admin.patch(f"/api/v1/admin/updates/{pk}/", {"title": "Changed"}, format="json").status_code, 200)
        with failing("apps.community.updates_views.audit"), self.assertRaises(RuntimeError):
            self.admin.delete(f"/api/v1/admin/updates/{pk}/")
        self.assertTrue(OfficialUpdate.objects.filter(pk=pk).exists())
        self.assertEqual(self.admin.delete(f"/api/v1/admin/updates/{pk}/").status_code, 204)
        self.assertEqual((self.rows("update.create"), self.rows("update.edit"), self.rows("update.delete")), (1, 1, 1))

    # ------------------------------------------------------------------ verification
    def test_verification_approve_and_reject(self):
        a = record_activity(self.author, "mission", title="Teach", pillar="Education", hours=2)
        b = record_activity(self.author, "mission", title="Plant", pillar="Environment", hours=1)
        for verb, c in (("approve", a), ("reject", b)):
            with failing("apps.impact.verification.audit"), self.assertRaises(RuntimeError):
                self.admin.post(f"/api/v1/admin/verification/{c.pk}/{verb}/")
            c.refresh_from_db()
            self.assertEqual(c.status, "PENDING", verb)  # not decided, and not counted
            self.assertEqual(self.admin.post(f"/api/v1/admin/verification/{c.pk}/{verb}/").status_code, 200)
        self.assertEqual((self.rows("verify.approve"), self.rows("verify.reject")), (1, 1))
        from apps.impact.models import PillarTotal
        self.assertEqual(PillarTotal.objects.get(pillar="Education").items, 1)  # counted once, only after a successful decision
        self.assertFalse(PillarTotal.objects.filter(pillar="Environment").exists())

    # ------------------------------------------------------------------ attendance
    def test_scan_and_manual_check_in(self):
        desk = client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE))
        event = make_event("Plantation drive")  # the fixture has other LIVE events too, so the desk names this one
        asha, bikram = make_member("Asha"), make_member("Bikram")
        scan = {"payload": attendance_payload(asha), "eventId": event.pk}
        with failing("apps.attendance.services.audit"), self.assertRaises(RuntimeError):
            desk.post("/api/v1/attendance/scan/", scan, format="json")
        self.assertFalse(Contribution.objects.filter(member=asha).exists())  # not marked present without its audit row
        self.assertEqual(desk.post("/api/v1/attendance/scan/", scan, format="json").status_code, 201)
        manual = {"jaagoId": bikram.jaago_id, "reason": "Phone battery died", "eventId": event.pk}
        with failing("apps.attendance.services.audit"), self.assertRaises(RuntimeError):
            desk.post("/api/v1/attendance/manual/", manual, format="json")
        self.assertFalse(Contribution.objects.filter(member=bikram).exists())
        self.assertEqual(desk.post("/api/v1/attendance/manual/", manual, format="json").status_code, 201)
        self.assertEqual((self.rows("attendance.scan"), self.rows("attendance.manual")), (1, 1))

    # ------------------------------------------------------------------ a member's post and reply (also audited)
    def test_post_and_reply_give_the_slot_back_when_the_audit_fails(self):
        voucher = client_for(self.voucher.user)
        body = {"kind": "Discussion", "theme": "Education", "title": "A new thought", "excerpt": "Some details."}
        before = Post.objects.count()
        with failing("apps.community.voices.audit"), self.assertRaises(RuntimeError):
            voucher.post("/api/v1/community/posts/", body, format="json")
        self.assertEqual(Post.objects.count(), before)
        self.assertFalse(DailyUsage.objects.filter(member=self.voucher, posts__gt=0).exists())  # the daily slot was given back
        r = voucher.post("/api/v1/community/posts/", body, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        with failing("apps.community.voices.audit"), self.assertRaises(RuntimeError):
            voucher.post(f"/api/v1/community/posts/{self.post.pk}/replies/", {"text": "Agreed"}, format="json")
        self.post.refresh_from_db()
        self.assertEqual(self.post.replies_count, 1)  # still just the one reply from the fixture
        self.assertEqual((self.rows("voices.post"), self.rows("voices.reply")), (1, 0))

    def test_an_anonymous_or_wrong_role_caller_leaves_no_audit_row(self):
        for c in (APIClient(), client_for(self.author.user)):
            c.post("/api/v1/admin/polls/", {"question": "x", "options": [{"label": "a"}, {"label": "b"}]}, format="json")
        self.assertEqual(AuditLog.objects.filter(action__startswith="poll.").count(), 0)
