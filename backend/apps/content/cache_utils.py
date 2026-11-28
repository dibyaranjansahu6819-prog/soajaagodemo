"""
Cache invalidation for the public endpoints (task 2.2).

Public cache keys are hashes of host + query string, so single keys can't be deleted.
Instead each endpoint has a version counter that is part of its key. Bumping the counter
makes every old entry unreachable at once (they expire on their own after 60 s).
"""
from django.core.cache import cache
from django.db import transaction

PUBLIC_ENDPOINTS = (
    "events", "missions", "sos", "stats", "gallery", "videos", "legends", "pledges",
    "pillars", "initiatives", "map-markers", "growth", "site-content", "teaching-log", "team",
)


def _version_key(name):
    return f"content:public:ver:{name}"


def public_version(name):
    return cache.get(_version_key(name), 0)


def _bump(names):
    for name in names:
        key = _version_key(name)
        cache.add(key, 0, None)  # never expires
        try:
            cache.incr(key)
        except ValueError:  # key evicted between add and incr
            cache.set(key, 1, None)


def invalidate_public(*names):
    """Bump now (so the writer sees fresh data at once) and again after the transaction
    commits (so a reader that cached old rows mid-transaction can't keep serving them)."""
    unknown = set(names) - set(PUBLIC_ENDPOINTS)
    if unknown:
        raise ValueError(f"Unknown public endpoint(s): {sorted(unknown)}")
    _bump(names)
    transaction.on_commit(lambda: _bump(names))
