"""Semester badges and the event goal (task 3.2).

A direct port of `badgeFor` / `eventGoal` in src/member/memberImpact.ts, computed on the
server so a client can never claim a badge. There is no score: a badge only marks time
spent with JAAGO.

* 8 badges, one per semester (4 years of study = 8 badges).
* A member starts on the badge of the semester they entered at sign-up.
* They move up one badge every 6 months after joining, capped at 8.
* Goal: 2.5 events per semester, so the target is 2.5 x the current badge's semester.

Only two stored values are needed (semester entered, joined date), so this is O(1) per
member and never scans the contribution history.
"""
import math
from datetime import datetime
from typing import Optional

from django.utils import timezone

BADGES = [
    (1, "Seedling"), (2, "Sprout"), (3, "Sapling"), (4, "Pathfinder"),
    (5, "Torchbearer"), (6, "Changemaker"), (7, "Mentor"), (8, "JAAGO Legend"),
]
MAX_SEMESTER = len(BADGES)
BADGE_MONTHS = 6
DAYS_PER_MONTH = 30.44  # same constant as the frontend
EVENTS_PER_SEMESTER = 2.5


def _round_half_up(x: float) -> int:
    """JavaScript's Math.round (Python's round() rounds halves to even)."""
    return math.floor(x + 0.5)


def entry_semester(semester: Optional[int] = None, year: str = "") -> int:
    """Semester the member entered with: the one they picked, else from their year, else 1."""
    if semester and semester >= 1:
        return min(MAX_SEMESTER, _round_half_up(semester))
    digits = ""
    for ch in (year or "").strip():
        if ch.isdigit():
            digits += ch
        else:
            break
    y = int(digits) if digits else 0
    return min(MAX_SEMESTER, y * 2 - 1) if y > 0 else 1


def badge_for(semester: Optional[int], joined_at: datetime, now: Optional[datetime] = None, year: str = "") -> dict:
    """The member's current badge and progress to the next one."""
    now = now or timezone.now()
    if not isinstance(joined_at, datetime):  # Person 1 keeps the join date as a plain date: count from its start
        joined_at = timezone.make_aware(datetime.combine(joined_at, datetime.min.time()))
    months = max(0.0, (now - joined_at).total_seconds() / (DAYS_PER_MONTH * 86400))
    steps = math.floor(months / BADGE_MONTHS)
    sem = min(MAX_SEMESTER, entry_semester(semester, year) + steps)
    nxt = BADGES[sem] if sem < MAX_SEMESTER else None  # BADGES[sem] is semester sem + 1
    into = months - steps * BADGE_MONTHS
    return {
        "semester": sem,
        "name": BADGES[sem - 1][1],
        "next": {"semester": nxt[0], "name": nxt[1]} if nxt else None,
        "pct": min(100, _round_half_up(into / BADGE_MONTHS * 100)) if nxt else 100,
        "monthsToNext": max(1, math.ceil(BADGE_MONTHS - into)) if nxt else 0,
    }


def event_goal(semester: int, attended: int) -> dict:
    """Events attended against the goal for the member's current semester."""
    target = EVENTS_PER_SEMESTER * max(1, semester)
    return {
        "goal": math.ceil(target),
        "attended": attended,
        "pct": min(100, _round_half_up(attended / target * 100)),
        "left": max(0, math.ceil(target) - attended),
    }


def badge_name(level: int) -> str:
    """The badge's name for a level 1..8 (used on certificates)."""
    return BADGES[min(MAX_SEMESTER, max(1, level)) - 1][1]


def member_badge(member, now: Optional[datetime] = None) -> dict:
    return badge_for(member.semester, member.joined_at, now)


def member_goal(member, now: Optional[datetime] = None) -> dict:
    from .services import missions_attended

    badge = member_badge(member, now)
    return event_goal(badge["semester"], missions_attended(member))
