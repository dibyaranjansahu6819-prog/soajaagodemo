"""Learn & Act game leaderboard (task 3.4). Mirrors src/member/gameBoard.ts.

Rules (from the frontend):
* Only four games count: quiz, riddle, sprint (Math Sprint) and memory (Memory Match).
* Each is worth GAME_POINTS (10) for the FIRST finish of that game each day. Replays, extra sprints
  and extra Memory Match levels the same day add nothing, so the most anyone earns is 40 a day.
* Boards run Monday to Sunday (local time, Asia/Kolkata): this week and last week.
* The screen shows the top 3, you with the member just above and just below you, how far you are
  behind #3, and "#rank of N".

Scale: every completion bumps one counter row (member, week). Ranking is then an indexed lookup,
so a read costs a handful of cheap queries however many members there are.

Known limit: the server cannot see a game being played, so a client could claim a finish it did not
play. The damage is capped at the honest maximum (40 a day). Quiz and riddle answers can later be
checked server-side once the learning content (task 2.7) exists.
"""
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.utils import timezone

from apps.accounts.profiles import avatar_url

from .models import GameCompletion, WeeklyGamePoints

GAMES = ["quiz", "riddle", "sprint", "memory"]
GAME_POINTS = 10
RUNS = {"this-week": 0, "last-week": 1}
MEMBER_LABEL = {"student": "Student", "local": "Local resident", "volunteer": "Volunteer"}
ORDER = ("-points", "member_id")  # points high to low; ties go to the earlier member id


def week_start(day):
    """The Monday of the week containing `day`."""
    return day - timedelta(days=day.weekday())


class UnknownGame(ValueError):
    pass


def complete_game(member, game, day=None) -> dict:
    """Credit one game for today. Safe to call twice: the second call counts nothing."""
    if game not in GAMES:
        raise UnknownGame(game)
    day = day or timezone.localdate()
    with transaction.atomic():
        try:
            with transaction.atomic():  # savepoint, so a duplicate does not poison the outer transaction
                GameCompletion.objects.create(member=member, game=game, day=day)
        except IntegrityError:
            return {"counted": False, "points": 0}
        row, _ = WeeklyGamePoints.objects.get_or_create(member=member, week_start=week_start(day))
        WeeklyGamePoints.objects.filter(pk=row.pk).update(points=F("points") + GAME_POINTS)  # atomic add
    return {"counted": True, "points": GAME_POINTS}


def games_done(member, day=None) -> list:
    day = day or timezone.localdate()
    done = set(GameCompletion.objects.filter(member=member, day=day).values_list("game", flat=True))
    return [g for g in GAMES if g in done]


def _byline(m) -> str:
    return m.college or MEMBER_LABEL.get(m.member_type, "Member")


def _row(rank, m, value, me_id):
    return {"rank": rank, "name": m.name, "byline": _byline(m), "avatar": avatar_url(m), "value": value, "isMe": m.pk == me_id}


def _before(base, points, mid):
    """Rows ranked above (points, mid), nearest first."""
    return base.filter(Q(points__gt=points) | Q(points=points, member_id__lt=mid)).order_by("points", "-member_id")


def _after(base, points, mid):
    """Rows ranked below (points, mid), nearest first."""
    return base.filter(Q(points__lt=points) | Q(points=points, member_id__gt=mid)).order_by(*ORDER)


def board_for(member, run="this-week", today=None, now=None) -> dict:
    today = today or timezone.localdate()
    now = now or timezone.now()
    ws = week_start(today) - timedelta(days=7 * RUNS[run])
    base = WeeklyGamePoints.objects.filter(week_start=ws, points__gt=0).select_related("member")
    me_id = member.pk

    ranked = list(base.order_by(*ORDER)[:3])
    total = base.count()
    mine = base.filter(member=member).first()
    my_points = mine.points if mine else 0

    if mine:
        rank = base.filter(Q(points__gt=my_points) | Q(points=my_points, member_id__lt=me_id)).count() + 1
    else:
        rank = total + 1  # no points this week: ranked after everyone who has some

    # the rows under the podium: me with the member just above and below, or the next two on the board
    if rank <= 3:
        start = 4
        around = [_row(start + i, r.member, r.points, me_id) for i, r in enumerate(base.order_by(*ORDER)[3:5])]
    else:
        around = []
        if rank - 1 >= 4:  # the member above me, unless that is already on the podium
            above = (_before(base, my_points, me_id) if mine else base.order_by("points", "-member_id")).first()
            if above:
                around.append(_row(rank - 1, above.member, above.points, me_id))
        around.append(_row(rank, member, my_points, me_id))
        below = _after(base, my_points, me_id).first() if mine else None
        if below:
            around.append(_row(rank + 1, below.member, below.points, me_id))

    return {
        "run": run,
        "fromDate": ws.isoformat(),
        "toDate": (ws + timedelta(days=6)).isoformat(),
        "fetchedAt": int(now.timestamp() * 1000),
        "pointsPerGame": GAME_POINTS,
        "games": GAMES,
        "totalRanked": total if mine else total + 1,  # "You're #rank of N" counts you even with 0 points
        "podium": [_row(i + 1, r.member, r.points, me_id) for i, r in enumerate(ranked)],
        "around": around,
        "me": {
            "rank": rank, "value": my_points, "onPodium": rank <= 3 and bool(mine),
            "behindThird": max(0, ranked[2].points - my_points) if rank > 3 and len(ranked) == 3 else None,
        },
        "todayGames": games_done(member, today),
    }
