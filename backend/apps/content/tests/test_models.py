"""
Model tests for the content app.
Run with:  python manage.py test apps.content -v 2
"""
import datetime as dt

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse

from ..models import (
    Campaign, Event, GalleryItem, Legend, Mission, PlatformSetting, Pledge, SiteStat, SkillRequest,
    SOSAlert, Video,
)

TODAY = dt.date(2026, 11, 17)


def make_event(**kw):
    data = dict(title="Beach Cleanup", description="Clean Puri beach", date=TODAY,
                start_time=dt.time(9, 0), venue="Puri", category="Environment")
    data.update(kw)
    return Event.objects.create(**data)


def make_mission(**kw):
    data = dict(title="Literacy Drive", description="Teach kids", pillar="Education",
                location="Bhubaneswar", start_date=TODAY, end_date=TODAY + dt.timedelta(days=30))
    data.update(kw)
    return Mission.objects.create(**data)


class EventTests(TestCase):
    def test_create_defaults_and_str(self):
        e = make_event()
        self.assertEqual(e.status, Event.Status.UPCOMING)
        self.assertEqual(e.action_label, "Register")
        self.assertIsNotNone(e.created_at)
        self.assertIsNotNone(e.updated_at)
        self.assertEqual(str(e), "Beach Cleanup (UPCOMING)")

    def test_optional_fields_can_be_empty(self):
        e = make_event(end_time=None, volunteers_current=None, volunteers_total=None)
        e.refresh_from_db()
        self.assertIsNone(e.end_time)
        self.assertFalse(e.image)          # no upload
        self.assertEqual(e.image_url, "")

    def test_image_url_only(self):
        e = make_event(image_url="/images/drift-wall/x.jpg")
        self.assertEqual(Event.objects.get(pk=e.pk).image_url, "/images/drift-wall/x.jpg")

    def test_ordering_newest_date_first(self):
        old = make_event(title="Old", date=TODAY - dt.timedelta(days=5))
        new = make_event(title="New", date=TODAY)
        self.assertEqual(list(Event.objects.all()), [new, old])

    def test_status_choices(self):
        e = make_event(status=Event.Status.LIVE)
        e.full_clean()
        e.status = "BOGUS"
        with self.assertRaises(Exception):
            e.full_clean()

    def test_updated_at_changes_on_save(self):
        e = make_event()
        before = e.updated_at
        e.title = "Changed"
        e.save()
        self.assertGreaterEqual(e.updated_at, before)


class MissionTests(TestCase):
    def test_create_defaults_and_str(self):
        m = make_mission()
        self.assertEqual(m.status, Mission.Status.ONGOING)
        self.assertEqual((m.volunteers_current, m.volunteers_total), (0, 0))
        self.assertFalse(hasattr(m, "score"))  # v3: no points
        self.assertEqual(str(m), "Literacy Drive")

    def test_free_text_pillar(self):
        m = make_mission(pillar="Arts & Awareness")
        m.full_clean()

    def test_ordering(self):
        a = make_mission(title="A", start_date=TODAY - dt.timedelta(days=1))
        b = make_mission(title="B", start_date=TODAY)
        self.assertEqual(list(Mission.objects.all()), [b, a])


class SOSAlertTests(TestCase):
    def test_create_and_str(self):
        s = SOSAlert.objects.create(type="Blood Needed", message="O+ urgently", location="SUM Hospital")
        self.assertTrue(s.active)
        self.assertEqual(s.responded_count, 0)
        self.assertIsNone(s.resolved_at)
        self.assertEqual(str(s), "Blood Needed - SUM Hospital")


class GalleryItemTests(TestCase):
    def test_create_and_ordering(self):
        old = GalleryItem.objects.create(title="2023 pic", category="Drive", year=2023)
        new = GalleryItem.objects.create(title="2025 pic", category="Drive", year=2025)
        self.assertEqual(list(GalleryItem.objects.all())[:2], [new, old])
        self.assertEqual(str(new), "2025 pic")


class LegendTests(TestCase):
    def test_ordering_by_display_order(self):
        second = Legend.objects.create(name="Second", org="ITER", order=2)
        first = Legend.objects.create(name="First", org="ITER", order=1)
        self.assertEqual(list(Legend.objects.all()), [first, second])
        self.assertEqual(str(first), "First")

    def test_no_rank_podium_or_score(self):
        names = {f.name for f in Legend._meta.get_fields()}
        self.assertFalse({"score", "rank", "podium"} & names)


class VideoTests(TestCase):
    def test_youtube_id_unique(self):
        Video.objects.create(youtube_id="dQw4w9WgXcQ", title="One")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Video.objects.create(youtube_id="dQw4w9WgXcQ", title="Two")

    def test_youtube_id_max_length(self):
        v = Video(youtube_id="x" * 12, title="Too long")
        with self.assertRaises(Exception):
            v.full_clean()


class PledgeTests(TestCase):
    def test_create_and_str(self):
        p = Pledge.objects.create(name="Asha", date=TODAY, pledge="I will plant ten trees this year",
                                  category_emoji="🌱")
        self.assertEqual(p.initial_likes, 0)
        self.assertEqual(str(p), "Asha: I will plant ten trees this year")
        self.assertEqual(Pledge.objects.get(pk=p.pk).category_emoji, "🌱")

    def test_str_truncates_long_pledge(self):
        p = Pledge.objects.create(name="Ravi", date=TODAY, pledge="x" * 100)
        self.assertEqual(str(p), "Ravi: " + "x" * 40)


class SiteStatTests(TestCase):
    def test_unique_key_and_str(self):
        s = SiteStat.objects.create(key="peopleReached", value=12000)
        self.assertEqual(str(s), "peopleReached = 12000")
        with self.assertRaises(IntegrityError), transaction.atomic():
            SiteStat.objects.create(key="peopleReached", value=1)

    def test_big_value(self):
        s = SiteStat.objects.create(key="big", value=10_000_000_000)
        self.assertEqual(SiteStat.objects.get(pk=s.pk).value, 10_000_000_000)


class PlatformSettingTests(TestCase):
    def test_load_creates_single_row(self):
        s = PlatformSetting.load()
        self.assertEqual(s.pk, 1)
        self.assertFalse(s.exam_freeze_active)
        PlatformSetting.load()
        self.assertEqual(PlatformSetting.objects.count(), 1)

    def test_save_always_uses_pk_1(self):
        PlatformSetting(exam_freeze_active=True).save()
        PlatformSetting(exam_freeze_active=False).save()
        self.assertEqual(PlatformSetting.objects.count(), 1)
        self.assertFalse(PlatformSetting.load().exam_freeze_active)

    def test_delete_is_blocked(self):
        s = PlatformSetting.load()
        s.delete()
        self.assertEqual(PlatformSetting.objects.count(), 1)
        self.assertEqual(str(s), "Platform settings")
