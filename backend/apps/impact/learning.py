"""Learning progress (task 3.12). Mirrors the localStorage keys of the Learn tab:

    jaago_sprint_best   -> sprintBest        jaago_skillbites_read -> skillBitesRead
    jaago_manuals_read  -> manualsRead       jaago_manuals_time    -> manualsTime
    jaago_learning_paths-> learningPaths     jaago_matrix          -> matrix
    jaago_learn_streaks -> streaks           jaago_game_plays      -> plays

The streaks for the four games (quiz, riddle, sprint, memory) are NOT taken from the client: they are worked out from
the server's own game completions, the same rows the leaderboard uses. Only the Learn, Library and Take-action streaks
are stored from the client. "Done today" ticks on the tiles are simply "today is in that streak".
"""
import copy
import json
import re
from datetime import date, timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from .game_board import GAMES, games_done
from .models import GameCompletion, LearningProgress

GAME_SPOTS = tuple(GAMES)
CLIENT_SPOTS = ("learn", "library", "act")
SPOTS = GAME_SPOTS + CLIENT_SPOTS
MAX_BYTES = 16 * 1024
MAX_STREAK_DAYS = 60
MAX_LEVELS = 100
ID = re.compile(r"^[A-Za-z0-9_-]{1,20}$", re.ASCII)
DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$", re.ASCII)

DEFAULTS = {
    "sprintBest": 0, "skillBitesRead": [], "manualsRead": [], "manualsTime": {}, "learningPaths": {},
    "matrix": {"cleared": [], "points": 0, "daily": {}, "bestTime": {}}, "streaks": {}, "plays": {"date": None, "plays": {}},
}


class LearningError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


# ----------------------------------------------------------------------------- checking the document

def _int(v, lo, hi, what):
    if type(v) is not int or not lo <= v <= hi:  # a bool is an int in Python; it is not a count
        raise LearningError(f"{what} must be a whole number from {lo} to {hi}.")
    return v


def _num(v, lo, hi, what):
    if type(v) not in (int, float) or not lo <= v <= hi:
        raise LearningError(f"{what} must be a number from {lo} to {hi}.")
    return v


def _day(s, what, today):
    if not isinstance(s, str) or not DAY.match(s):
        raise LearningError(f"{what} must be a date like 2026-11-19.")
    try:
        d = date.fromisoformat(s)
    except ValueError:
        raise LearningError(f"{what} must be a real date.")
    if d > today + timedelta(days=1):
        raise LearningError(f"{what} cannot be in the future.")
    return s


def _id(x, what):
    if not isinstance(x, str) or not ID.match(x):
        raise LearningError(f"{what} has an invalid id.")
    return x


def _ids(v, what, limit=100):
    if not isinstance(v, list) or len(v) > limit:
        raise LearningError(f"{what} must be a list of at most {limit} ids.")
    out = []
    for x in v:
        if _id(x, what) not in out:
            out.append(x)
    return out


def _dict(v, what, limit):
    if not isinstance(v, dict) or len(v) > limit:
        raise LearningError(f"{what} must be an object with at most {limit} entries.")
    return v


def _levels(v, what):
    if not isinstance(v, list) or len(v) > MAX_LEVELS:
        raise LearningError(f"{what} must be a list of levels.")
    return sorted({_int(n, 1, MAX_LEVELS, "A level") for n in v})


def validate(doc, today=None) -> dict:
    """The cleaned version of the keys that were sent. Raises LearningError for anything off."""
    today = today or timezone.localdate()
    if not isinstance(doc, dict):
        raise LearningError("data must be an object.")
    unknown = set(doc) - set(DEFAULTS)
    if unknown:
        raise LearningError(f"Unknown field: {sorted(unknown)[0]}.")
    out = {}
    if "sprintBest" in doc:
        out["sprintBest"] = _int(doc["sprintBest"], 0, 300, "sprintBest")
    for key in ("skillBitesRead", "manualsRead"):
        if key in doc:
            out[key] = _ids(doc[key], key)
    if "manualsTime" in doc:
        t = _dict(doc["manualsTime"], "manualsTime", 100)
        out["manualsTime"] = {_id(k, "manualsTime"): _int(v, 0, 7 * 86400, "A manual's reading time") for k, v in t.items()}
    if "learningPaths" in doc:
        p = _dict(doc["learningPaths"], "learningPaths", 20)
        out["learningPaths"] = {}
        for k, lessons in p.items():
            if not isinstance(lessons, list) or len(lessons) > 50:
                raise LearningError("A learning path lists at most 50 lessons.")
            out["learningPaths"][_id(k, "learningPaths")] = sorted({_int(n, 0, 49, "A lesson number") for n in lessons})
    if "matrix" in doc:
        m = doc["matrix"]
        if not isinstance(m, dict) or set(m) - set(DEFAULTS["matrix"]):
            raise LearningError("matrix must be an object with cleared, points, daily and bestTime.")
        daily = _dict(m.get("daily", {}), "matrix.daily", 14)
        best = _dict(m.get("bestTime", {}), "matrix.bestTime", MAX_LEVELS)
        best_time = {}
        for k, v in best.items():  # JSON turns the level numbers into text keys
            if not (isinstance(k, str) and k.isascii() and k.isdigit()):
                raise LearningError("matrix.bestTime must be keyed by level number.")
            best_time[str(_int(int(k), 1, MAX_LEVELS, "A level"))] = _num(v, 0.1, 3600, "A best time")
        out["matrix"] = {
            "cleared": _levels(m.get("cleared", []), "matrix.cleared"),
            "points": _int(m.get("points", 0), 0, 1_000_000, "matrix.points"),  # practice points only: they earn nothing
            "daily": {_day(d, "A matrix.daily date", today): _levels(lv, "matrix.daily") for d, lv in daily.items()},
            "bestTime": best_time,
        }
    if "streaks" in doc:
        s = _dict(doc["streaks"], "streaks", len(SPOTS))
        out["streaks"] = {}
        for spot, days in s.items():
            if spot not in SPOTS:
                raise LearningError(f"Unknown streak: {spot}.")
            if not isinstance(days, list) or len(days) > MAX_STREAK_DAYS:
                raise LearningError(f"A streak lists at most {MAX_STREAK_DAYS} days.")
            clean = sorted({_day(d, "A streak day", today) for d in days}, reverse=True)
            if spot in CLIENT_SPOTS:  # the four games' streaks are the server's to work out, so they are dropped here
                out["streaks"][spot] = clean
    if "plays" in doc:
        p = doc["plays"]
        if not isinstance(p, dict) or set(p) - {"date", "plays"}:
            raise LearningError("plays must be an object with date and plays.")
        plays = _dict(p.get("plays", {}), "plays.plays", 10)
        out["plays"] = {"date": None if p.get("date") is None else _day(p["date"], "plays.date", today),
                        "plays": {_id(k, "plays"): _int(v, 0, 50, "A play count") for k, v in plays.items()}}
    return out


# ----------------------------------------------------------------------------- streaks

def streak_length(days, today) -> int:
    """Consecutive days ending today or yesterday (so a streak survives until tonight), as the frontend counts."""
    have = set(days)
    d = today if today.isoformat() in have else today - timedelta(days=1)
    n = 0
    while d.isoformat() in have:
        n += 1
        d -= timedelta(days=1)
    return n


def server_streaks(member, today) -> dict:
    """{quiz: [days newest first], ...} from the member's own game completions."""
    rows = (GameCompletion.objects.filter(member=member, day__gte=today - timedelta(days=MAX_STREAK_DAYS - 1))
            .values_list("game", "day"))
    out = {g: set() for g in GAME_SPOTS}
    for game, day in rows:
        out[game].add(day.isoformat())
    return {g: sorted(days, reverse=True) for g, days in out.items()}


# ----------------------------------------------------------------------------- reading and saving

def get_progress(member, today=None) -> dict:
    today = today or timezone.localdate()
    row = LearningProgress.objects.filter(member=member).first()
    data = {**copy.deepcopy(DEFAULTS), **(row.data if row else {})}
    streaks = {**{s: [] for s in SPOTS}, **data["streaks"], **server_streaks(member, today)}
    data["streaks"] = streaks
    return {"data": data, "version": row.version if row else 0,
            "streakLengths": {s: streak_length(d, today) for s, d in streaks.items()}, "todayGames": games_done(member, today)}


class Conflict(LearningError):
    def __init__(self):
        super().__init__("This progress was saved from another device. Merge and save again.", 409)


def save_progress(member, doc, version) -> dict:
    """Keys you send replace those keys; keys you leave out stay as they are. `version` is the one you last read."""
    if type(version) is not int or version < 0:
        raise LearningError("version must be the number you last received (0 if none).")
    cleaned = validate(doc)
    row = LearningProgress.objects.filter(member=member).first()
    merged = {**(row.data if row else {}), **cleaned}
    if len(json.dumps(merged)) > MAX_BYTES:
        raise LearningError("That is more progress than can be saved.")
    if row is None:
        if version != 0:
            raise Conflict()
        try:
            with transaction.atomic():
                LearningProgress.objects.create(member=member, data=merged, version=1)
        except IntegrityError:  # another device saved first
            raise Conflict()
    else:
        if version != row.version or not LearningProgress.objects.filter(pk=row.pk, version=version).update(data=merged, version=version + 1):
            raise Conflict()
    return get_progress(member)
