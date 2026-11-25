from datetime import timedelta
from itertools import count

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member, make_event, accept_disclaimer, make_trusted
from apps.impact.services import record_activity

from . import access as A
from . import trust as T
from .models import DailyUsage

_reg = count(2241017000)
ACCESS = "/api/v1/community/access/"


class AccessBase(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.admin_user = make_admin()
        self.desk = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)

    def student(self, name="Asha", **kw):
        """An SOA student with a complete profile. Nothing else is done for them."""
        kw.setdefault("college", "SOA ITER")
        kw.setdefault("reg_no", str(next(_reg)))
        kw.setdefault("mobile", "9876543210")
        kw.setdefault("avatar", "avatars/me.jpg")
        return make_member(name, **kw)

    def agree(self, member):
        accept_disclaimer(member)

    def trusted(self, name="Trusted", **kw):
        """Everything done: profile, disclaimer, and the main admin added them."""
        m = self.student(name, **kw)
        self.agree(m)
        make_trusted(m, self.admin_user, "Founding member")
        return m

    def verify(self, member, n=2):
        for i in range(n):
            ev = make_event(title=f"Drive {next(_reg)}", status="LIVE")
            record_activity(member, "event", source="qr", event=ev, verified_by=self.desk)

    def access(self, member):
        return client_for(member.user).get(ACCESS).json()

    def make_admin_poster(self, name="Admin"):
        m = make_member(name, college="SOA JAAGO core")
        m.user.role = Role.MAIN_ADMIN
        m.user.save()
        return m


class LevelTests(AccessBase):
    def test_a_visitor_can_only_read(self):
        a = APIClient().get(ACCESS).json()
        self.assertEqual((a["level"], a["canPost"], a["canReply"], a["canReport"]), ("visitor", False, False, False))
        self.assertEqual(a["limits"], {"posts": 3, "replies": 20})

    def test_a_local_admin_is_treated_as_a_visitor(self):
        self.assertEqual(client_for(self.desk).get(ACCESS).json()["level"], "visitor")

    def test_not_an_soa_student_can_read_and_report_only(self):
        for kw in (dict(member_type="local"), dict(member_type="volunteer"), dict(college="Utkal University"), dict(college="")):
            a = self.access(self.student("X", **kw))
            self.assertEqual((a["level"], a["canPost"], a["canReply"], a["canReport"]), ("not-soa", False, False, True), kw)
            self.assertIn("SOA students", a["reason"])

    def test_the_disclaimer_comes_first_even_if_the_profile_is_incomplete(self):
        a = self.access(make_member("Bare", college="SOA ITER"))  # no photo, no disclaimer
        self.assertEqual(a["level"], "needs-disclaimer")
        self.assertEqual(a["steps"]["disclaimer"], False)

    def test_then_the_profile(self):
        m = make_member("Bare", college="SOA ITER")
        self.agree(m)
        a = self.access(m)
        self.assertEqual(a["level"], "needs-profile")
        self.assertEqual(a["missing"], ["Profile photo"])  # registration number and mobile are mandatory at onboarding now
        self.assertEqual(a["steps"]["profile"], {"done": False, "missing": a["missing"]})

    def test_each_missing_profile_item_on_its_own(self):
        # Person 1's model refuses a profile without a 10-digit registration number or a mobile (database constraints), so
        # only the photo can be missing on a saved profile. The two other words are still checked on an unsaved one.
        m = self.student("P", avatar="")
        self.agree(m)
        self.assertEqual(self.access(m)["missing"], ["Profile photo"])
        from apps.accounts.models import MemberProfile
        for kw, label in ((dict(reg_no="bad value!"), "SOA registration number"), (dict(reg_no=""), "SOA registration number"),
                          (dict(mobile="98765"), "Phone number"), (dict(mobile=""), "Phone number")):
            ok = dict(reg_no="2301010042", mobile="9876543210", avatar="avatars/x.jpg")
            self.assertEqual(A.missing_for(MemberProfile(**{**ok, **kw})), [label], kw)

    def test_pending_until_vouched_and_active(self):
        m = self.student()
        self.agree(m)
        a = self.access(m)
        self.assertEqual((a["level"], a["canPost"], a["steps"]["vouch"], a["steps"]["activities"]["ok"]), ("pending", False, False, False))
        voucher = self.trusted("Voucher")
        make_trusted(m, voucher.user, "Same branch; ran the class together")
        self.verify(m, 1)
        a = self.access(m)
        self.assertEqual((a["level"], a["steps"]["vouch"], a["steps"]["activities"]), ("pending", True, {"done": 1, "needed": 2, "ok": False}))
        self.verify(m, 1)
        self.assertEqual(self.access(m)["level"], "trusted")

    def test_activities_alone_do_not_unlock_posting(self):
        m = self.student()
        self.agree(m)
        self.verify(m, 3)
        a = self.access(m)
        self.assertEqual((a["level"], a["steps"]["activities"]["ok"], a["steps"]["vouch"]), ("pending", True, False))

    def test_trusted_member(self):
        a = self.access(self.trusted())
        self.assertEqual((a["level"], a["canPost"], a["canReply"], a["canReport"], a["isAdmin"]), ("trusted", True, True, True, False))
        self.assertEqual((a["limits"], a["usage"], a["postsLeft"], a["repliesLeft"]), ({"posts": 3, "replies": 20}, {"posts": 0, "replies": 0}, 3, 20))
        self.assertEqual((a["reason"], a["missing"]), ("", []))
        self.assertEqual(a["steps"], {"disclaimer": True, "profile": {"done": True, "missing": []},
                                      "activities": {"done": 0, "needed": 2, "ok": False}, "vouch": True})

    def test_a_revoked_member_can_still_read_and_report(self):
        m = self.trusted()
        T.revoke(self.admin_user, m)
        a = self.access(m)
        self.assertEqual((a["level"], a["canPost"], a["canReport"]), ("revoked", False, True))
        self.assertIn("removed", a["reason"])

    def test_the_main_admin_is_always_trusted_with_bigger_limits(self):
        admin = self.make_admin_poster()  # no disclaimer, no profile, no trust record
        a = self.access(admin)
        self.assertEqual((a["level"], a["canPost"], a["canReply"], a["isAdmin"]), ("trusted", True, True, True))
        self.assertEqual((a["limits"], a["postsLeft"], a["repliesLeft"]), ({"posts": 10, "replies": 100}, 10, 100))
        self.assertEqual(a["steps"], None)

    def test_a_main_admin_without_a_member_profile_is_a_visitor_here(self):
        self.assertEqual(client_for(self.admin_user).get(ACCESS).json()["level"], "visitor")  # nothing to author posts with

    def test_a_disabled_account_is_a_visitor(self):
        m = self.trusted()
        m.user.is_active = False
        m.user.save()
        self.assertEqual(client_for(m.user).get(ACCESS).json()["level"], "visitor")

    def test_checking_access_is_cheap(self):
        m = self.trusted()
        with CaptureQueriesContext(connection) as ctx:
            A.evaluate(m.user, m)
        self.assertLessEqual(len(ctx), 10)  # safe to run on every post


class LimitTests(AccessBase):
    def test_three_posts_a_day_then_the_message_the_frontend_shows(self):
        m = self.trusted()
        for _ in range(3):
            A.take_slot(m, "posts", 3)
        with self.assertRaises(A.AccessDenied) as e:
            A.take_slot(m, "posts", 3)
        self.assertEqual((e.exception.status, e.exception.message), (429, "Daily limit reached — 3 posts per day. It resets at midnight."))
        self.assertEqual(DailyUsage.objects.get().posts, 3)  # the refused one was not counted

    def test_posts_and_replies_are_counted_separately(self):
        m = self.trusted()
        for _ in range(3):
            A.take_slot(m, "posts", 3)
        A.take_slot(m, "replies", 20)
        self.assertEqual(self.access(m)["usage"], {"posts": 3, "replies": 1})
        self.assertEqual((self.access(m)["postsLeft"], self.access(m)["repliesLeft"]), (0, 19))

    def test_the_limits_reset_at_midnight(self):
        m = self.trusted()
        for _ in range(3):
            A.take_slot(m, "posts", 3)
        DailyUsage.objects.update(day=timezone.localdate() - timedelta(days=1))  # it is a new day
        A.take_slot(m, "posts", 3)
        self.assertEqual(self.access(m)["usage"]["posts"], 1)

    def test_each_member_has_their_own_allowance(self):
        a, b = self.trusted("A"), self.trusted("B")
        for _ in range(3):
            A.take_slot(a, "posts", 3)
        A.take_slot(b, "posts", 3)
        self.assertEqual((self.access(a)["postsLeft"], self.access(b)["postsLeft"]), (0, 2))

    def test_a_limit_can_never_be_overshot(self):
        m = self.trusted()
        taken = 0
        for _ in range(8):
            try:
                A.take_slot(m, "replies", 5)
                taken += 1
            except A.AccessDenied:
                pass
        self.assertEqual((taken, DailyUsage.objects.get().replies), (5, 5))
