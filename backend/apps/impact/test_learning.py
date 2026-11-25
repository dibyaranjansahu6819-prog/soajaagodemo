from datetime import date, timedelta
from unittest import mock

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member

from . import learning as L
from .game_board import complete_game
from .models import GameCompletion, LearningProgress

URL = "/api/v1/member/learning/"
TODAY = timezone.localdate()
iso = lambda d: d.isoformat()  # noqa: E731


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha, self.bikram = make_member("Asha"), make_member("Bikram")
        self.c, self.cb = client_for(self.asha.user), client_for(self.bikram.user)

    def save(self, data, version=None, client=None):
        if version is None:
            version = (client or self.c).get(URL).json()["version"]
        return (client or self.c).put(URL, {"data": data, "version": version}, format="json")

    def get(self, client=None):
        return (client or self.c).get(URL).json()


class ReadingTests(Base):
    def test_a_new_member_gets_empty_defaults(self):
        d = self.get()
        self.assertEqual(d["version"], 0)
        self.assertEqual(d["data"]["sprintBest"], 0)
        self.assertEqual((d["data"]["skillBitesRead"], d["data"]["manualsRead"], d["data"]["manualsTime"], d["data"]["learningPaths"]), ([], [], {}, {}))
        self.assertEqual(d["data"]["matrix"], {"cleared": [], "points": 0, "daily": {}, "bestTime": {}})
        self.assertEqual(d["data"]["plays"], {"date": None, "plays": {}})
        self.assertEqual(set(d["data"]["streaks"]), set(L.SPOTS))
        self.assertEqual(d["streakLengths"], {s: 0 for s in L.SPOTS})
        self.assertEqual(d["todayGames"], [])

    def test_members_only_and_private(self):
        self.save({"sprintBest": 12})
        self.assertEqual(self.get(self.cb)["data"]["sprintBest"], 0)
        for who in (client_for(make_admin()), client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)), APIClient()):
            self.assertIn(who.get(URL).status_code, (401, 403))
            self.assertIn(who.put(URL, {"data": {}, "version": 0}, format="json").status_code, (401, 403))


class SavingTests(Base):
    FULL = {
        "sprintBest": 14, "skillBitesRead": ["sb1", "sb2"], "manualsRead": ["m1"], "manualsTime": {"m1": 420},
        "learningPaths": {"lp1": [0, 1, 2]},
        "matrix": {"cleared": [1, 2], "points": 90, "daily": {iso(TODAY): [1]}, "bestTime": {"1": 31.5, "2": 40}},
        "plays": {"date": iso(TODAY), "plays": {"sprint": 1, "memory": 2}},
    }

    def test_everything_the_learn_tab_keeps_round_trips(self):
        r = self.save(self.FULL)
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertEqual(d["version"], 1)
        for key, value in self.FULL.items():
            self.assertEqual(d["data"][key], value, key)
        self.assertEqual(self.get()["data"]["matrix"]["bestTime"], {"1": 31.5, "2": 40})

    def test_keys_you_send_replace_only_those_keys(self):
        self.save(self.FULL)
        r = self.save({"sprintBest": 20}, version=1)
        self.assertEqual((r.json()["version"], r.json()["data"]["sprintBest"], r.json()["data"]["skillBitesRead"], r.json()["data"]["matrix"]["points"]), (2, 20, ["sb1", "sb2"], 90))

    def test_a_list_replaces_the_old_list_it_is_not_appended(self):
        self.save({"skillBitesRead": ["sb1", "sb2", "sb3"]})
        self.assertEqual(self.save({"skillBitesRead": ["sb1"]}, version=1).json()["data"]["skillBitesRead"], ["sb1"])

    def test_duplicates_are_dropped_and_lessons_sorted(self):
        d = self.save({"skillBitesRead": ["a", "b", "a"], "learningPaths": {"lp1": [3, 1, 3, 2]}, "matrix": {"cleared": [3, 1, 3]}}).json()["data"]
        self.assertEqual((d["skillBitesRead"], d["learningPaths"]["lp1"], d["matrix"]["cleared"]), (["a", "b"], [1, 2, 3], [1, 3]))

    def test_the_matrix_fills_in_what_you_leave_out(self):
        d = self.save({"matrix": {"cleared": [1]}}).json()["data"]
        self.assertEqual(d["matrix"], {"cleared": [1], "points": 0, "daily": {}, "bestTime": {}})

    def test_an_empty_save_is_fine_and_still_counts_as_a_save(self):
        self.assertEqual(self.save({}).json()["version"], 1)


class ConflictTests(Base):
    def test_a_stale_version_is_refused_with_the_current_progress(self):
        self.save({"sprintBest": 10})                                # device A: version 1
        r = self.save({"sprintBest": 99}, version=0)                  # device B still thinks it is 0
        self.assertEqual((r.status_code, r.json()["error"]), (409, "This progress was saved from another device. Merge and save again."))
        self.assertEqual((r.json()["current"]["version"], r.json()["current"]["data"]["sprintBest"]), (1, 10))
        self.assertEqual(self.get()["data"]["sprintBest"], 10)       # nothing was overwritten

    def test_a_future_version_is_refused_too(self):
        self.save({"sprintBest": 10})
        self.assertEqual(self.save({"sprintBest": 5}, version=7).status_code, 409)

    def test_the_first_save_must_say_version_zero(self):
        self.assertEqual(self.save({"sprintBest": 5}, version=3).status_code, 409)
        self.assertEqual(LearningProgress.objects.count(), 0)

    def test_after_merging_the_new_version_works(self):
        self.save({"sprintBest": 10})
        cur = self.save({"sprintBest": 99}, version=0).json()["current"]
        r = self.save({"sprintBest": max(99, cur["data"]["sprintBest"])}, version=cur["version"])
        self.assertEqual((r.status_code, r.json()["version"], r.json()["data"]["sprintBest"]), (200, 2, 99))

    def test_two_saves_racing_for_the_first_row_only_one_wins(self):
        LearningProgress.objects.create(member=self.asha, data={}, version=1)  # another device got in between the read and the write
        with mock.patch("apps.impact.learning.LearningProgress.objects.filter") as f:
            f.return_value.first.return_value = None
            with self.assertRaises(L.Conflict):
                L.save_progress(self.asha, {"sprintBest": 1}, 0)

    def test_the_database_keeps_one_row_per_member(self):
        self.save({})
        with self.assertRaises(IntegrityError), transaction.atomic():
            LearningProgress.objects.create(member=self.asha, data={}, version=1)

    def test_bad_versions(self):
        for v in (-1, "1", None, 1.5, True, [1]):
            r = self.c.put(URL, {"data": {}, "version": v}, format="json")
            self.assertEqual(r.status_code, 400, v)
        self.assertEqual(self.c.put(URL, {"data": {}}, format="json").status_code, 400)
        self.assertEqual(self.c.put(URL, {"version": 0}, format="json").status_code, 400)


class ValidationTests(Base):
    def bad(self, data):
        r = self.save(data, version=0)
        self.assertEqual(r.status_code, 400, data)
        self.assertEqual(LearningProgress.objects.count(), 0)  # nothing partial was saved

    def test_the_body_must_be_an_object_of_known_fields(self):
        for data in ([], "text", 5, None, {"points": 5}, {"score": 100}, {"sprintBest": 1, "extra": 1}):
            self.bad(data)

    def test_sprint_best(self):
        for v in (-1, 301, 1.5, "12", True, None):
            self.bad({"sprintBest": v})
        self.assertEqual(self.save({"sprintBest": 300}).status_code, 200)

    def test_lists_of_ids(self):
        for key in ("skillBitesRead", "manualsRead"):
            for v in ("sb1", {"a": 1}, [1], ["bad id"], ["x" * 21], ["<b>"], [""], [None], ["a"] * 0 + [f"i{n}" for n in range(101)]):
                self.bad({key: v})
        self.assertEqual(self.save({"skillBitesRead": [f"i{n}" for n in range(100)]}).status_code, 200)

    def test_reading_time(self):
        for v in ({"m1": -1}, {"m1": 7 * 86400 + 1}, {"m1": 1.5}, {"m1": True}, {"bad id": 5}, [], {f"m{n}": 1 for n in range(101)}):
            self.bad({"manualsTime": v})
        self.assertEqual(self.save({"manualsTime": {"m1": 7 * 86400}}).status_code, 200)

    def test_learning_paths(self):
        for v in ({"lp1": "x"}, {"lp1": [-1]}, {"lp1": [50]}, {"lp1": [1.5]}, {"lp1": list(range(51))}, {"bad id": [1]}, {f"p{n}": [] for n in range(21)}, []):
            self.bad({"learningPaths": v})
        self.assertEqual(self.save({"learningPaths": {"lp1": list(range(50))}}).status_code, 200)

    def test_the_matrix(self):
        d = iso(TODAY)
        for v in ([], {"unknown": 1}, {"cleared": [0]}, {"cleared": [101]}, {"cleared": "x"}, {"cleared": list(range(1, 102))}, {"points": -1}, {"points": 1_000_001},
                  {"points": True}, {"daily": {"yesterday": [1]}}, {"daily": {d: "x"}}, {"daily": {d: [0]}}, {"daily": {iso(TODAY + timedelta(days=5)): [1]}},
                  {"daily": {iso(TODAY - timedelta(days=n)): [1] for n in range(15)}}, {"bestTime": {"x": 5}}, {"bestTime": {"0": 5}}, {"bestTime": {"101": 5}},
                  {"bestTime": {"1": 0}}, {"bestTime": {"1": 4000}}, {"bestTime": {"1": "fast"}}, {"bestTime": {"1": True}}):
            self.bad({"matrix": v})
        self.assertEqual(self.save({"matrix": {"points": 1_000_000, "bestTime": {"100": 3600}}}).status_code, 200)

    def test_dates_must_be_real_and_not_in_the_future(self):
        for day in ("2026-13-01", "2026-02-30", "11/19/2026", "2026-1-5", "", None, 5, iso(TODAY + timedelta(days=2)), "٢٠٢٦-١١-١٩"):
            self.bad({"streaks": {"learn": [day]}})
            self.bad({"plays": {"date": day, "plays": {}}} if day is not None else {"plays": {"date": 5}})
        self.assertEqual(self.save({"streaks": {"learn": [iso(TODAY + timedelta(days=1))]}}).status_code, 200)  # a clock a day ahead is tolerated

    def test_streaks(self):
        for v in ({"gym": [iso(TODAY)]}, {"learn": "x"}, {"learn": [iso(TODAY - timedelta(days=n)) for n in range(61)]}, []):
            self.bad({"streaks": v})
        d = self.save({"streaks": {"learn": [iso(TODAY - timedelta(days=n)) for n in range(60)]}}).json()
        self.assertEqual(len(d["data"]["streaks"]["learn"]), 60)

    def test_plays(self):
        for v in ({"plays": {"sprint": -1}}, {"plays": {"sprint": 51}}, {"plays": {"bad id": 1}}, {"extra": 1}, {"plays": {f"g{n}": 1 for n in range(11)}}, [], {"plays": []}):
            self.bad({"plays": v})
        self.assertEqual(self.save({"plays": {"date": None, "plays": {}}}).status_code, 200)

    def test_the_whole_document_has_a_size_limit(self):
        with mock.patch("apps.impact.learning.MAX_BYTES", 200):
            r = self.save({"manualsRead": [f"manual{n:02d}" for n in range(40)]}, version=0)
        self.assertEqual((r.status_code, r.json()["error"]), (400, "That is more progress than can be saved."))
        self.assertEqual(LearningProgress.objects.count(), 0)

    def test_saving_is_rate_limited(self):
        codes = [self.c.put(URL, {"data": {}, "version": "x"}, format="json").status_code for _ in range(62)]
        self.assertIn(429, codes[60:])


class StreakTests(Base):
    def days(self, *back):
        return [iso(TODAY - timedelta(days=n)) for n in back]

    def test_the_four_games_streaks_come_from_the_servers_own_completions(self):
        for n in (0, 1, 2):
            complete_game(self.asha, "quiz", TODAY - timedelta(days=n))
        complete_game(self.asha, "riddle", TODAY)
        d = self.get()
        self.assertEqual(d["data"]["streaks"]["quiz"], self.days(0, 1, 2))
        self.assertEqual((d["streakLengths"]["quiz"], d["streakLengths"]["riddle"], d["streakLengths"]["sprint"]), (3, 1, 0))
        self.assertEqual(d["todayGames"], ["quiz", "riddle"])

    def test_a_streak_the_client_claims_for_a_game_is_ignored(self):
        d = self.save({"streaks": {"quiz": self.days(0, 1, 2, 3, 4, 5), "sprint": self.days(0)}}).json()
        self.assertEqual((d["data"]["streaks"]["quiz"], d["streakLengths"]["quiz"], d["streakLengths"]["sprint"]), ([], 0, 0))
        self.assertNotIn("quiz", LearningProgress.objects.get().data.get("streaks", {}))  # not even stored

    def test_the_other_three_streaks_are_the_clients(self):
        d = self.save({"streaks": {"learn": self.days(0, 1), "library": self.days(1), "act": []}}).json()
        self.assertEqual((d["streakLengths"]["learn"], d["streakLengths"]["library"], d["streakLengths"]["act"]), (2, 1, 0))
        self.assertEqual(d["data"]["streaks"]["learn"], self.days(0, 1))  # newest first, de-duplicated

    def test_a_game_streak_follows_the_member_across_a_client_save(self):
        complete_game(self.asha, "memory", TODAY)
        self.save({"streaks": {"learn": self.days(0)}})
        d = self.get()
        self.assertEqual((d["data"]["streaks"]["memory"], d["data"]["streaks"]["learn"]), (self.days(0), self.days(0)))

    def test_streak_length_rules(self):
        s = lambda *back: L.streak_length({iso(TODAY - timedelta(days=n)) for n in back}, TODAY)  # noqa: E731
        self.assertEqual(s(), 0)
        self.assertEqual(s(0), 1)
        self.assertEqual(s(0, 1, 2, 3), 4)
        self.assertEqual(s(1, 2), 2)          # not played yet today: the streak survives until tonight
        self.assertEqual(s(2, 3, 4), 0)       # missed yesterday: gone
        self.assertEqual(s(0, 1, 3, 4), 2)    # a gap ends it
        self.assertEqual(s(0, 2, 3), 1)

    def test_only_the_last_sixty_days_are_looked_at(self):
        GameCompletion.objects.create(member=self.asha, game="quiz", day=TODAY - timedelta(days=80))
        self.assertEqual(self.get()["data"]["streaks"]["quiz"], [])

    def test_other_members_games_never_count(self):
        complete_game(self.bikram, "quiz", TODAY)
        self.assertEqual(self.get()["data"]["streaks"]["quiz"], [])


class NothingHereEarnsAnythingTests(Base):
    def test_saving_huge_numbers_changes_no_ranking_score_or_badge(self):
        before_board = self.c.get("/api/v1/game-board/").json()
        before_impact = self.c.get("/api/v1/member/impact/").json()
        self.save({"sprintBest": 300, "matrix": {"points": 1_000_000, "cleared": list(range(1, 101))}, "skillBitesRead": ["sb1"],
                   "streaks": {"quiz": [iso(TODAY)], "learn": [iso(TODAY)]}})
        after_board = self.c.get("/api/v1/game-board/").json()
        self.assertEqual((after_board["me"]["value"], after_board["todayGames"]), (before_board["me"]["value"], before_board["todayGames"]))
        after_impact = self.c.get("/api/v1/member/impact/").json()
        self.assertEqual((after_impact["stats"], after_impact["badge"], after_impact["goal"]), (before_impact["stats"], before_impact["badge"], before_impact["goal"]))
        self.assertEqual(GameCompletion.objects.count(), 0)

    def test_the_server_never_adds_a_game_completion_from_this_document(self):
        self.save({"plays": {"date": iso(TODAY), "plays": {"quiz": 5}}})
        self.assertEqual(self.get()["todayGames"], [])
