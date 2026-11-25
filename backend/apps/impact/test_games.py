from datetime import date, timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member

from .game_board import GAMES, UnknownGame, board_for, complete_game, games_done, week_start
from .models import GameCompletion, WeeklyGamePoints

TODAY = timezone.localdate()
MONDAY = week_start(TODAY)


def score(member, games, day=None):
    """Give `member` points by completing `games` (a number from 0 to 4) on `day`."""
    for g in GAMES[:games]:
        complete_game(member, g, day or TODAY)


class CompleteGameTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.m = make_member("Asha")
        self.c = client_for(self.m.user)

    def post(self, game):
        return self.c.post("/api/v1/game-complete/", {"game": game}, format="json")

    def test_first_finish_counts_ten_points(self):
        r = self.post("quiz")
        self.assertEqual(r.status_code, 201)
        self.assertEqual((r.json()["counted"], r.json()["points"], r.json()["todayGames"]), (True, 10, ["quiz"]))
        self.assertEqual(WeeklyGamePoints.objects.get().points, 10)

    def test_replay_the_same_day_adds_nothing(self):
        self.post("sprint")
        r = self.post("sprint")
        self.assertEqual((r.status_code, r.json()["counted"], r.json()["points"]), (200, False, 0))
        self.assertEqual(WeeklyGamePoints.objects.get().points, 10)
        self.assertEqual(GameCompletion.objects.count(), 1)

    def test_all_four_games_cap_at_forty_a_day(self):
        for g in GAMES * 3:  # replay everything three times
            self.post(g)
        self.assertEqual(WeeklyGamePoints.objects.get().points, 40)
        self.assertEqual(self.post("quiz").json()["todayGames"], GAMES)

    def test_other_games_do_not_count(self):
        for g in ("skill-bites", "library", "take-action", "", "QUIZ"):
            self.assertEqual(self.post(g).status_code, 400, g)
        self.assertEqual(self.c.post("/api/v1/game-complete/", {}, format="json").status_code, 400)
        self.assertFalse(WeeklyGamePoints.objects.exists())

    def test_same_game_counts_again_on_a_new_day(self):
        self.assertTrue(complete_game(self.m, "quiz", MONDAY)["counted"])
        self.assertFalse(complete_game(self.m, "quiz", MONDAY)["counted"])
        self.assertTrue(complete_game(self.m, "quiz", MONDAY + timedelta(days=1))["counted"])
        self.assertEqual(WeeklyGamePoints.objects.get().points, 20)

    def test_database_blocks_a_duplicate_even_if_code_races(self):
        GameCompletion.objects.create(member=self.m, game="quiz", day=TODAY)
        with self.assertRaises(IntegrityError), transaction.atomic():
            GameCompletion.objects.create(member=self.m, game="quiz", day=TODAY)

    def test_unknown_game_raises_in_service(self):
        with self.assertRaises(UnknownGame):
            complete_game(self.m, "chess")

    def test_weeks_run_monday_to_sunday(self):
        sunday, next_monday = MONDAY + timedelta(days=6), MONDAY + timedelta(days=7)
        complete_game(self.m, "quiz", MONDAY)
        complete_game(self.m, "riddle", sunday)
        complete_game(self.m, "sprint", next_monday)
        weeks = {w.week_start: w.points for w in WeeklyGamePoints.objects.all()}
        self.assertEqual(weeks, {MONDAY: 20, MONDAY + timedelta(days=7): 10})

    def test_only_members_may_call(self):
        for u in (make_admin(), make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)):
            self.assertEqual(client_for(u).post("/api/v1/game-complete/", {"game": "quiz"}, format="json").status_code, 403)
            self.assertEqual(client_for(u).get("/api/v1/game-board/").status_code, 403)

    def test_games_done_lists_in_board_order(self):
        complete_game(self.m, "memory", TODAY)
        complete_game(self.m, "quiz", TODAY)
        self.assertEqual(games_done(self.m, TODAY), ["quiz", "memory"])


class BoardTests(ApiTestCase):
    """Six members: A 40 pts, B 30, C 30 (ties B, lower id first), D 20, E 10, F none."""

    def setUp(self):
        super().setUp()
        names = ["Asha", "Bikram", "Chitra", "Deepak", "Esha", "Farid"]
        self.m = {n[0]: make_member(n, college="SOA ITER" if n == "Asha" else "") for n in names}
        for letter, games in zip("ABCDE", (4, 3, 3, 2, 1)):
            score(self.m[letter], games)

    def board(self, who, run="this-week"):
        return client_for(self.m[who].user).get(f"/api/v1/game-board/?run={run}").json()

    def test_podium_is_top_three_with_ties_by_member_id(self):
        b = self.board("A")
        self.assertEqual([(r["rank"], r["name"], r["value"]) for r in b["podium"]],
                         [(1, "Asha", 40), (2, "Bikram", 30), (3, "Chitra", 30)])

    def test_member_on_podium(self):
        b = self.board("A")
        self.assertEqual((b["me"]["rank"], b["me"]["onPodium"], b["me"]["behindThird"]), (1, True, None))
        self.assertTrue(b["podium"][0]["isMe"])
        self.assertEqual([r["rank"] for r in b["around"]], [4, 5])  # podium members see the next two

    def test_rank_four_sees_themself_and_the_one_below(self):
        b = self.board("D")
        self.assertEqual([(r["rank"], r["name"], r["isMe"]) for r in b["around"]], [(4, "Deepak", True), (5, "Esha", False)])
        self.assertEqual((b["me"]["rank"], b["me"]["behindThird"], b["totalRanked"]), (4, 10, 5))

    def test_rank_five_sees_one_above(self):
        b = self.board("E")
        self.assertEqual([(r["rank"], r["name"]) for r in b["around"]], [(4, "Deepak"), (5, "Esha")])
        self.assertEqual(b["me"]["behindThird"], 20)

    def test_member_with_no_points_is_ranked_last(self):
        b = self.board("F")
        self.assertEqual((b["me"]["rank"], b["me"]["value"], b["totalRanked"], b["me"]["onPodium"]), (6, 0, 6, False))
        self.assertEqual([(r["rank"], r["name"], r["value"]) for r in b["around"]], [(5, "Esha", 10), (6, "Farid", 0)])
        self.assertEqual(b["me"]["behindThird"], 30)

    def test_last_week_is_separate(self):
        score(self.m["F"], 2, TODAY - timedelta(days=7))
        last = self.board("F", "last-week")
        self.assertEqual((last["podium"][0]["name"], last["me"]["rank"], last["me"]["value"]), ("Farid", 1, 20))
        self.assertEqual(last["fromDate"], (MONDAY - timedelta(days=7)).isoformat())
        self.assertEqual(self.board("F")["me"]["value"], 0)  # this week is unchanged

    def test_dates_and_shape(self):
        b = self.board("A")
        self.assertEqual((b["fromDate"], b["toDate"]), (MONDAY.isoformat(), (MONDAY + timedelta(days=6)).isoformat()))
        self.assertEqual((b["run"], b["pointsPerGame"], b["games"]), ("this-week", 10, GAMES))
        self.assertEqual(b["todayGames"], GAMES[:4])
        self.assertEqual(set(b["podium"][0]), {"rank", "name", "byline", "avatar", "value", "isMe"})

    def test_byline_is_college_else_member_type(self):
        b = self.board("A")
        self.assertEqual(b["podium"][0]["byline"], "SOA ITER")
        self.assertEqual(b["podium"][1]["byline"], "Student")

    def test_nothing_private_is_exposed(self):
        text = str(self.board("A"))
        for m in self.m.values():
            self.assertNotIn(m.jaago_id, text)
        self.assertNotIn("reg_no", text)
        self.assertNotIn("mobile", text)

    def test_empty_board(self):
        WeeklyGamePoints.objects.all().delete()
        b = self.board("A")
        self.assertEqual((b["podium"], b["around"], b["me"]["rank"], b["totalRanked"]), ([], [], 1, 1))

    def test_bad_run_is_rejected(self):
        c = client_for(self.m["A"].user)
        self.assertEqual(c.get("/api/v1/game-board/?run=yesterday").status_code, 400)

    def test_ranks_stay_correct_after_more_points(self):
        score(self.m["F"], 4)  # Farid jumps to 40, ties Asha, behind by id
        b = self.board("F")
        self.assertEqual((b["me"]["rank"], b["podium"][1]["name"]), (2, "Farid"))

    def test_few_queries_whatever_the_size(self):
        with self.assertNumQueries(6):  # podium, total, my row, my rank, the member below, games today
            board_for(self.m["D"].user.member_profile)
