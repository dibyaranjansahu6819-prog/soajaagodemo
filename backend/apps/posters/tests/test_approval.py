"""Tests for task 2.5 (poster approval)."""
from django.urls import reverse

from apps.accounts import roles
from apps.audit.models import AuditLog
from apps.content.models import Event
from apps.posters.models import PosterRequest

from .test_posters import PosterTests as _Base, body, image_file  # noqa: F401  (setUp helpers)


class ApprovalTests(_Base):
    """Reuses the 2.4 fixtures: users, token clients, in-memory storage, throttles off."""

    # the inherited 2.4 tests already ran in their own class; don't run them twice
    for _name in [n for n in dir(_Base) if n.startswith("test_")]:
        locals()[_name] = None
    del _name

    def setUp(self):
        super().setUp()
        self.main = self.as_user(self.users[roles.MAIN_ADMIN])

    def submit(self, client=None, **overrides):
        r = self.post(client, **overrides)
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()["id"]

    def aurl(self, kind, pid=None):
        return reverse(f"posters:admin-{kind}", args=[pid] if pid else None)

    def public_titles(self):
        return [e["title"] for e in self.anon_client().get(reverse("content_public:events")).json()["results"]]

    def anon_client(self):
        from rest_framework.test import APIClient
        return APIClient()

    # ------------------------------------------------------------ allowed
    def test_list_pending_then_approve_shows_in_public_events(self):
        pid = self.submit(headline="Approved Camp")
        done = self.submit(headline="Other")
        self.main.post(self.aurl("reject", done), {"reason": "No"}, format="json")
        listing = self.main.get(self.aurl("list")).json()
        self.assertEqual([p["id"] for p in listing["results"]], [pid])
        self.assertEqual(listing["results"][0]["submittedBy"], "Local admin")  # a role label: never the login e-mail
        self.assertNotIn("Approved Camp", self.public_titles())  # also primes the public cache

        r = self.main.post(self.aurl("approve", pid))
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["status"], "APPROVED")
        self.assertIn("Approved Camp", self.public_titles())  # cache cleared: visible at once

    def test_approve_maps_fields_and_links_event(self):
        pid = self.submit(headline="Camp", description="D", venue="V", contact="C", buttonLabel="Explore",
                          time="09:30", date="2999-02-03")
        self.main.post(self.aurl("approve", pid))
        poster = PosterRequest.objects.get(pk=pid)
        ev = poster.event
        self.assertEqual((ev.title, ev.description, ev.venue, ev.contact, ev.action_label),
                         ("Camp", "D", "V", "C", "Explore"))
        self.assertEqual(str(ev.date), "2999-02-03")
        self.assertEqual(str(ev.start_time), "09:30:00")
        self.assertEqual(ev.status, Event.Status.UPCOMING)
        self.assertEqual(ev.image.name, poster.image.name)
        self.assertEqual(poster.status, "APPROVED")
        self.assertEqual(poster.decided_by, self.users[roles.MAIN_ADMIN])
        self.assertIsNotNone(poster.decided_at)

    def test_reject_stores_reason_and_submitter_sees_it(self):
        pid = self.submit()
        r = self.main.post(self.aurl("reject", pid), {"reason": "<b>Blurry</b> image"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        mine = self.event.get(self.mine).json()["results"][0]
        self.assertEqual((mine["status"], mine["rejectReason"]), ("REJECTED", "Blurry image"))
        self.assertIsNotNone(mine["decidedAt"])
        self.assertEqual(Event.objects.count(), 0)

    def test_submitter_sees_approved_status(self):
        pid = self.submit()
        self.main.post(self.aurl("approve", pid))
        self.assertEqual(self.event.get(self.mine).json()["results"][0]["status"], "APPROVED")

    def test_status_filter_and_detail(self):
        pid = self.submit()
        self.main.post(self.aurl("approve", pid))
        self.assertEqual(self.main.get(self.aurl("list")).json()["count"], 0)
        self.assertEqual(self.main.get(self.aurl("list"), {"status": "approved"}).json()["count"], 1)
        self.assertEqual(self.main.get(self.aurl("list"), {"status": "bogus"}).status_code, 400)
        self.assertEqual(self.main.get(self.aurl("detail", pid)).json()["eventId"], Event.objects.get().pk)
        self.assertEqual(self.main.get(self.aurl("detail", 99999)).status_code, 404)

    # ------------------------------------------------------------ invalid input
    def test_reject_needs_valid_reason(self):
        pid = self.submit()
        for bad in ({}, {"reason": ""}, {"reason": "  <i></i> "}, {"reason": "x" * 301}):
            r = self.main.post(self.aurl("reject", pid), bad, format="json")
            self.assertEqual(r.status_code, 400, bad)
            self.assertIn("error", r.json())
        self.assertEqual(PosterRequest.objects.get().status, "PENDING")

    def test_approve_without_date_or_time_is_400(self):
        pid = self.submit(date="", time="")
        r = self.main.post(self.aurl("approve", pid))
        self.assertEqual(r.status_code, 400)
        self.assertEqual(PosterRequest.objects.get().status, "PENDING")
        self.assertEqual(Event.objects.count(), 0)

    # ------------------------------------------------------------ forbidden
    def test_every_admin_endpoint_refuses_other_roles(self):
        pid = self.submit()
        calls = [("get", self.aurl("list")), ("get", self.aurl("detail", pid)),
                 ("post", self.aurl("approve", pid)), ("post", self.aurl("reject", pid))]
        clients = {role: self.as_user(self.users[role])
                   for role in (roles.EVENT_ADMIN, roles.ATTENDANCE_ADMIN, roles.MEMBER)}
        for method, url in calls:
            for role, client in clients.items():
                self.assertEqual(getattr(client, method)(url, {"reason": "x"}, format="json").status_code, 403, (url, role))
            self.assertEqual(getattr(self.anon_client(), method)(url).status_code, 401, url)
        self.assertEqual(PosterRequest.objects.get().status, "PENDING")
        self.assertEqual(Event.objects.count(), 0)

    # ------------------------------------------------------------ second decision
    def test_second_decision_is_409_and_one_event(self):
        pid = self.submit()
        self.assertEqual(self.main.post(self.aurl("approve", pid)).status_code, 200)
        for r in (self.main.post(self.aurl("approve", pid)),
                  self.main.post(self.aurl("reject", pid), {"reason": "late"}, format="json")):
            self.assertEqual(r.status_code, 409)
            self.assertIn("error", r.json())
        self.assertEqual(Event.objects.count(), 1)
        self.assertEqual(PosterRequest.objects.get().status, "APPROVED")

        rid = self.submit()
        self.main.post(self.aurl("reject", rid), {"reason": "no"}, format="json")
        self.assertEqual(self.main.post(self.aurl("approve", rid)).status_code, 409)
        self.assertEqual(Event.objects.count(), 1)

    def test_approve_missing_poster_is_404(self):
        self.assertEqual(self.main.post(self.aurl("approve", 99999)).status_code, 404)

    # ------------------------------------------------------------ audit and queries
    def test_audit_row_per_decision(self):
        a, b = self.submit(), self.submit()
        self.main.post(self.aurl("approve", a))
        self.main.post(self.aurl("reject", b), {"reason": "no"}, format="json")
        self.main.post(self.aurl("approve", a))  # 409: must not log
        self.assertEqual(AuditLog.objects.get(action="poster.approve").target, f"poster:{a}")
        self.assertEqual(AuditLog.objects.get(action="poster.reject").target, f"poster:{b}")
        self.assertEqual(AuditLog.objects.get(action="poster.approve").actor, self.users[roles.MAIN_ADMIN])

    def test_pending_list_query_count_is_constant(self):
        for _ in range(3):
            self.submit()
        with self.assertNumQueries(2):  # count, rows (+ submitter join); no token lookup in a force_authenticate test
            self.assertEqual(self.main.get(self.aurl("list")).status_code, 200)
        for _ in range(3):
            self.submit()
        with self.assertNumQueries(2):
            self.main.get(self.aurl("list"))
