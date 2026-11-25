"""The SERVER under test for a local load test (Task 1.12).

    DJANGO_SETTINGS_MODULE=config.settings_loadtest python manage.py runserver

Development settings, except that the ONLY database is the one named by LOADTEST_DATABASE_URL: a dedicated
PostgreSQL database whose name contains "loadtest". It can never fall back to the normal development database
(db.sqlite3). The `seed_loadtest_members` and `mint_loadtest_tokens` commands do NOT run under this module (they
need the separate `loadtest` alias and refuse otherwise): run them with the normal development settings.

DEBUG is off, so timings are not distorted by Django's query log. Throttle rates still come from the
THROTTLE_* environment variables, so a capacity run can raise them.
"""
import re

from django.core.exceptions import ImproperlyConfigured

from .settings_dev import *  # noqa: F401,F403
from .settings import DATABASES as _CONFIGURED

_target = _CONFIGURED.get("loadtest")
if _target is None:
    raise ImproperlyConfigured("settings_loadtest needs LOADTEST_DATABASE_URL (a dedicated PostgreSQL database).")
if _target.get("ENGINE") != "django.db.backends.postgresql":
    raise ImproperlyConfigured("The load-test database must be PostgreSQL.")
if "loadtest" not in re.sub(r"[^a-z0-9]", "", str(_target.get("NAME") or "").lower()):
    raise ImproperlyConfigured('The load-test database name must contain "loadtest" (for example jaago_loadtest).')

# The load-test database becomes the one and only database: no sqlite file, no `direct`, no second alias.
DATABASES = {"default": {key: value for key, value in _target.items() if key != "TEST"}}

DEBUG = False
