"""The academic year ("2026-27") behind "Legends of the Year". A year starts on 1 August; the admin's annual reset moves the
current year forward and what was current becomes part of the all-time wall."""
import re

COHORT = re.compile(r"^(\d{4})-(\d{2})$", re.ASCII)


def cohort_for(today) -> str:
    start = today.year if today.month >= 8 else today.year - 1
    return f"{start}-{(start + 1) % 100:02d}"


def is_valid(value: str) -> bool:
    """"2026-27" yes; "2026-28" and "26-27" no (the second part must be the next year)."""
    m = COHORT.match(value or "")
    return bool(m) and int(m.group(2)) == (int(m.group(1)) + 1) % 100 and 1990 <= int(m.group(1)) <= 2100


def start_year(value: str) -> int:
    return int(value[:4])
