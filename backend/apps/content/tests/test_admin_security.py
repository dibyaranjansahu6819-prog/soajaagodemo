"""Default-deny sweep and throttling for the admin API (task 2.3)."""
import re
from unittest import mock

from django.urls import URLPattern, URLResolver
from rest_framework.permissions import AllowAny

from apps.accounts import roles
from apps.accounts.permissions import IsMainAdmin
from .. import admin_urls
from ..admin_views import AdminDeniedThrottle, AdminReadThrottle, AdminWriteThrottle
from .base import GROUPS, AdminTestCase, admin_url

PREFIX = "/api/v1/admin/"


def walk(patterns, prefix=""):
    """(regex, callback) for every route in admin_urls."""
    for p in patterns:
        route = prefix + str(p.pattern)
        if isinstance(p, URLResolver):
            yield from walk(p.url_patterns, route)
        elif isinstance(p, URLPattern):
            yield route, p.callback


def concrete(route):
    s = re.sub(r"\(\?P<\w+>[^)]+\)", "1", route)
    s = re.sub(r"<\w+:\w+>", "1", s)  # path() converters such as <slug:key>
    return PREFIX + s.replace("^", "").replace("$", "").replace("\\Z", "")


ROUTES = list(walk(admin_urls.urlpatterns))
GROUPS_VIEW_NAMES = ["EventViewSet", "MissionViewSet", "SOSViewSet", "GalleryViewSet", "LegendViewSet", "VideoViewSet",
                     "PledgeViewSet", "SiteStatViewSet", "CampaignViewSet", "SkillRequestViewSet", "PlatformSettingView"]


class DefaultDenyTests(AdminTestCase):
    def test_routes_were_found(self):
        self.assertGreaterEqual(len(ROUTES), 21)  # 10 groups x (list, detail) + settings + actions

    def test_every_admin_view_requires_main_admin(self):
        for route, callback in ROUTES:
            cls = getattr(callback, "cls", None) or callback.view_class
            with self.subTest(route):
                self.assertEqual(list(cls.permission_classes), [IsMainAdmin])
                self.assertNotIn(AllowAny, cls.permission_classes)
                self.assertTrue(cls.authentication_classes)  # never anonymous-by-default
                self.assertTrue(cls.throttle_classes)

    def test_every_route_and_method_refuses_other_roles(self):
        for route, _ in ROUTES:
            url = concrete(route)
            for method in ("get", "post", "put", "patch", "delete"):
                with self.subTest(url=url, method=method):
                    r = getattr(self.anon, method)(url, {}, format="json")
                    self.assertEqual(r.status_code, 401, r.content)
                    for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
                        r = getattr(self.as_user(self.users[role]), method)(url, {}, format="json")
                        self.assertEqual(r.status_code, 403, (role, r.content))

    def test_no_api_root_or_unlisted_route_is_open(self):
        for url in (PREFIX, PREFIX + "unknown/", PREFIX + "../public/events/"):
            r = self.anon.get(url)
            self.assertIn(r.status_code, (301, 404, 200), url)  # public events stays public
        self.assertEqual(self.anon.get(PREFIX).status_code, 404)

    def test_options_is_protected_too(self):
        self.assertEqual(self.anon.options(admin_url("event")).status_code, 401)
        self.assertEqual(self.as_user(self.users[roles.MEMBER]).options(admin_url("event")).status_code, 403)

    def test_a_cookie_alone_does_not_authenticate(self):
        from django.test import Client
        c = Client()  # there are no Django sessions here; only a bearer access token signs anyone in
        c.cookies["sessionid"] = "abc"
        c.cookies["jaago_refresh"] = "abc"
        self.assertEqual(c.get(admin_url("event")).status_code, 401)


class ThrottleTests(AdminTestCase):
    def test_writes_are_throttled_per_user(self):
        with mock.patch.object(AdminWriteThrottle, "rate", "2/min"):
            codes = [self.client_main.post(admin_url("stat"), {"key": f"k{i}", "value": i}, format="json").status_code
                     for i in range(4)]
        self.assertEqual(codes, [201, 201, 429, 429])
        with mock.patch.object(AdminWriteThrottle, "rate", "2/min"):
            r = self.client_main.post(admin_url("stat"), {"key": "z", "value": 1}, format="json")
        self.assertEqual(list(r.json()), ["error"])
        self.assertIn("Retry-After", r.headers)

    def test_reads_are_throttled_separately_from_writes(self):
        with mock.patch.object(AdminReadThrottle, "rate", "2/min"):
            codes = [self.client_main.get(admin_url("stat")).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])
        self.assertEqual(self.client_main.post(admin_url("stat"), {"key": "a", "value": 1}, format="json").status_code, 201)

    def test_one_users_limit_does_not_block_another(self):
        other = self.users[roles.MEMBER]
        with mock.patch.object(AdminReadThrottle, "rate", "1/min"):
            self.assertEqual(self.client_main.get(admin_url("stat")).status_code, 200)
            self.assertEqual(self.client_main.get(admin_url("stat")).status_code, 429)
            self.assertEqual(self.as_user(other).get(admin_url("stat")).status_code, 403)  # not throttled, just refused

    def test_refused_attempts_are_throttled_per_ip(self):
        with mock.patch.object(AdminDeniedThrottle, "rate", "3/min"):
            codes = [self.anon.get(admin_url("event")).status_code for _ in range(5)]
        self.assertEqual(codes, [401, 401, 401, 429, 429])
        with mock.patch.object(AdminDeniedThrottle, "rate", "3/min"):
            self.assertEqual(self.client_main.get(admin_url("event")).status_code, 200)  # real admin unaffected

    def test_public_endpoints_are_unaffected(self):
        with mock.patch.object(AdminDeniedThrottle, "rate", "1/min"), mock.patch.object(AdminReadThrottle, "rate", "1/min"):
            for _ in range(3):
                self.assertEqual(self.anon.get("/api/v1/public/stats/").status_code, 200)

    def test_sweep_covers_every_group_plus_settings(self):
        names = {callback.cls.__name__ for _, callback in ROUTES}
        # every original group plus settings, and the views added later (those are covered in test_extra_*.py)
        self.assertGreaterEqual(len(names), len(GROUPS) + 1)
        self.assertTrue(set(GROUPS_VIEW_NAMES) <= names)
