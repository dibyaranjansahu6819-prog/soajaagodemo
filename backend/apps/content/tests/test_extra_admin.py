"""Admin API added for the newest frontend. Default-deny for every route is already swept by test_admin_security.py (it
walks admin_urls); these tests cover what each endpoint does, its limits, and that a refused write leaves nothing."""
import datetime as dt
import io
import tempfile
from io import StringIO

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.accounts.testing import make_event, make_member
from apps.audit.models import AuditLog
from apps.impact.models import Contribution
from apps.impact.services import record_activity

from .base import AdminTestCase
from ..models import (
    EventDispatch, GrowthPoint, Initiative, Legend, MapMarker, Mission, MissionBrief, PillarDef, PlatformSetting, Pledge,
    RouteView, SiteContent, SOSAlert, SOSResponse, TeachingSession, TeamMember, WireItem,
)

A = "/api/v1/admin/"


def public(path, **params):
    return APIClient().get("/api/v1/public/" + path, params)


class CrudBase(AdminTestCase):
    def audited(self, action):
        return AuditLog.objects.filter(action=action).count()


class PillarsInitiativesMarkersTests(CrudBase):
    def pillar(self, slug="education", **kw):
        return self.client_main.post(A + "pillars/", {"slug": slug, "label": slug.title(), "color": "#E77A22", "icon": "*", **kw}, format="json")

    def test_create_edit_delete_a_pillar_and_the_public_list_follows(self):
        r = self.pillar()
        self.assertEqual(r.status_code, 201, r.content)
        pk = r.json()["id"]
        self.assertEqual([p["label"] for p in public("pillars/").json()], ["Education"])
        self.assertEqual(self.client_main.patch(f"{A}pillars/{pk}/", {"label": "Learning"}, format="json").status_code, 200)
        self.assertEqual(public("pillars/").json()[0]["label"], "Learning")  # the public cache was refreshed
        self.assertEqual(self.client_main.delete(f"{A}pillars/{pk}/").status_code, 204)
        self.assertEqual(public("pillars/").json(), [])
        self.assertEqual((self.audited("pillar.create"), self.audited("pillar.update"), self.audited("pillar.delete")), (1, 1, 1))

    def test_pillar_validation(self):
        self.assertEqual(self.pillar(color="red").status_code, 400)
        self.assertEqual(self.pillar(color="#12345").status_code, 400)
        self.assertEqual(self.pillar(slug="has space").status_code, 400)
        self.pillar()
        self.assertGreaterEqual(self.pillar().status_code, 400)  # the id is unique
        self.assertEqual(PillarDef.objects.count(), 1)

    def test_a_pillars_id_cannot_change(self):
        pk = self.pillar().json()["id"]
        self.assertEqual(self.client_main.patch(f"{A}pillars/{pk}/", {"slug": "other"}, format="json").status_code, 400)
        self.assertEqual(PillarDef.objects.get().slug, "education")

    def test_a_pillar_in_use_cannot_be_deleted(self):
        pk = self.pillar().json()["id"]
        Initiative.objects.create(title="T", pillar="education", location="L", lat=1, lng=1)
        r = self.client_main.delete(f"{A}pillars/{pk}/")
        self.assertEqual(r.status_code, 409, r.content)
        self.assertEqual(PillarDef.objects.count(), 1)

    def test_initiatives_need_a_real_pillar_and_real_coordinates(self):
        self.pillar()
        body = {"title": "Teaching Centre", "pillar": "education", "location": "Sundarpada", "lat": 20.29, "lng": 85.82, "description": "d"}
        self.assertEqual(self.client_main.post(A + "initiatives/", body, format="json").status_code, 201)
        self.assertEqual(public("initiatives/").json()[0]["title"], "Teaching Centre")
        for bad in ({"pillar": "nope"}, {"lat": 91}, {"lat": -91}, {"lng": 181}, {"lng": "x"}, {"title": ""}):
            r = self.client_main.post(A + "initiatives/", {**body, **bad}, format="json")
            self.assertEqual(r.status_code, 400, (bad, r.content))
        self.assertEqual(Initiative.objects.count(), 1)

    def test_markers_markup_is_stripped_and_edges_are_allowed(self):
        r = self.client_main.post(A + "map-markers/", {"lat": 90, "lng": -180, "type": "Health", "title": "<b>Camp</b>", "details": "ok"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(MapMarker.objects.get().title, "Camp")


class GrowthTests(CrudBase):
    def test_admin_can_backfill_a_month(self):
        r = self.client_main.post(A + "growth/", {"period": "2026-08", "totalMembers": 180, "activeVolunteers": 90, "missions": 5}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(public("growth/").json()[0]["month"], "Aug 2026")

    def test_validation(self):
        base = {"period": "2026-08", "totalMembers": 10, "activeVolunteers": 5, "missions": 1}
        for bad in ({"period": "2026-13"}, {"period": "2026-8"}, {"period": "Aug 2026"}, {"activeVolunteers": 11}, {"totalMembers": -1}):
            self.assertEqual(self.client_main.post(A + "growth/", {**base, **bad}, format="json").status_code, 400, bad)
        self.client_main.post(A + "growth/", base, format="json")
        self.assertGreaterEqual(self.client_main.post(A + "growth/", base, format="json").status_code, 400)  # one row per month
        self.assertEqual(GrowthPoint.objects.count(), 1)

    def test_snapshot_command_counts_members_active_volunteers_and_missions(self):
        from apps.accounts.models import MemberProfile
        already = MemberProfile.objects.count()  # the test fixture has a member of its own
        asha, bikram = make_member("Asha"), make_member("Bikram")
        make_member("Chitra")
        record_activity(asha, "mission", title="Teach", hours=2, status="VERIFIED")  # verified today: active
        record_activity(bikram, "mission", title="Waiting", hours=2)  # pending: not active
        record_activity(bikram, "mission", title="Old", hours=2, status="VERIFIED", occurred_on=dt.date.today() - dt.timedelta(days=90))
        Mission.objects.create(title="M", description="d", status="Ongoing", pillar="Education", location="Puri",
                               start_date=dt.date.today(), end_date=dt.date.today())
        out = StringIO()
        call_command("snapshot_growth", "--period", "2026-08", stdout=out)
        p = GrowthPoint.objects.get(period="2026-08")
        self.assertEqual((p.total_members, p.active_volunteers, p.missions), (already + 3, 1, 1))
        make_member("Dev")
        call_command("snapshot_growth", "--period", "2026-08", stdout=out)  # again: updates the same month
        self.assertEqual((GrowthPoint.objects.count(), GrowthPoint.objects.get().total_members), (1, already + 4))

    def test_snapshot_command_refuses_a_bad_month(self):
        for bad in ("2026-13", "Aug", "2026-8", "٢٠٢٦-٠٨"):
            with self.assertRaises(CommandError):
                call_command("snapshot_growth", "--period", bad, stdout=StringIO())
        self.assertEqual(GrowthPoint.objects.count(), 0)


class FieldContentTests(CrudBase):
    def setUp(self):
        super().setUp()
        self.mission = Mission.objects.create(title="Teach", description="d", status="Ongoing", pillar="Education", location="Puri",
                                              start_date=dt.date(2027, 1, 1), end_date=dt.date(2027, 2, 1))
        self.event = make_event("Drive")

    def test_brief_crud_and_limits(self):
        body = {"mission": self.mission.pk, "objective": "Run a circle", "route": ["Meet", "Teach"], "ready": ["Water"]}
        r = self.client_main.post(A + "mission-briefs/", body, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(MissionBrief.objects.get().route, ["Meet", "Teach"])
        self.assertGreaterEqual(self.client_main.post(A + "mission-briefs/", body, format="json").status_code, 400)  # one per mission
        other = Mission.objects.create(title="O", description="d", status="Ongoing", pillar="Health", location="x",
                                       start_date=dt.date(2027, 1, 1), end_date=dt.date(2027, 2, 1))
        for bad in ({"route": ["x"] * 13}, {"route": ["x" * 201]}, {"route": "not a list"}, {"objective": ""}, {"mission": 99999}):
            r = self.client_main.post(A + "mission-briefs/", {**body, "mission": other.pk, **bad}, format="json")
            self.assertEqual(r.status_code, 400, (bad, r.content))
        self.assertEqual(MissionBrief.objects.count(), 1)

    def test_brief_text_is_plain_text(self):
        r = self.client_main.post(A + "mission-briefs/", {"mission": self.mission.pk, "objective": "<script>x</script>Go", "route": ["<b>Meet</b>"]}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        b = MissionBrief.objects.get()
        self.assertNotIn("<", b.objective + "".join(b.route))

    def test_dispatch_one_per_event(self):
        body = {"event": self.event.pk, "tag": "Green drive", "verb": "Board the bus", "note": "Bus at 6:30"}
        self.assertEqual(self.client_main.post(A + "event-dispatch/", body, format="json").status_code, 201)
        self.assertGreaterEqual(self.client_main.post(A + "event-dispatch/", body, format="json").status_code, 400)
        self.assertEqual(EventDispatch.objects.count(), 1)

    def test_wire_crud_and_kind_is_checked(self):
        self.assertEqual(self.client_main.post(A + "live-wire/", {"kind": "win", "place": "SUM", "text": "Two donors came"}, format="json").status_code, 201)
        self.assertEqual(self.client_main.post(A + "live-wire/", {"kind": "gossip", "text": "x"}, format="json").status_code, 400)
        self.assertEqual(self.client_main.post(A + "live-wire/", {"kind": "win", "text": "x" * 301}, format="json").status_code, 400)
        self.assertEqual(WireItem.objects.count(), 1)

    def test_teaching_sessions_filter_and_refresh_the_public_log(self):
        other = make_event("Other")
        for ev in (self.event, other):
            r = self.client_main.post(A + "teaching-sessions/", {"event": ev.pk, "date": timezone.localdate().isoformat(), "village": "Sundarpada",
                                                                 "subject": "Maths", "children": 30, "volunteers": 4, "status": "DONE"}, format="json")
            self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self.client_main.get(A + "teaching-sessions/", {"event": self.event.pk}).json()["count"], 1)
        self.assertEqual(self.client_main.get(A + "teaching-sessions/", {"event": "x"}).status_code, 400)
        self.assertEqual(public("teaching-log/", event=self.event.pk).json()["children"], 30)
        bad = {"event": self.event.pk, "date": "2027-01-01", "village": "V", "subject": "S", "children": 5001}
        self.assertEqual(self.client_main.post(A + "teaching-sessions/", bad, format="json").status_code, 400)
        self.assertEqual(TeachingSession.objects.count(), 2)


class SOSRespondersTests(CrudBase):
    def setUp(self):
        super().setUp()
        self.alert = SOSAlert.objects.create(active=True, type="Blood", message="O- needed", location="SUM")
        self.url = f"{A}sos/{self.alert.pk}/responders/"

    def respond(self, name, blood):
        m = make_member(name, blood_group=blood)
        APIClient().force_authenticate(m.user)
        c = APIClient()
        c.force_authenticate(m.user)
        self.assertEqual(c.post(f"/api/v1/sos/{self.alert.pk}/respond/").status_code, 201)
        return m

    def test_the_main_admin_sees_who_is_ready_with_blood_group_oldest_first(self):
        self.respond("Aditya Rao", "O-")
        self.respond("Rohan Mishra", "")
        body = self.client_main.get(self.url).json()
        self.assertEqual(body["count"], 2)
        self.assertEqual([(r["name"], r["bloodGroup"]) for r in body["results"]], [("Aditya Rao", "O-"), ("Rohan Mishra", None)])
        self.assertEqual(set(body["results"][0]), {"id", "name", "bloodGroup", "respondedAt"})  # no phone, no registration number

    def test_only_the_main_admin(self):
        self.respond("Aditya Rao", "O-")
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            self.assertEqual(self.as_user(self.users[role]).get(self.url).status_code, 403, role)
        self.assertEqual(self.anon.get(self.url).status_code, 401)

    def test_unknown_alert(self):
        self.assertEqual(self.client_main.get(f"{A}sos/99999/responders/").status_code, 404)

    def test_the_list_is_paginated(self):
        for i in range(25):
            SOSResponse.objects.create(alert=self.alert, member=make_member(f"M{i}").user)
        body = self.client_main.get(self.url).json()
        self.assertEqual((body["count"], len(body["results"])), (25, 20))


class LegendResetTests(CrudBase):
    RESET = A + "legends/annual-reset/"

    def setUp(self):
        super().setUp()
        self.now = timezone.localdate()
        from ..cohort import cohort_for
        self.current = cohort_for(self.now)
        self.next = f"{int(self.current[:4]) + 1}-{(int(self.current[:4]) + 2) % 100:02d}"

    def test_reset_stamps_this_years_legends_and_starts_a_new_year(self):
        Legend.objects.create(name="Ananya", org="ITER")
        Legend.objects.create(name="Rohan", org="ITER")
        r = self.client_main.post(self.RESET, {"newYear": self.next}, format="json")
        self.assertEqual((r.status_code, r.json()), (200, {"previousYear": self.current, "currentYear": self.next, "archived": 2}))
        self.assertEqual(public("legends/").json(), [])  # the new year starts empty
        self.assertEqual(sorted(x["name"] for x in public("legends/", year=self.current).json()), ["Ananya", "Rohan"])
        self.assertEqual(len(public("legends/", scope="all").json()), 2)  # still on the all-time wall
        self.assertEqual(PlatformSetting.objects.get().legends_year, self.next)
        self.assertEqual(self.audited("legend.annual_reset"), 1)

    def test_new_legends_after_the_reset_belong_to_the_new_year(self):
        self.client_main.post(self.RESET, {"newYear": self.next}, format="json")
        self.client_main.post(A + "legends/", {"name": "Fresh", "org": "ITER"}, format="json")
        self.assertEqual([x["name"] for x in public("legends/").json()], ["Fresh"])

    def test_bad_resets_change_nothing(self):
        Legend.objects.create(name="Ananya", org="ITER")
        for body in ({"newYear": self.current}, {"newYear": "2000-01"}, {"newYear": "2027-29"}, {"newYear": "x"}, {"newYear": ""}, {}):
            r = self.client_main.post(self.RESET, body, format="json")
            self.assertEqual(r.status_code, 400, (body, r.content))
        self.assertEqual((Legend.objects.get().cohort, PlatformSetting.objects.filter(legends_year__gt="").count()), ("", 0))
        self.assertEqual(self.audited("legend.annual_reset"), 0)

    def test_a_year_cannot_be_reset_twice(self):
        self.client_main.post(self.RESET, {"newYear": self.next}, format="json")
        self.assertEqual(self.client_main.post(self.RESET, {"newYear": self.next}, format="json").status_code, 400)

    def test_only_the_main_admin(self):
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            self.assertEqual(self.as_user(self.users[role]).post(self.RESET, {"newYear": self.next}, format="json").status_code, 403, role)
        self.assertEqual(self.anon.post(self.RESET, {"newYear": self.next}, format="json").status_code, 401)
        self.assertEqual(PlatformSetting.objects.count(), 0)

    def test_a_legends_year_is_checked_when_saved_and_the_setting_is_read_only(self):
        r = self.client_main.post(A + "legends/", {"name": "X", "org": "O", "cohort": "2026-29"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client_main.patch(A + "settings/", {"legendsYear": "2099-00"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(PlatformSetting.load().legends_year, "")  # only the reset moves it


class SiteContentTests(CrudBase):
    def put(self, key, data, **kw):
        return self.client_main.put(f"{A}site-content/{key}/", {"data": data, **kw}, format="json")

    def test_save_and_the_public_page_follows(self):
        r = self.put("about-contact", {"email": "hello@soa.example", "phone": "+91 674 000 0000"}, placeholder=False)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(public("site-content/").json()["about-contact"], {"data": {"email": "hello@soa.example", "phone": "+91 674 000 0000"}, "placeholder": False})
        self.put("about-contact", {"email": "new@soa.example"}, placeholder=True)  # replaces the section
        self.assertEqual(public("site-content/").json()["about-contact"]["data"], {"email": "new@soa.example"})
        self.assertEqual(SiteContent.objects.count(), 1)
        self.assertEqual(self.audited("site_content.update"), 2)

    def test_the_live_impact_card_text_can_be_saved_and_is_public(self):
        cards = [{"id": "people", "tag": "Community", "title": "Lives changed", "subtext": "Across Odisha"}]
        self.assertEqual(self.put("impact-cards", cards, placeholder=False).status_code, 200)
        self.assertEqual(public("site-content/").json()["impact-cards"]["data"], cards)
        self.assertEqual(self.put("impact-cards", {"not": "a list"}).status_code, 400)
        self.assertEqual(self.put("impact-cards", [{"id": "people", "title": "<b>x</b>"}]).status_code, 400)
        self.assertEqual(public("site-content/").json()["impact-cards"]["data"], cards)  # the bad saves changed nothing

    def test_the_list_shows_every_section_saved_or_not(self):
        self.put("why-realities", [{"title": "x"}])
        rows = {r["key"]: r for r in self.client_main.get(A + "site-content/").json()}
        self.assertEqual(len(rows), 13)
        self.assertEqual((rows["why-realities"]["saved"], rows["about-team"]["saved"], rows["about-team"]["placeholder"]), (True, False, True))

    def test_only_known_sections(self):
        self.assertEqual(self.put("made-up", {}).status_code, 404)
        self.assertEqual(self.client_main.get(A + "site-content/made-up/").status_code, 404)
        self.assertEqual(SiteContent.objects.count(), 0)

    def test_unsafe_or_wrong_content_is_refused_and_nothing_is_saved(self):
        bad = [
            ("about-contact", {"email": "<script>alert(1)</script>"}),
            ("about-contact", {"email": "<img src=x onerror=alert(1)>"}),
            ("about-contact", {"link": "javascript:alert(1)"}),
            ("about-contact", {"link": "  DATA:text/html;base64,AAAA"}),
            ("about-contact", {"bad key": "x"}),
            ("about-contact", {"x" * 3000: "y"}),
            ("about-contact", {"a": "x" * 2001}),
            ("about-contact", ["a list, not an object"]),
            ("why-realities", {"an": "object, not a list"}),
            ("why-hero-video", ["not text"]),
            ("why-realities", [[[[[[["too deep"]]]]]]]),
            ("why-realities", [{"t": "x"}] * 61),
            ("why-realities", [{"t": "ctl\x07char"}]),
            ("about-contact", {"a": {"b": {"c": {"d": {"e": {"f": "deep"}}}}}}),
            ("why-realities", ["y" * 1900] * 12),  # over the size limit
        ]
        for key, data in bad:
            r = self.put(key, data)
            self.assertEqual(r.status_code, 400, (key, str(data)[:60], r.content))
        self.assertEqual(SiteContent.objects.count(), 0)

    def test_a_less_than_sign_in_plain_text_is_fine(self):
        self.assertEqual(self.put("why-principles", [{"text": "Fewer than 5 < 10 people"}]).status_code, 200)

    def test_main_admin_only(self):
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            self.assertEqual(self.as_user(self.users[role]).put(f"{A}site-content/about-contact/", {"data": {}}, format="json").status_code, 403, role)
        self.assertEqual(self.anon.put(f"{A}site-content/about-contact/", {"data": {}}, format="json").status_code, 401)
        self.assertEqual(SiteContent.objects.count(), 0)


class AnalyticsAndActivityTests(CrudBase):
    def test_pillar_totals_and_routes(self):
        asha = make_member("Asha")
        record_activity(asha, "mission", title="Plant", pillar="Environment", hours=3, status="VERIFIED")
        record_activity(asha, "mission", title="Teach", pillar="Education", hours=2.5, status="VERIFIED")
        record_activity(asha, "mission", title="Waiting", pillar="Education", hours=4)  # pending: not counted
        for route, n in (("events", 3), ("about", 1)):
            RouteView.objects.create(route=route, day=timezone.localdate(), views=n)
        RouteView.objects.create(route="events", day=timezone.localdate() - dt.timedelta(days=45), views=999)  # outside the 30 days
        body = self.client_main.get(A + "analytics/").json()
        self.assertEqual(len(body["pillarEngagement"]), 8)
        engagement = {p["name"]: p["value"] for p in body["pillarEngagement"]}
        hours = {p["pillar"]: p["hours"] for p in body["pillarHours"]}
        self.assertEqual((engagement["Environment"], engagement["Education"], engagement["Health"]), (1, 1, 0))
        self.assertEqual((hours["Environment"], hours["Education"], hours["Health"]), (3.0, 2.5, 0.0))
        self.assertEqual(body["topRoutes"], [{"name": "Events Page", "views": 3}, {"name": "About", "views": 1}])

    def test_it_never_scans_the_ledger_or_members(self):
        asha = make_member("Asha")
        for i in range(30):
            record_activity(asha, "mission", title=f"T{i}", pillar="Health", hours=1, status="VERIFIED", occurred_on=dt.date(2027, 1, 1) + dt.timedelta(days=i))
        with self.assertNumQueries(2):  # pillar totals, route totals (no token lookup: the test signs in with force_authenticate)
            self.client_main.get(A + "analytics/")

    def test_main_admin_only(self):
        for path in ("analytics/", "activity/"):
            for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
                self.assertEqual(self.as_user(self.users[role]).get(A + path).status_code, 403, (path, role))
            self.assertEqual(self.anon.get(A + path).status_code, 401)

    def test_activity_feed_is_newest_first_and_capped(self):
        for i in range(40):
            AuditLog.objects.create(actor=self.main, action="event.create", target=f"event:{i}")
        feed = self.client_main.get(A + "activity/").json()
        self.assertEqual(len(feed), 30)
        self.assertEqual((feed[0]["target"], feed[0]["kind"], feed[0]["action"]), ("event:39", "event", "event.create"))
        self.assertEqual(set(feed[0]), {"id", "actor", "action", "kind", "target", "createdAt"})
        self.assertEqual(feed[0]["actor"], "Main admin")  # a role label or a display name, never a login e-mail

    def test_public_cache_is_not_involved(self):
        cache.clear()
        self.assertEqual(self.client_main.get(A + "analytics/").status_code, 200)


class TeamTests(CrudBase):
    """"Meet Our Team" on the About page: photo, name, designation and one of three fixed groups."""
    URL = A + "team/"

    def photo(self):
        buf = io.BytesIO()
        Image.new("RGB", (8, 8), "blue").save(buf, "PNG")
        return SimpleUploadedFile("p.png", buf.getvalue(), content_type="image/png")

    def add(self, name="Asha Rao", designation="Coordinator", group="Core Committee", **extra):
        return self.client_main.post(self.URL, {"name": name, "designation": designation, "group": group, **extra}, format="json")

    def test_add_people_with_a_photo_and_the_public_page_follows_in_order(self):
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            first = self.client_main.post(
                self.URL, {"name": "Dr. Rao", "designation": "Faculty Advisor", "group": "Leadership & Faculty Advisors", "photo": self.photo()}, format="multipart")
            self.assertEqual(first.status_code, 201, first.content)
            self.assertIn("/media/team/", first.json()["photo"])
        second = self.add("Ravi K", "Media Lead", "Design Team")
        self.assertEqual((first.json()["order"], second.json()["order"]), (0, 1))  # new people go to the end
        people = public("team/").json()
        self.assertEqual([(p["name"], p["role"], p["group"]) for p in people],
                         [("Dr. Rao", "Faculty Advisor", "Leadership & Faculty Advisors"), ("Ravi K", "Media Lead", "Design Team")])
        self.assertIn("/media/team/", people[0]["photo"])
        self.assertEqual(people[1]["photo"], "")  # the photo is optional
        self.assertEqual(self.audited("team.create"), 2)

    def test_name_designation_and_group_are_required(self):
        for body in ({"designation": "x", "group": "core"}, {"name": "x", "group": "core"}, {"name": "x", "designation": "y"},
                     {"name": " ", "designation": "y", "group": "core"}, {"name": "x", "designation": "y", "group": " "},
                     {"name": "x", "designation": "y", "group": "<b></b>"}, {"name": "x", "designation": "y", "group": "g" * 121},
                     {"name": "x" * 121, "designation": "y", "group": "core"}):
            with self.subTest(body=body):
                self.assertEqual(self.client_main.post(self.URL, body, format="json").status_code, 400)
        self.assertEqual(TeamMember.objects.count(), 0)

    def test_edit_delete_and_text_is_plain(self):
        pk = self.add("<b>Asha</b> Rao").json()["id"]
        self.assertEqual(TeamMember.objects.get(pk=pk).name, "Asha Rao")
        r = self.client_main.patch(f"{self.URL}{pk}/", {"designation": "Faculty Advisor", "group": "Advisors"}, format="json")
        self.assertEqual((r.status_code, public("team/").json()[0]["group"]), (200, "Advisors"))
        self.assertEqual(self.client_main.delete(f"{self.URL}{pk}/").status_code, 204)
        self.assertEqual(public("team/").json(), [])
        self.assertEqual((self.audited("team.update"), self.audited("team.delete")), (1, 1))

    def test_a_group_can_be_renamed_and_a_new_one_added_by_typing_its_name(self):
        a = self.add("A", group="Core Committee").json()["id"]
        b = self.add("B", group="Core Committee").json()["id"]
        c = self.add("C", group="Volunteers Council").json()["id"]  # a new group, just by naming it
        r = self.client_main.post(self.URL + "rename-group/", {"fromName": "Core Committee", "to": "Student Leads"}, format="json")
        self.assertEqual((r.status_code, r.json()["moved"]), (200, 2), r.content)
        groups = {p["name"]: p["group"] for p in public("team/").json()}
        self.assertEqual(groups, {"A": "Student Leads", "B": "Student Leads", "C": "Volunteers Council"})
        # an existing name merges the two groups
        self.client_main.post(self.URL + "rename-group/", {"fromName": "Volunteers Council", "to": "Student Leads"}, format="json")
        self.assertEqual({p["group"] for p in public("team/").json()}, {"Student Leads"})
        self.assertEqual(self.audited("team.rename_group"), 2)
        self.assertEqual(sorted(TeamMember.objects.values_list("pk", flat=True)), sorted([a, b, c]))

    def test_bad_renames_change_nothing(self):
        self.add("A", group="Core Committee")
        for body in ({"fromName": "No such group", "to": "X"}, {"fromName": "Core Committee", "to": " "},
                     {"fromName": "Core Committee", "to": "<b></b>"}, {"fromName": "Core Committee", "to": "g" * 121},
                     {"fromName": "Core Committee"}, {"to": "X"}):
            self.assertEqual(self.client_main.post(self.URL + "rename-group/", body, format="json").status_code, 400, body)
        self.assertEqual(public("team/").json()[0]["group"], "Core Committee")
        self.assertEqual(self.audited("team.rename_group"), 0)
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            r = self.as_user(self.users[role]).post(self.URL + "rename-group/", {"fromName": "Core Committee", "to": "X"}, format="json")
            self.assertEqual(r.status_code, 403, role)
        self.assertEqual(self.anon.post(self.URL + "rename-group/", {"fromName": "Core Committee", "to": "X"}, format="json").status_code, 401)

    def test_reorder_is_all_or_nothing(self):
        ids = [self.add(f"P{i}").json()["id"] for i in range(3)]
        r = self.client_main.post(self.URL + "reorder/", {"ids": list(reversed(ids))}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual([p["name"] for p in public("team/").json()], ["P2", "P1", "P0"])
        for bad in ({"ids": ids[:2]}, {"ids": ids + [99999]}, {"ids": [ids[0], ids[0], ids[1]]}, {"ids": []}):
            self.assertEqual(self.client_main.post(self.URL + "reorder/", bad, format="json").status_code, 400, bad)
        self.assertEqual([p["name"] for p in public("team/").json()], ["P2", "P1", "P0"])
        self.assertEqual(self.audited("team.reorder"), 1)

    def test_only_the_main_admin_can_change_the_team(self):
        for role in (roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN, roles.MEMBER):
            self.assertEqual(self.as_user(self.users[role]).post(self.URL, {"name": "x", "designation": "y", "group": "core"}, format="json").status_code, 403, role)
        self.assertEqual(self.anon.post(self.URL, {"name": "x", "designation": "y", "group": "core"}, format="json").status_code, 401)
        self.assertEqual(TeamMember.objects.count(), 0)


class ImageUploadRulesTests(CrudBase):
    """Admin image uploads: only real JPEG / PNG / WebP / GIF pictures of a sane size are accepted."""
    URL = A + "gallery/"

    def upload(self, fmt, name, size=(8, 8)):
        buf = io.BytesIO()
        Image.new("RGB", size, "green").save(buf, fmt)
        return self.client_main.post(
            self.URL, {"title": "T", "category": "Health", "image": SimpleUploadedFile(name, buf.getvalue(), content_type="image/png")},
            format="multipart")

    def test_real_pictures_in_the_four_formats_are_accepted(self):
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            for fmt, name in (("PNG", "a.png"), ("JPEG", "a.jpg"), ("WEBP", "a.webp"), ("GIF", "a.gif")):
                with self.subTest(fmt):
                    self.assertEqual(self.upload(fmt, name).status_code, 201, fmt)

    def test_other_picture_formats_are_refused_even_if_named_png(self):
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            for fmt in ("BMP", "TIFF", "ICO"):
                with self.subTest(fmt):
                    r = self.upload(fmt, "innocent.png", size=(16, 16))
                    self.assertEqual(r.status_code, 400, (fmt, r.content))

    def test_not_a_picture_at_all_is_refused(self):
        for name, data in (("x.png", b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"),
                           ("x.png", b"MZ" + bytes([0x90, 0x00]) + b" this is a program"), ("x.png", b"")):
            with self.subTest(data=data[:12]):
                r = self.client_main.post(self.URL, {"title": "T", "category": "Health", "image": SimpleUploadedFile(name, data, content_type="image/png")},
                                          format="multipart")
                self.assertEqual(r.status_code, 400, r.content)

    def test_a_picture_with_too_many_pixels_is_refused(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp), mock.patch("apps.content.validators.MAX_IMAGE_PIXELS", 50):
            self.assertEqual(self.upload("PNG", "big.png", size=(8, 8)).status_code, 400)  # 64 pixels > 50
            self.assertEqual(self.upload("PNG", "ok.png", size=(7, 7)).status_code, 201)  # 49 pixels

    def test_a_file_over_5_mb_is_refused(self):
        big = SimpleUploadedFile("big.png", bytes([0x89]) + b"PNG" + b"0" * (5 * 1024 * 1024 + 10), content_type="image/png")
        r = self.client_main.post(self.URL, {"title": "T", "category": "Health", "image": big}, format="multipart")
        self.assertEqual(r.status_code, 400)
