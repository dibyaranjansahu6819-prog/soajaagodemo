from datetime import timedelta

from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.accounts.testing import make_admin, make_member, make_event

from .badges import badge_for, entry_semester, event_goal, member_badge, member_goal
from .services import missions_attended, record_activity

NOW = timezone.now()
MONTH = timedelta(days=30.44)


class EntrySemesterTests(SimpleTestCase):
    def test_uses_picked_semester_capped_at_8(self):
        self.assertEqual(entry_semester(3), 3)
        self.assertEqual(entry_semester(8), 8)
        self.assertEqual(entry_semester(12), 8)

    def test_falls_back_to_year_then_one(self):
        self.assertEqual(entry_semester(None, "1st year"), 1)
        self.assertEqual(entry_semester(None, "2nd year"), 3)
        self.assertEqual(entry_semester(None, "4th year"), 7)
        self.assertEqual(entry_semester(None, "5th year"), 8)
        self.assertEqual(entry_semester(None, "Postgraduate"), 1)
        self.assertEqual(entry_semester(None), 1)
        self.assertEqual(entry_semester(0), 1)


class BadgeForTests(SimpleTestCase):
    def test_new_member_starts_on_entry_semester_badge(self):
        b = badge_for(3, NOW, NOW)
        self.assertEqual((b["semester"], b["name"], b["pct"], b["monthsToNext"]), (3, "Sapling", 0, 6))
        self.assertEqual(b["next"], {"semester": 4, "name": "Pathfinder"})

    def test_moves_up_one_badge_every_six_months(self):
        self.assertEqual(badge_for(3, NOW - 5 * MONTH, NOW)["semester"], 3)
        self.assertEqual(badge_for(3, NOW - 6.01 * MONTH, NOW)["semester"], 4)
        self.assertEqual(badge_for(3, NOW - 12.5 * MONTH, NOW)["semester"], 5)

    def test_progress_inside_a_badge(self):
        b = badge_for(1, NOW - 3 * MONTH, NOW)
        self.assertEqual((b["semester"], b["pct"], b["monthsToNext"]), (1, 50, 3))

    def test_capped_at_badge_8_with_no_next(self):
        b = badge_for(7, NOW - 60 * MONTH, NOW)
        self.assertEqual((b["semester"], b["name"], b["next"], b["pct"], b["monthsToNext"]), (8, "JAAGO Legend", None, 100, 0))

    def test_future_join_date_counts_as_zero_months(self):
        self.assertEqual(badge_for(2, NOW + 10 * MONTH, NOW)["semester"], 2)

    def test_all_eight_badge_names(self):
        names = [badge_for(s, NOW, NOW)["name"] for s in range(1, 9)]
        self.assertEqual(names, ["Seedling", "Sprout", "Sapling", "Pathfinder", "Torchbearer", "Changemaker", "Mentor", "JAAGO Legend"])

    def test_missing_semester_means_badge_one(self):
        self.assertEqual(badge_for(None, NOW, NOW)["name"], "Seedling")


class EventGoalTests(SimpleTestCase):
    def test_example_from_the_readme(self):
        # joins in semester 3: goal 7.5 shown as 8, 3 events = 40%
        self.assertEqual(event_goal(3, 3), {"goal": 8, "attended": 3, "pct": 40, "left": 5})

    def test_capped_at_100_percent_and_never_negative_left(self):
        g = event_goal(1, 10)
        self.assertEqual((g["pct"], g["left"]), (100, 0))

    def test_zero_attended_and_semester_floor(self):
        self.assertEqual(event_goal(0, 0), {"goal": 3, "attended": 0, "pct": 0, "left": 3})  # max(1, sem) -> 2.5 -> 3

    def test_goal_grows_with_semester(self):
        self.assertEqual([event_goal(s, 0)["goal"] for s in (1, 2, 4, 8)], [3, 5, 10, 20])


class MemberBadgeTests(TestCase):
    def test_member_badge_uses_profile_fields(self):
        m = make_member(semester=3, joined_at=NOW - 7 * MONTH)
        self.assertEqual(member_badge(m, NOW)["name"], "Pathfinder")

    def test_goal_counts_verified_missions_and_events_only(self):
        m = make_member(semester=3, joined_at=NOW)
        admin = make_admin()
        e1 = make_event(title="Drive", status="LIVE")
        record_activity(m, "event", source="qr", event=e1, verified_by=admin)   # verified event
        record_activity(m, "mission", hours=2, status="VERIFIED", verified_by=admin)  # verified mission
        record_activity(m, "mission", hours=2)                                   # pending: not counted
        record_activity(m, "donation", status="VERIFIED", verified_by=admin)     # donation: not an event
        self.assertEqual(missions_attended(m), 2)
        self.assertEqual(member_goal(m, NOW), {"goal": 8, "attended": 2, "pct": 27, "left": 6})
