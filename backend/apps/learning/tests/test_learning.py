"""Tests for task 2.7 (learning content): member reads, admin CRUD, cache, permissions, audit."""
import datetime as dt
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.accounts.testing import client_for, make_role_user, clear_audit
from apps.audit.models import AuditLog
from apps.learning import views
from apps.learning.models import FieldManual, LearningPath, LearningPathItem, QuizQuestion, Riddle, SkillBite


def member_url(name, pk=None):
    return reverse(f"learning:{name}", args=[pk] if pk else None)


def admin_url(basename, kind="list", pk=None):
    return reverse(f"learning_admin:{basename}-{kind}", args=[pk] if pk else None)


QUIZ = dict(q="Which gas do trees absorb?", options=["Oxygen", "Carbon dioxide", "Nitrogen"], answer=1, why="CO2")
RIDDLE = dict(q="I have leaves but no roots", answers=["Book", "a book"], hint="read me", reveal="A book")
BITE = dict(title="First aid", minutes=3, pillar="Health", points=["Set up in shade"],
            checkQuestion="Where?", checkOptions=["Sun", "Shade"], checkAnswer=1)
MANUAL = dict(vol="Vol. 01", title="Blood", spine="#b91c1c", cover="/images/x.webp", pillar="Health", minutes=4,
              sections=[{"heading": "When", "points": ["Confirm first", "Note group"]}])
PATH = dict(title="Health Basics", cause="Health", color="#dc2626", lessons=["Hygiene", "Hydration", "Blood myths"])
GROUPS = {  # basename -> (create body, update body, audit prefix)
    "quiz": (QUIZ, {"why": "Edited"}, "quiz"),
    "riddle": (RIDDLE, {"hint": "Edited"}, "riddle"),
    "bite": (BITE, {"title": "Edited"}, "skill_bite"),
    "manual": (MANUAL, {"title": "Edited"}, "manual"),
    "path": (PATH, {"title": "Edited"}, "path"),
}


class Base(TestCase):
    def setUp(self):
        cache.clear()
        for throttle in (views.LearningThrottle, views.DeniedThrottle):
            patcher = mock.patch.object(throttle, "rate", "100000/min")
            patcher.start()
            self.addCleanup(patcher.stop)
        self.users = {name: make_role_user(roles.MEMBER if name == "member2" else name) for name in (*roles.ALL_ROLES, "member2")}
        self.member, self.member2 = self.as_user("member"), self.as_user("member2")
        self.admin = self.as_user(roles.MAIN_ADMIN)
        self.anon = APIClient()

    def as_user(self, name):
        return client_for(self.users[name])

    def create(self, basename, **overrides):
        r = self.admin.post(admin_url(basename), {**GROUPS[basename][0], **overrides}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()


class MemberReadTests(Base):
    def test_member_reads_lists_details_and_today(self):
        bite, manual, path = self.create("bite"), self.create("manual"), self.create("path")
        self.create("quiz")
        self.create("riddle")
        for name in ("bites", "manuals", "paths"):
            r = self.member.get(member_url(name))
            self.assertEqual((r.status_code, r.json()["count"]), (200, 1), name)
        self.assertEqual(self.member.get(member_url("bite", bite["id"])).json()["title"], "First aid")
        self.assertEqual(self.member.get(member_url("manual", manual["id"])).json()["lightSpine"], False)
        lessons = self.member.get(member_url("path", path["id"])).json()["lessons"]
        self.assertEqual([x["title"] for x in lessons], ["Hygiene", "Hydration", "Blood myths"])
        self.assertEqual(self.member.get(member_url("bite", 99999)).status_code, 404)
        self.assertEqual(self.member.get(member_url("today")).status_code, 200)

    def test_answers_are_sent_because_the_frontend_checks_them(self):
        self.create("quiz")
        self.create("riddle")
        self.create("bite")
        today = self.member.get(member_url("today")).json()
        self.assertEqual((today["quiz"][0]["answer"], today["quiz"][0]["why"]), (1, "CO2"))
        self.assertEqual(today["riddle"]["answers"], ["book", "a book"])
        check = self.member.get(member_url("bites")).json()["results"][0]["check"]
        self.assertEqual(check, {"q": "Where?", "options": ["Sun", "Shade"], "answer": 1})
        for hidden in ("isActive", "order", "createdAt"):  # admin-only fields never reach members
            self.assertNotIn(hidden, today["quiz"][0])

    def test_inactive_items_are_never_returned(self):
        for basename in ("bite", "manual", "path", "quiz", "riddle"):
            self.create(basename, isActive=False)
        shown = self.create("bite", title="Shown")
        self.assertEqual([i["title"] for i in self.member.get(member_url("bites")).json()["results"]], ["Shown"])
        self.assertEqual(self.member.get(member_url("manuals")).json()["count"], 0)
        self.assertEqual(self.member.get(member_url("paths")).json()["count"], 0)
        inactive = SkillBite.objects.exclude(pk=shown["id"]).get()
        self.assertEqual(self.member.get(member_url("bite", inactive.pk)).status_code, 404)
        today = self.member.get(member_url("today")).json()
        self.assertEqual((today["quiz"], today["riddle"]), ([], None))

    def test_items_are_in_admin_chosen_order_and_pagination_is_capped(self):
        self.create("bite", title="B", order=2)
        self.create("bite", title="A", order=1)
        self.assertEqual([i["title"] for i in self.member.get(member_url("bites")).json()["results"]], ["A", "B"])
        self.assertEqual(self.member.get(member_url("bites"), {"pageSize": 100000}).status_code, 200)
        self.assertEqual(self.member.get(member_url("bites"), {"page": 9}).status_code, 404)

    def test_list_query_count_is_constant(self):
        for i in range(2):
            self.create("path", title=f"P{i}")
        cache.clear()
        with self.assertNumQueries(3):  # count, rows, lessons (no token lookup: the test signs in with force_authenticate)
            self.member.get(member_url("paths"))
        for i in range(4):
            self.create("path", title=f"Q{i}")
        cache.clear()
        with self.assertNumQueries(3):
            self.member.get(member_url("paths"))

    def test_throttle_returns_429(self):
        with mock.patch.object(views.LearningThrottle, "rate", "2/min"):
            codes = [self.member.get(member_url("bites")).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])


class TodayTests(Base):
    def setUp(self):
        super().setUp()
        for i in range(8):
            self.create("quiz", q=f"Question {i}", order=i)
        for i in range(4):
            self.create("riddle", q=f"Riddle {i}", order=i)

    def at(self, iso):
        return mock.patch.object(timezone, "now", return_value=dt.datetime.fromisoformat(iso))

    def pick(self, client):
        data = client.get(member_url("today")).json()
        return data["date"], [q["q"] for q in data["quiz"]], data["riddle"]["q"]

    def test_same_for_two_members_and_stable_through_the_day(self):
        with self.at("2026-03-10T05:00:00+00:00"):
            first = self.pick(self.member)
            self.assertEqual(self.pick(self.member2), first)
            self.assertEqual(self.pick(self.member), first)
        self.assertEqual(len(first[1]), 5)

    def test_changes_the_next_day(self):
        with self.at("2026-03-10T05:00:00+00:00"):
            monday = self.pick(self.member)
        with self.at("2026-03-11T05:00:00+00:00"):
            tuesday = self.pick(self.member)
        self.assertNotEqual(monday[1:], tuesday[1:])
        self.assertEqual(tuesday[0], "2026-03-11")

    def test_rolls_over_at_midnight_in_the_project_time_zone(self):
        # 18:29:59 UTC is 23:59:59 in Asia/Kolkata (UTC+5:30); one second later it is the next day.
        with self.at("2026-03-10T18:29:59+00:00"):
            before = self.pick(self.member)
        with self.at("2026-03-10T18:30:00+00:00"):
            after = self.pick(self.member)
        self.assertEqual((before[0], after[0]), ("2026-03-10", "2026-03-11"))
        self.assertNotEqual(before[1:], after[1:])

    def test_small_bank_returns_everything(self):
        QuizQuestion.objects.filter(order__gt=2).delete()
        cache.clear()
        self.assertEqual(len(self.member.get(member_url("today")).json()["quiz"]), 3)


class CacheTests(Base):
    def test_admin_edit_shows_for_members_at_once(self):
        bite = self.create("bite")
        self.assertEqual(self.member.get(member_url("bites")).json()["results"][0]["title"], "First aid")
        self.admin.patch(admin_url("bite", "detail", bite["id"]), {"title": "Edited"}, format="json")
        self.assertEqual(self.member.get(member_url("bites")).json()["results"][0]["title"], "Edited")
        self.assertEqual(self.member.get(member_url("bite", bite["id"])).json()["title"], "Edited")
        self.admin.delete(admin_url("bite", "detail", bite["id"]))
        self.assertEqual(self.member.get(member_url("bites")).json()["count"], 0)

    def test_quiz_and_riddle_edits_reach_today(self):
        quiz, riddle = self.create("quiz"), self.create("riddle")
        self.assertEqual(self.member.get(member_url("today")).json()["quiz"][0]["why"], "CO2")
        self.admin.patch(admin_url("quiz", "detail", quiz["id"]), {"why": "Edited"}, format="json")
        self.admin.patch(admin_url("riddle", "detail", riddle["id"]), {"reveal": "New"}, format="json")
        today = self.member.get(member_url("today")).json()
        self.assertEqual((today["quiz"][0]["why"], today["riddle"]["reveal"]), ("Edited", "New"))

    def test_cache_hit_makes_no_content_queries(self):
        self.create("bite")
        self.create("quiz")
        for name in ("bites", "today"):
            first = self.member.get(member_url(name))
            with self.assertNumQueries(0):  # nothing at all on a cache hit (the token lookup is not in a force_authenticate test)
                second = self.member2.get(member_url(name))
            self.assertEqual(first.json(), second.json())

    def test_entries_are_cached_for_at_most_60_seconds(self):
        self.create("bite")
        with mock.patch.object(views.cache, "set", wraps=cache.set) as spy:
            self.member.get(member_url("bites"))
        content = [c for c in spy.call_args_list if str(c.args[0]).startswith("learning:bites:")]
        self.assertEqual(len(content), 1)  # (the throttle also writes to the cache)
        self.assertLessEqual(content[0].args[2], 60)


class AdminTests(Base):
    def test_crud_for_every_type_with_audit(self):
        for basename, (body, patch, prefix) in GROUPS.items():
            made = self.create(basename)
            pk = made["id"]
            self.assertEqual(self.admin.get(admin_url(basename, "detail", pk)).status_code, 200)
            self.assertGreaterEqual(self.admin.get(admin_url(basename)).json()["count"], 1)
            r = self.admin.patch(admin_url(basename, "detail", pk), patch, format="json")
            self.assertEqual(r.status_code, 200, r.content)
            self.assertEqual(self.admin.delete(admin_url(basename, "detail", pk)).status_code, 204)
            self.assertEqual(self.admin.get(admin_url(basename, "detail", pk)).status_code, 404)
            actions = set(AuditLog.objects.filter(target=f"{prefix}:{pk}").values_list("action", flat=True))
            self.assertEqual(actions, {f"{prefix}.create", f"{prefix}.update", f"{prefix}.delete"}, basename)
            self.assertEqual(AuditLog.objects.get(action=f"{prefix}.create").actor, self.users[roles.MAIN_ADMIN])
            clear_audit()

    def test_admin_sees_inactive_items_and_can_toggle(self):
        item = self.create("bite", isActive=False)
        self.assertEqual(self.admin.get(admin_url("bite")).json()["count"], 1)
        self.admin.patch(admin_url("bite", "detail", item["id"]), {"isActive": True}, format="json")
        self.assertEqual(self.member.get(member_url("bites")).json()["count"], 1)

    def test_invalid_quiz_is_rejected(self):
        bad = [dict(answer=3), dict(answer=-1), dict(options=["only one"], answer=0),
               dict(options=[str(i) for i in range(7)]), dict(options=["a", "A"], answer=0),
               dict(q=""), dict(q="x" * 301), dict(q="<b></b>"), dict(options=["a", ""], answer=0)]
        for override in bad:
            r = self.admin.post(admin_url("quiz"), {**QUIZ, **override}, format="json")
            self.assertEqual(r.status_code, 400, override)
            self.assertIn("error", r.json())
        self.assertEqual(QuizQuestion.objects.count(), 0)

    def test_quiz_update_cannot_break_the_answer(self):
        quiz = self.create("quiz")
        r = self.admin.patch(admin_url("quiz", "detail", quiz["id"]), {"options": ["a", "b"]}, format="json")
        self.assertEqual(r.status_code, 200)  # answer 1 is still inside 2 options
        r = self.admin.patch(admin_url("quiz", "detail", quiz["id"]), {"answer": 2}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_text_is_sanitised_and_riddle_answers_normalised(self):
        quiz = self.create("quiz", q="<script>x()</script>Hello  <b>world</b>")
        self.assertEqual(quiz["q"], "x()Hello world")
        riddle = self.create("riddle", answers=["  The  DIYA! ", "diya", "123"])
        self.assertEqual(riddle["answers"], ["the diya", "diya"])
        self.assertEqual(self.admin.post(admin_url("riddle"), {**RIDDLE, "answers": ["123"]}, format="json").status_code, 400)

    def test_skill_bite_manual_and_path_validation(self):
        cases = [
            ("bite", dict(points=[])), ("bite", dict(points=["x"] * 9)), ("bite", dict(checkOptions=["only"], checkAnswer=0)),
            ("bite", dict(checkAnswer=5)), ("bite", dict(checkQuestion="", checkOptions=["a", "b"])),
            ("bite", dict(minutes=0)), ("bite", dict(title="")),
            ("manual", dict(sections=[])), ("manual", dict(sections=[{"heading": "h", "points": []}])),
            ("manual", dict(spine="red")), ("manual", dict(cover="javascript:alert(1)")),
            ("manual", dict(cover="data:text/html,x")), ("manual", dict(pillar="")),
            ("path", dict(lessons=[])), ("path", dict(lessons=["x"] * 31)), ("path", dict(color="blue")),
        ]
        for basename, override in cases:
            r = self.admin.post(admin_url(basename), {**GROUPS[basename][0], **override}, format="json")
            self.assertEqual(r.status_code, 400, (basename, override))
            self.assertIn("error", r.json())
        self.assertEqual(SkillBite.objects.count() + FieldManual.objects.count() + LearningPath.objects.count(), 0)
        ok = self.create("manual", cover="https://example.com/a.jpg")
        self.assertEqual(ok["cover"], "https://example.com/a.jpg")
        self.assertEqual(self.create("bite", checkQuestion="", checkOptions=[])["checkQuestion"], "")

    def test_path_update_keeps_lesson_ids_and_reorder_works(self):
        path = self.create("path")
        ids = [lesson["id"] for lesson in path["lessons"]]
        r = self.admin.patch(admin_url("path", "detail", path["id"]),
                             {"lessons": ["Hygiene 2", "Hydration", "Blood myths", "New one"]}, format="json")
        self.assertEqual([x["id"] for x in r.json()["lessons"]][:3], ids)
        self.assertEqual(len(r.json()["lessons"]), 4)
        r = self.admin.patch(admin_url("path", "detail", path["id"]), {"lessons": ["Only"]}, format="json")
        self.assertEqual(LearningPathItem.objects.filter(path_id=path["id"]).count(), 1)

        path = self.create("path", title="Second")
        a, b, c = [int(x["id"]) for x in path["lessons"]]
        reorder = reverse("learning_admin:path-reorder", args=[path["id"]])
        r = self.admin.post(reorder, {"lessons": [c, a, b]}, format="json")
        self.assertEqual([x["id"] for x in r.json()["lessons"]], [str(c), str(a), str(b)])
        self.assertEqual([x["id"] for x in self.member.get(member_url("path", path["id"])).json()["lessons"]],
                         [str(c), str(a), str(b)])  # members see the new order at once
        self.assertTrue(AuditLog.objects.filter(action="path.reorder").exists())
        for bad in ({"lessons": [a, b]}, {"lessons": [a, a, b, c]}, {"lessons": [a, b, 99999]}, {}):
            self.assertEqual(self.admin.post(reorder, bad, format="json").status_code, 400, bad)

    def test_admin_list_query_count_is_constant(self):
        for i in range(2):
            self.create("path", title=f"P{i}")
        with self.assertNumQueries(3):  # count, rows, lessons (no token lookup: the test signs in with force_authenticate)
            self.admin.get(admin_url("path"))
        for i in range(4):
            self.create("path", title=f"Q{i}")
        with self.assertNumQueries(3):
            self.admin.get(admin_url("path"))


class PermissionTests(Base):
    def admin_calls(self):
        quiz = QuizQuestion.objects.create(q="q", options=["a", "b"], answer=0)
        calls = []
        for basename, (body, _, _) in GROUPS.items():
            calls += [("get", admin_url(basename), None), ("post", admin_url(basename), body)]
        calls += [("get", admin_url("quiz", "detail", quiz.pk), None),
                  ("patch", admin_url("quiz", "detail", quiz.pk), {"why": "x"}),
                  ("delete", admin_url("quiz", "detail", quiz.pk), None),
                  ("post", reverse("learning_admin:path-reorder", args=[1]), {"lessons": [1]})]
        return calls

    def test_admin_endpoints_refuse_members_and_the_attendance_team(self):
        clients = {r: self.as_user(r) for r in (roles.MEMBER, roles.ATTENDANCE_ADMIN)}
        for method, url, body in self.admin_calls():
            self.assertEqual(getattr(self.anon, method)(url, body, format="json").status_code, 401, (method, url))
            for role, client in clients.items():
                self.assertEqual(getattr(client, method)(url, body, format="json").status_code, 403, (role, method, url))
        self.assertEqual(QuizQuestion.objects.count(), 1)  # the fixture row, untouched
        self.assertFalse(AuditLog.objects.exists())

    def test_the_event_team_can_edit_learning_content_and_it_is_audited(self):
        client = self.as_user(roles.EVENT_ADMIN)
        body, _, _ = GROUPS["quiz"]
        before = QuizQuestion.objects.count()
        self.assertEqual(client.post(admin_url("quiz"), body, format="json").status_code, 201)
        self.assertEqual(QuizQuestion.objects.count(), before + 1)
        self.assertTrue(AuditLog.objects.filter(action="quiz.create").exists())
        self.assertEqual(client.get(admin_url("quiz")).status_code, 200)

    def test_member_endpoints_refuse_anonymous_and_non_members(self):
        bite = SkillBite.objects.create(title="t", pillar="p", points=["x"])
        urls = [member_url(n) for n in ("today", "bites", "manuals", "paths")] + [member_url("bite", bite.pk)]
        for url in urls:
            self.assertEqual(self.anon.get(url).status_code, 401, url)
            for role in (roles.MAIN_ADMIN, roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN):
                self.assertEqual(self.as_user(role).get(url).status_code, 403, (role, url))
            self.assertEqual(self.member.get(url).status_code, 200, url)

    def test_members_cannot_write_through_member_endpoints(self):
        for name in ("today", "bites", "manuals", "paths"):
            self.assertEqual(self.member.post(member_url(name), {}, format="json").status_code, 405)

    def test_admin_write_throttle_returns_429(self):
        with mock.patch.object(views.LearningThrottle, "rate", "2/min"):
            codes = [self.admin.get(admin_url("quiz")).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])
