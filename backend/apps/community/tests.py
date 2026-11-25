from datetime import timedelta
from unittest import mock

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member

from .models import Poll, PollOption, PollVote

LIST, MINE = "/api/v1/community/polls/", "/api/v1/community/polls/my-votes/"
NEW, vote_url = "/api/v1/admin/polls/", lambda pk: f"/api/v1/community/polls/{pk}/vote/"  # noqa: E731


def make_poll(question="What should be JAAGO's next major event?", labels=("Plantation Drive", "Health Camp", "Book Drive"),
              live=True, ends_at=None, created_at=None):
    p = Poll.objects.create(question=question, is_live=live, ends_at=ends_at)
    tones = ["green", "pink", "blue", "yellow"]
    PollOption.objects.bulk_create([PollOption(poll=p, label=l, position=i, tone=tones[i % 4], emoji="🌱") for i, l in enumerate(labels)])
    if created_at:
        Poll.objects.filter(pk=p.pk).update(created_at=created_at)
    return p


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha, self.bikram = make_member("Asha"), make_member("Bikram")
        self.ca, self.cb = client_for(self.asha.user), client_for(self.bikram.user)
        self.admin_user = make_admin()
        self.admin = client_for(self.admin_user)
        self.poll = make_poll()
        self.o1, self.o2, self.o3 = self.poll.options.all()

    def vote(self, client, option, poll=None):
        return client.post(vote_url((poll or self.poll).pk), {"optionId": option.pk if hasattr(option, "pk") else option}, format="json")


class PublicListTests(Base):
    def test_anyone_can_read_polls_and_results(self):
        r = APIClient().get(LIST)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["count"], 1)

    def test_shape_matches_the_poll_card(self):
        p = APIClient().get(LIST).json()["results"][0]
        self.assertEqual((p["question"], p["setBy"], p["status"], p["endsAt"], p["totalVotes"]),
                         ("What should be JAAGO's next major event?", "Admin", "LIVE", None, 0))
        self.assertEqual(p["options"][0], {"id": self.o1.pk, "label": "Plantation Drive", "emoji": "🌱", "tone": "green", "votes": 0})
        self.assertEqual([o["tone"] for o in p["options"]], ["green", "pink", "blue"])
        self.assertNotIn("winnerOptionId", p)  # no crown while it is live

    def test_live_polls_come_first_then_newest(self):
        now = timezone.now()
        old_ended = make_poll("Old ended", live=False, created_at=now - timedelta(days=9))
        new_ended = make_poll("New ended", ends_at=now - timedelta(hours=1), created_at=now - timedelta(days=1))
        newer_live = make_poll("Newer live", created_at=now + timedelta(minutes=1))
        order = [p["id"] for p in APIClient().get(LIST).json()["results"]]
        self.assertEqual(order, [newer_live.pk, self.poll.pk, new_ended.pk, old_ended.pk])

    def test_a_poll_past_its_end_time_shows_as_ended(self):
        p = make_poll("Timed", ends_at=timezone.now() - timedelta(minutes=1))
        row = next(x for x in APIClient().get(LIST).json()["results"] if x["id"] == p.pk)
        self.assertEqual(row["status"], "ENDED")

    def test_ended_poll_names_the_winner_and_the_earlier_option_wins_a_tie(self):
        self.vote(self.ca, self.o2)
        self.vote(self.cb, self.o1)  # 1 each
        self.admin.post(f"{NEW}{self.poll.pk}/end/")
        p = APIClient().get(LIST).json()["results"][0]
        self.assertEqual((p["status"], p["winnerOptionId"]), ("ENDED", self.o1.pk))  # tie: first option

    def test_ended_poll_with_no_votes_has_no_winner(self):
        self.admin.post(f"{NEW}{self.poll.pk}/end/")
        self.assertNotIn("winnerOptionId", APIClient().get(LIST).json()["results"][0])

    def test_it_can_be_cached_and_carries_nobody_s_vote(self):
        self.vote(self.ca, self.o1)
        r = self.ca.get(LIST)
        self.assertIn("max-age=15", r["Cache-Control"])
        self.assertIn("public", r["Cache-Control"])
        self.assertNotIn("myVote", r.content.decode())
        self.assertEqual(r.json(), APIClient().get(LIST).json())  # same for a member and a visitor

    def test_pagination(self):
        for i in range(25):
            make_poll(f"Poll {i}")
        r = APIClient().get(LIST + "?limit=10").json()
        self.assertEqual((len(r["results"]), r["count"]), (10, 26))
        self.assertEqual(len(APIClient().get(LIST + "?limit=100000").json()["results"]), 26)  # capped at 50, only 26 exist

    def test_uses_few_queries(self):
        with self.assertNumQueries(3):  # count, polls, their options
            APIClient().get(LIST)


class VoteTests(Base):
    def test_a_member_votes_and_the_count_moves(self):
        r = self.vote(self.ca, self.o1)
        self.assertEqual(r.status_code, 201)
        body = r.json()
        self.assertEqual((body["myVote"], body["poll"]["totalVotes"], body["poll"]["options"][0]["votes"]), (self.o1.pk, 1, 1))
        self.assertEqual(PollVote.objects.get().member, self.asha)

    def test_one_vote_per_poll_and_it_cannot_be_changed(self):
        self.vote(self.ca, self.o1)
        for option in (self.o1, self.o2):
            r = self.vote(self.ca, option)
            self.assertEqual((r.status_code, r.json()["error"]), (409, "You have already voted in this poll."))
        self.assertEqual([o.votes for o in self.poll.options.all()], [1, 0, 0])
        self.assertEqual(PollVote.objects.count(), 1)

    def test_votes_from_many_members_add_up(self):
        for i in range(7):
            self.vote(client_for(make_member(f"M{i}").user), self.o1 if i < 5 else self.o3)
        p = APIClient().get(LIST).json()["results"][0]
        self.assertEqual(([o["votes"] for o in p["options"]], p["totalVotes"]), ([5, 0, 2], 7))

    def test_counters_always_match_the_vote_rows(self):
        for i in range(6):
            self.vote(client_for(make_member(f"M{i}").user), [self.o1, self.o2, self.o3][i % 3])
        for o in self.poll.options.all():
            self.assertEqual(o.votes, PollVote.objects.filter(option=o).count())

    def test_the_database_blocks_a_second_vote_even_if_the_code_races(self):
        PollVote.objects.create(poll=self.poll, option=self.o1, member=self.asha)
        with self.assertRaises(IntegrityError), transaction.atomic():
            PollVote.objects.create(poll=self.poll, option=self.o2, member=self.asha)

    def test_a_failed_duplicate_does_not_bump_the_counter(self):
        self.vote(self.ca, self.o1)
        self.vote(self.ca, self.o1)
        self.o1.refresh_from_db()
        self.assertEqual(self.o1.votes, 1)

    def test_ended_polls_refuse_votes(self):
        self.admin.post(f"{NEW}{self.poll.pk}/end/")
        self.assertEqual(self.vote(self.ca, self.o1).status_code, 409)
        timed = make_poll("Timed", ends_at=timezone.now() + timedelta(minutes=1))
        opt = timed.options.first()
        Poll.objects.filter(pk=timed.pk).update(ends_at=timezone.now() - timedelta(seconds=1))  # time passes
        self.assertEqual(self.vote(self.ca, opt, timed).status_code, 409)
        self.assertEqual(PollVote.objects.count(), 0)

    def test_the_option_must_belong_to_this_poll(self):
        other = make_poll("Other poll")
        foreign = other.options.first()
        self.assertEqual(self.vote(self.ca, foreign).status_code, 400)
        self.assertEqual(self.vote(self.ca, 99999).status_code, 400)
        self.assertEqual(self.vote(self.ca, "abc").status_code, 400)
        self.assertEqual(self.vote(self.ca, 0).status_code, 400)
        self.assertEqual(self.ca.post(vote_url(self.poll.pk), {}, format="json").status_code, 400)
        self.assertEqual(PollVote.objects.count(), 0)

    def test_unknown_poll(self):
        self.assertEqual(self.ca.post(vote_url(99999), {"optionId": 1}, format="json").status_code, 404)

    def test_voting_needs_a_signed_in_member(self):
        local = client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS))
        for c in (self.admin, local):
            self.assertEqual(self.vote(c, self.o1).status_code, 403)
        self.assertIn(self.vote(APIClient(), self.o1).status_code, (401, 403))
        self.assertEqual(PollVote.objects.count(), 0)

    def test_voting_is_rate_limited(self):
        codes = [self.ca.post(vote_url(self.poll.pk), {"optionId": "x"}, format="json").status_code for _ in range(62)]
        self.assertIn(429, codes[60:])


class MyVotesTests(Base):
    def test_returns_my_votes_by_poll(self):
        second = make_poll("Second")
        self.vote(self.ca, self.o2)
        self.vote(self.ca, second.options.first(), second)
        self.assertEqual(self.ca.get(MINE).json(), {"votes": {str(self.poll.pk): self.o2.pk, str(second.pk): second.options.first().pk}})

    def test_nobody_sees_anyone_elses_votes(self):
        self.vote(self.ca, self.o1)
        self.assertEqual(self.cb.get(MINE).json(), {"votes": {}})

    def test_the_live_poll_alert_can_be_worked_out(self):
        """Frontend rule: a LIVE poll whose id is not in `votes` -> blink."""
        polls = APIClient().get(LIST).json()["results"]
        unvoted = lambda votes: any(p["status"] == "LIVE" and str(p["id"]) not in votes for p in polls)  # noqa: E731
        self.assertTrue(unvoted(self.ca.get(MINE).json()["votes"]))
        self.vote(self.ca, self.o1)
        self.assertFalse(unvoted(self.ca.get(MINE).json()["votes"]))

    def test_members_only(self):
        self.assertEqual(self.admin.get(MINE).status_code, 403)
        self.assertIn(APIClient().get(MINE).status_code, (401, 403))


class CreateTests(Base):
    BODY = {"question": "Best time slot for weekend teaching missions?",
            "options": [{"label": "Saturday 8–10 AM", "emoji": "🌅"}, {"label": "Saturday 4–6 PM"}, {"label": "Sunday 9–11 AM", "tone": "blue"}]}

    def create(self, client=None, **over):
        return (client or self.admin).post(NEW, {**self.BODY, **over}, format="json")

    def test_main_admin_creates_a_live_poll(self):
        r = self.create()
        self.assertEqual(r.status_code, 201)
        p = r.json()
        self.assertEqual((p["status"], p["setBy"], p["totalVotes"], p["endsAt"]), ("LIVE", "Admin", 0, None))
        self.assertEqual([(o["label"], o["emoji"], o["tone"], o["votes"]) for o in p["options"]],
                         [("Saturday 8–10 AM", "🌅", "green", 0), ("Saturday 4–6 PM", "", "pink", 0), ("Sunday 9–11 AM", "", "blue", 0)])
        self.assertEqual(Poll.objects.get(pk=p["id"]).created_by, self.admin_user)

    def test_end_time(self):
        when = (timezone.now() + timedelta(days=2)).isoformat()
        self.assertEqual(self.create(endsAt=when).json()["endsAt"][:10], when[:10])
        for bad in ((timezone.now() + timedelta(minutes=1)).isoformat(), (timezone.now() - timedelta(days=1)).isoformat(),
                    (timezone.now() + timedelta(days=400)).isoformat(), "tomorrow"):
            self.assertEqual(self.create(endsAt=bad).status_code, 400, bad)

    def test_validation(self):
        two = [{"label": "a"}, {"label": "b"}]
        bad = [
            dict(question=""), dict(question="Hi"), dict(question="x" * 201), dict(question="<b>Bold?</b> yes"),
            dict(options=[{"label": "only one"}]), dict(options=[{"label": str(i)} for i in range(7)]), dict(options=[]),
            dict(options=two + [{"label": "A"}]),  # duplicate label, any case
            dict(options=[{"label": "a"}, {"label": ""}]), dict(options=[{"label": "x" * 61}, {"label": "b"}]),
            dict(options=[{"label": "<script>"}, {"label": "b"}]), dict(options=[{"label": "a", "tone": "red"}, {"label": "b"}]),
            dict(options=[{"label": "a", "emoji": "x" * 9}, {"label": "b"}]), dict(options=["a", "b"]),
        ]
        for kw in bad:
            self.assertEqual(self.create(**kw).status_code, 400, kw)
        self.assertEqual(Poll.objects.count(), 1)  # only the one made in setUp

    def test_only_the_main_admin_may_create(self):
        for c in (self.ca, client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)),
                  client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)), APIClient()):
            self.assertIn(self.create(client=c).status_code, (401, 403))
        self.assertEqual(Poll.objects.count(), 1)

    def test_creating_is_audited(self):
        with mock.patch("apps.community.services.audit") as audit:
            pk = self.create().json()["id"]
        audit.assert_called_once_with(self.admin_user, "poll.create", f"poll={pk}")


class EndTests(Base):
    def test_ending_stops_votes_and_keeps_results(self):
        self.vote(self.ca, self.o1)
        r = self.admin.post(f"{NEW}{self.poll.pk}/end/")
        self.assertEqual((r.status_code, r.json()["status"], r.json()["totalVotes"]), (200, "ENDED", 1))
        self.assertEqual(self.vote(self.cb, self.o1).status_code, 409)

    def test_ending_twice_and_unknown_polls(self):
        self.admin.post(f"{NEW}{self.poll.pk}/end/")
        self.assertEqual(self.admin.post(f"{NEW}{self.poll.pk}/end/").status_code, 409)
        self.assertEqual(self.admin.post(f"{NEW}99999/end/").status_code, 404)

    def test_only_the_main_admin_may_end_and_it_is_audited(self):
        for c in (self.ca, client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)), APIClient()):
            self.assertIn(c.post(f"{NEW}{self.poll.pk}/end/").status_code, (401, 403))
        self.poll.refresh_from_db()
        self.assertTrue(self.poll.is_live)
        with mock.patch("apps.community.services.audit") as audit:
            self.admin.post(f"{NEW}{self.poll.pk}/end/")
        audit.assert_called_once_with(self.admin_user, "poll.end", f"poll={self.poll.pk}")
