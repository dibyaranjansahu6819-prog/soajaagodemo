"""Public reads added for the newest frontend: map data, growth chart, About/Why copy, teaching log, legends by year."""
import datetime as dt
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.testing import make_event

from .. import cohort
from ..models import GrowthPoint, Initiative, Legend, MapMarker, PillarDef, PlatformSetting, SiteContent, TeachingSession

API = "/api/v1/public/"


def get(path, **params):
    return APIClient().get(API + path, params)


class Base(TestCase):
    def setUp(self):
        cache.clear()


class MapDataTests(Base):
    def test_pillars_initiatives_and_markers(self):
        PillarDef.objects.create(slug="health", label="Health", color="#D64B50", icon="+", order=2)
        PillarDef.objects.create(slug="education", label="Education", color="#E77A22", icon="*", order=1)
        Initiative.objects.create(title="Sundarpada Teaching Centre", pillar="education", location="Sundarpada", lat=20.29, lng=85.82, description="d")
        MapMarker.objects.create(lat=20.3, lng=85.8, type="Health", title="Camp", details="Free checkup")
        pillars = get("pillars/").json()
        self.assertEqual([p["id"] for p in pillars], ["education", "health"])  # in the admin's order
        self.assertEqual(set(pillars[0]), {"id", "label", "color", "icon"})
        ini = get("initiatives/").json()[0]
        self.assertEqual((ini["title"], ini["pillar"], ini["lat"], ini["lng"]), ("Sundarpada Teaching Centre", "education", 20.29, 85.82))
        self.assertEqual(set(ini), {"id", "title", "pillar", "location", "lat", "lng", "description"})
        self.assertEqual(set(get("map-markers/").json()[0]), {"id", "lat", "lng", "type", "title", "details"})

    def test_no_login_cookie_or_private_field(self):
        r = get("initiatives/")
        self.assertEqual(r["Cache-Control"], "public, s-maxage=60")
        self.assertNotIn("createdAt", r.content.decode())

    def test_lists_are_capped(self):
        MapMarker.objects.bulk_create([MapMarker(lat=1, lng=1, type="t", title=f"m{i}") for i in range(130)])
        self.assertEqual(len(get("map-markers/").json()), 100)


class GrowthTests(Base):
    def test_oldest_first_with_the_frontends_month_label(self):
        GrowthPoint.objects.create(period="2026-09", total_members=280, active_volunteers=160, missions=12)
        GrowthPoint.objects.create(period="2026-08", total_members=180, active_volunteers=90, missions=5)
        rows = get("growth/").json()
        self.assertEqual([r["month"] for r in rows], ["Aug 2026", "Sep 2026"])
        self.assertEqual(rows[0], {"period": "2026-08", "month": "Aug 2026", "totalMembers": 180, "activeVolunteers": 90, "missions": 5})

    def test_only_the_newest_three_years_of_months(self):
        GrowthPoint.objects.bulk_create([GrowthPoint(period=f"{2020 + i // 12}-{i % 12 + 1:02d}") for i in range(48)])
        rows = get("growth/").json()
        self.assertEqual((len(rows), rows[-1]["period"]), (36, "2023-12"))


class SiteContentTests(Base):
    def test_only_saved_sections_are_returned(self):
        SiteContent.objects.create(key="about-contact", data={"email": "hello@example.org"}, placeholder=False)
        SiteContent.objects.create(key="why-realities", data=[{"title": "x"}], placeholder=True)
        self.assertEqual(get("site-content/").json(), {
            "about-contact": {"data": {"email": "hello@example.org"}, "placeholder": False},
            "why-realities": {"data": [{"title": "x"}], "placeholder": True},
        })

    def test_nothing_saved_is_an_empty_object(self):
        self.assertEqual(get("site-content/").json(), {})


class TeachingLogTests(Base):
    def setUp(self):
        super().setUp()
        self.event = make_event("Teach drive")
        self.today = timezone.localdate()

    def session(self, **kw):
        return TeachingSession.objects.create(**{"event": self.event, "date": self.today, "village": "Sundarpada", "subject": "Maths",
                                                "volunteers": 5, "children": 32, "time": "10:00 AM", "status": "DONE", **kw})

    def test_todays_sessions_with_totals_in_order(self):
        self.session(order=2, subject="English", children=21, volunteers=4)
        self.session(order=1)
        body = get("teaching-log/", event=self.event.pk).json()
        self.assertEqual((body["date"], body["children"], body["volunteers"]), (self.today.isoformat(), 53, 9))
        self.assertEqual([s["subject"] for s in body["sessions"]], ["Maths", "English"])
        self.assertEqual(set(body["sessions"][0]), {"id", "village", "school", "subject", "topic", "volunteers", "children", "time", "status"})

    def test_another_day_and_another_event_are_kept_apart(self):
        self.session()
        self.session(date=self.today - dt.timedelta(days=1), village="Yesterday")
        self.session(event=make_event("Other"), village="Elsewhere")
        self.assertEqual(len(get("teaching-log/", event=self.event.pk).json()["sessions"]), 1)
        old = get("teaching-log/", event=self.event.pk, date=(self.today - dt.timedelta(days=1)).isoformat()).json()
        self.assertEqual([s["village"] for s in old["sessions"]], ["Yesterday"])

    def test_bad_parameters_are_400(self):
        for params in ({}, {"event": "abc"}, {"event": "-1"}, {"event": "٣"}, {"event": "9" * 12},
                       {"event": self.event.pk, "date": "21-11-2026"}, {"event": self.event.pk, "date": "2026-02-30"}):
            self.assertEqual(get("teaching-log/", **params).status_code, 400, params)

    def test_an_event_with_no_sessions_is_empty_not_an_error(self):
        self.assertEqual(get("teaching-log/", event=99999).json()["sessions"], [])


class LegendYearTests(Base):
    def legend(self, name, year=""):
        return Legend.objects.create(name=name, org="ITER", cohort=year)

    def names(self, **params):
        return [row["name"] for row in get("legends/", **params).json()]

    def test_the_year_rules(self):
        self.assertEqual(cohort.cohort_for(dt.date(2026, 8, 1)), "2026-27")
        self.assertEqual(cohort.cohort_for(dt.date(2026, 7, 31)), "2025-26")
        self.assertEqual(cohort.cohort_for(dt.date(2027, 1, 5)), "2026-27")
        self.assertEqual(cohort.cohort_for(dt.date(1999, 12, 31)), "1999-00")
        for good in ("2026-27", "1999-00"):
            self.assertTrue(cohort.is_valid(good), good)
        for bad in ("2026-28", "26-27", "2026/27", "٢٠٢٦-٢٧", "", "2026-2027", None):
            self.assertFalse(cohort.is_valid(bad), bad)

    def test_default_is_this_years_wall_and_unstamped_legends_belong_to_it(self):
        with mock.patch("apps.content.views.timezone.localdate", return_value=dt.date(2026, 11, 21)):
            self.legend("Unstamped")
            self.legend("This year", "2026-27")
            self.legend("Last year", "2025-26")
            self.assertEqual(sorted(self.names()), ["This year", "Unstamped"])
            self.assertEqual(self.names(year="2025-26"), ["Last year"])
            self.assertEqual(self.names(year="2026-27").count("Last year"), 0)

    def test_the_all_time_wall_has_everyone_newest_year_first(self):
        with mock.patch("apps.content.views.timezone.localdate", return_value=dt.date(2026, 11, 21)):
            self.legend("Old", "2024-25")
            self.legend("Last", "2025-26")
            self.legend("Now")
            rows = get("legends/", scope="all").json()
            self.assertEqual([(r["name"], r["cohort"]) for r in rows], [("Now", "2026-27"), ("Last", "2025-26"), ("Old", "2024-25")])

    def test_the_stored_year_wins_over_the_date(self):
        PlatformSetting.objects.create(legends_year="2027-28")
        self.legend("Next", "2027-28")
        self.legend("Before", "2026-27")
        self.assertEqual(self.names(), ["Next"])

    def test_bad_parameters_are_400(self):
        for params in ({"year": "2026"}, {"year": "2026-28"}, {"year": "x"}, {"scope": "everything"}):
            self.assertEqual(get("legends/", **params).status_code, 400, params)

    def test_a_public_read_never_writes_the_settings_row(self):
        get("legends/")
        self.assertEqual(PlatformSetting.objects.count(), 0)
