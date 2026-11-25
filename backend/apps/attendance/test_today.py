from datetime import date, datetime, timedelta
from datetime import time as dtime

from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member, make_event
from apps.impact.models import Contribution
from apps.impact.services import record_activity

TODAY_URL = "/api/v1/attendance/today/"


def midnight():
    return timezone.make_aware(datetime.combine(timezone.localdate(), dtime.min))


class TodayBase(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.desk1_user = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)
        self.desk2_user = make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)
        self.desk1, self.desk2 = client_for(self.desk1_user), client_for(self.desk2_user)
        self.plant = make_event(title="Plantation drive", status="LIVE")
        self.blood = make_event(title="Blood camp", status="LIVE")
        self.asha = make_member("Asha Rout", avatar="avatars/asha.jpg", reg_no="2241016123", mobile="9876543210")
        self.bikram, self.chitra = make_member("Bikram Das"), make_member("Chitra Sahu")

    def checkin(self, member, event, desk=None, source="qr", note="", when=None):
        c = record_activity(member, "event", source=source, event=event, verified_by=desk or self.desk1_user, note=note)
        if when:
            Contribution.objects.filter(pk=c.pk).update(created_at=when)
        return c

    def today(self, client=None, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return (client or self.desk1).get(f"{TODAY_URL}?{qs}")


class ListTests(TodayBase):
    def test_empty_day(self):
        r = self.today().json()
        self.assertEqual((r["total"], r["count"], r["results"], r["byEvent"], r["date"]), (0, 0, [], [], timezone.localdate().isoformat()))

    def test_lists_todays_checkins_newest_first_with_what_the_screen_shows(self):
        self.checkin(self.asha, self.plant, when=midnight() + timedelta(hours=9, minutes=5))
        self.checkin(self.bikram, self.plant, when=midnight() + timedelta(hours=9, minutes=40))
        rows = self.today().json()["results"]
        self.assertEqual([r["name"] for r in rows], ["Bikram Das", "Asha Rout"])
        self.assertEqual(rows[1], {"jaagoId": self.asha.jaago_id, "name": "Asha Rout", "avatar": "/media/avatars/asha.jpg", "at": "09:05",
                                   "event": {"id": self.plant.pk, "title": "Plantation drive"}, "manual": False, "reason": ""})

    def test_shows_check_ins_from_every_desk_not_just_my_own(self):
        self.checkin(self.asha, self.plant, desk=self.desk1_user)
        self.checkin(self.bikram, self.plant, desk=self.desk2_user)
        self.assertEqual(self.today(self.desk1).json()["total"], 2)
        self.assertEqual(self.today(self.desk2).json()["total"], 2)

    def test_manual_check_ins_are_flagged_with_their_reason(self):
        self.checkin(self.asha, self.plant, source="manual", note="Phone battery died")
        self.checkin(self.bikram, self.plant)
        rows = {r["name"]: r for r in self.today().json()["results"]}
        self.assertEqual((rows["Asha Rout"]["manual"], rows["Asha Rout"]["reason"]), (True, "Phone battery died"))
        self.assertEqual((rows["Bikram Das"]["manual"], rows["Bikram Das"]["reason"]), (False, ""))

    def test_only_real_verified_check_ins_appear(self):
        self.checkin(self.asha, self.plant)
        record_activity(self.bikram, "mission", hours=3)                                       # self-reported, pending
        record_activity(self.bikram, "donation", source="desk")                                # a donation
        record_activity(self.chitra, "event", source="qr", event=self.plant, verified_by=self.desk1_user, status="REJECTED")
        self.assertEqual([r["name"] for r in self.today().json()["results"]], ["Asha Rout"])

    def test_yesterday_is_not_today(self):
        self.checkin(self.asha, self.plant, when=midnight() - timedelta(minutes=1))   # 23:59 yesterday
        self.checkin(self.bikram, self.plant, when=midnight())                          # 00:00 today
        self.checkin(self.chitra, self.plant, when=midnight() + timedelta(days=1))      # 00:00 tomorrow
        self.assertEqual([r["name"] for r in self.today().json()["results"]], ["Bikram Das"])

    def test_nothing_private_is_exposed(self):
        self.checkin(self.asha, self.plant)
        text = str(self.today().json())
        for secret in ("2241016123", "9876543210", "reg_no", "mobile", "email", "secret"):
            self.assertNotIn(secret, text)


class SummaryAndFilterTests(TodayBase):
    def setUp(self):
        super().setUp()
        self.checkin(self.asha, self.plant)
        self.checkin(self.bikram, self.plant)
        self.checkin(self.chitra, self.blood)

    def test_totals_and_per_event_counts(self):
        r = self.today().json()
        self.assertEqual(r["total"], 3)
        self.assertEqual(r["byEvent"], [{"eventId": self.plant.pk, "title": "Plantation drive", "count": 2},
                                        {"eventId": self.blood.pk, "title": "Blood camp", "count": 1}])

    def test_filter_by_event_keeps_the_day_summary(self):
        r = self.today(eventId=self.blood.pk).json()
        self.assertEqual(([x["name"] for x in r["results"]], r["count"]), (["Chitra Sahu"], 1))
        self.assertEqual(r["total"], 3)  # the whole day, whatever is filtered
        self.assertEqual(self.today(eventId=99999).json()["results"], [])

    def test_bad_event_ids(self):
        for bad in ("abc", "0", "-1", "1.5", "٣", ""):
            self.assertEqual(self.today(eventId=bad).status_code, 400, bad)

    def test_pagination(self):
        r = self.today(limit=2).json()
        self.assertEqual((len(r["results"]), r["count"], r["total"]), (2, 3, 3))
        self.assertIsNotNone(r["next"])
        self.assertEqual(len(self.today(limit=2, offset=2).json()["results"]), 1)

    def test_page_size_defaults_and_is_capped(self):
        members = [make_member(f"M{i}") for i in range(230)]
        Contribution.objects.bulk_create([
            Contribution(member=m, kind="event", source="qr", status="VERIFIED", event=self.plant,
                         verified_by=self.desk1_user, title="x", occurred_on=date.today()) for m in members
        ])
        self.assertEqual(len(self.today().json()["results"]), 50)
        self.assertEqual(len(self.today(limit=100000).json()["results"]), 200)
        self.assertEqual(self.today().json()["total"], 233)

    def test_uses_few_queries(self):
        with self.assertNumQueries(3):  # per-event summary, count, page (members and events are joined in)
            self.today()


class PermissionTests(TodayBase):
    def test_attendance_team_and_main_admin_may_read(self):
        for c in (self.desk1, client_for(make_admin())):
            self.assertEqual(self.today(c).status_code, 200)

    def test_everyone_else_is_refused(self):
        for c in (client_for(self.asha.user), client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)),
                  APIClient()):
            self.assertIn(self.today(c).status_code, (401, 403))

    def test_a_disabled_admin_is_refused(self):
        self.desk1_user.is_active = False
        self.desk1_user.save()
        self.assertEqual(self.today(client_for(self.desk1_user)).status_code, 403)

    def test_read_only(self):
        for method in ("post", "put", "patch", "delete"):
            self.assertEqual(getattr(self.desk1, method)(TODAY_URL, {}, format="json").status_code, 405)
