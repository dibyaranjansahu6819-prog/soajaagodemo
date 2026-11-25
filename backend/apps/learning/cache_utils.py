"""
Member-endpoint cache (task 2.7). Content is the same for every member, so responses are
cached for 60 s per endpoint group. Each group has a version counter inside the key; an admin
write bumps it, so the old entries are unreachable at once (and expire on their own).
Uses Redis when REDIS_URL is set (settings.py), otherwise per-process memory.
"""
import hashlib

from django.core.cache import cache
from django.db import transaction

TTL = 60
GROUPS = ("today", "bites", "manuals", "paths")


def _version_key(group):
    return f"learning:ver:{group}"


def make_key(group, *parts):
    digest = hashlib.sha1("|".join(str(p) for p in parts).encode()).hexdigest()
    return f"learning:{group}:{cache.get(_version_key(group), 0)}:{digest}"


def _bump(groups):
    for group in groups:
        key = _version_key(group)
        cache.add(key, 0, None)
        try:
            cache.incr(key)
        except ValueError:
            cache.set(key, 1, None)


def invalidate(*groups):
    """Bump now, and again after commit so a reader can't re-cache rows from before the write."""
    unknown = set(groups) - set(GROUPS)
    if unknown:
        raise ValueError(f"Unknown cache group(s): {sorted(unknown)}")
    _bump(groups)
    transaction.on_commit(lambda: _bump(groups))
