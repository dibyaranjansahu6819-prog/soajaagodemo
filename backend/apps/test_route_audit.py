"""Section 5 of the work plan ("Authorization is default-deny"), checked over EVERY route of the merged project, whoever wrote it.

* no route falls back to the project default (DenyAll): a view that forgot its permission_classes would refuse everyone and
  is a bug, not a safe state;
* the routes open to anyone are exactly the list below. A new open route fails this test until it is added here on purpose,
  which is the moment to ask whether it needs a captcha, a throttle or a cache rule;
* an open route that accepts a write is on a shorter list still.
"""
from django.test import SimpleTestCase
from django.urls import URLPattern, URLResolver, get_resolver
from rest_framework.permissions import AllowAny

from config.api.permissions import DenyAll

# Public reads (no login). Person 2's cached landing content, Voices reading, certificate verification, health.
OPEN_READS = {
    "health/", "auth/csrf/",
    "community/access/", "community/highlights/", "community/polls/", "community/pulse/", "community/updates/",
    "community/posts/<int:pk>/", "community/posts/new/",
    "public/events/", "public/gallery/", "public/growth/", "public/initiatives/", "public/legends/", "public/map-markers/",
    "public/missions/", "public/pillars/", "public/pledges/", "public/site-content/", "public/sos/", "public/stats/",
    "public/teaching-log/", "public/team/", "public/videos/",
    "public/certificates/verify/", "^public/certificates/verify/(?P<code>.+)$",
}
# Open routes that accept a write, and why that is safe.
OPEN_WRITES = {
    "auth/google/": "Person 1: verifies a Google ID token; throttled per IP",
    "auth/refresh/": "Person 1: refresh cookie plus CSRF token",
    "auth/logout/": "Person 1: refresh cookie plus CSRF token",
    "auth/admin/login/": "Person 1: e-mail, password and captcha; lockout after 5 failures",
    "auth/admin/code/request/": "admin sign-in: e-mails a one-time password; captcha, per-IP throttle, hourly limit per account, same answer for every e-mail",
    "auth/admin/code/verify/": "admin sign-in: a one-time password works once, expires, and dies after 5 wrong tries; per-IP throttle",
    "auth/admin/email-change/cancel/": "the not-me link from the old e-mail: a 256-bit secret token, only its hash is stored; per-IP throttle",
    "auth/admin/refresh/": "Person 1: the admin refresh cookie plus CSRF token",
    "auth/admin/logout/": "Person 1: the admin refresh cookie plus CSRF token",
    "public/track/": "Person 2: counts a view of an allow-listed page only; throttled per IP",
    "community/posts/<int:pk>/view/": "Person 3: a view counter, once per reader per hour; anonymous throttle",
    "community/posts/": "dispatcher: GET is the public feed, POST is the Voices-member view",
    "community/posts/<int:pk>/replies/": "dispatcher: GET is the public thread, POST is the Voices-member view",
}


def walk(patterns, prefix=""):
    for p in patterns:
        route = prefix + str(p.pattern)
        if isinstance(p, URLResolver):
            yield from walk(p.url_patterns, route)
        elif isinstance(p, URLPattern):
            yield route, p.callback


def routes():
    for route, callback in walk(get_resolver().url_patterns):
        if not route.startswith("api/v1/"):
            continue
        view = getattr(callback, "cls", None) or getattr(callback, "view_class", None)
        if view is not None:
            yield route[len("api/v1/"):], view


def allows_any(view):
    return any(isinstance(c, type) and issubclass(c, AllowAny) for c in view.permission_classes)


def methods(view):
    return {m for m in view.http_method_names if m not in ("options", "head") and hasattr(view, m)}


class RouteAuditTests(SimpleTestCase):
    def test_the_project_has_the_expected_number_of_routes(self):
        self.assertGreater(len(list(routes())), 190)  # a guard against the walker silently finding nothing

    def test_no_route_falls_back_to_deny_all(self):
        broken = [r for r, v in routes() if any(isinstance(c, type) and issubclass(c, DenyAll) for c in v.permission_classes)]
        self.assertEqual(broken, [], "these views never set permission_classes, so they refuse everyone")

    def test_the_open_routes_are_exactly_the_reviewed_list(self):
        open_now = {r for r, v in routes() if allows_any(v)}
        self.assertEqual(open_now, OPEN_READS | set(OPEN_WRITES), "an open route was added or removed: review it, then update the list")

    def test_every_open_route_that_writes_is_reviewed(self):
        writes = {r for r, v in routes() if allows_any(v) and methods(v) - {"get"}}
        self.assertEqual(writes, set(OPEN_WRITES))

    def test_every_other_route_names_a_real_permission(self):
        for r, v in routes():
            if allows_any(v):
                continue
            self.assertTrue(v.permission_classes, r)
            self.assertNotIn(AllowAny, v.permission_classes, r)
