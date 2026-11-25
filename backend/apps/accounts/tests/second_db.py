"""A second, throw-away in-memory SQLite database ("lt_test") standing in for the load-test alias in tests.

Imported by the load-test test modules BEFORE the test runner decides which test databases to create. It is never a
real database: it exists only for the duration of the test run, so tests can prove that data goes to one database
and the other ("default") receives no query at all.
"""
from django.db import connections

LT = "lt_test"


def register():
    if LT in connections.settings:
        return
    normalised = connections.configure_settings({
        "default": dict(connections.settings["default"]),  # configure_settings insists on a default; it is discarded
        LT: {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"},
    })
    connections.settings[LT] = normalised[LT]


register()
