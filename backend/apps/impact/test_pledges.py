import io
from datetime import timedelta
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.content.models import SkillRequest
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member

from . import catalog
from .models import Contribution, PledgeEntry, SkillOffer
from .services import MAX_PENDING, record_activity

CH, PL, SK, OF = ("/api/v1/member/challenges/", "/api/v1/member/pledges/", "/api/v1/member/skill-requests/", "/api/v1/member/skill-offers/")
QUEUE = "/api/v1/admin/verification/"
PROOF = "Photo log of seven days without single-use plastic."


def _tiny_jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), (10, 20, 30)).save(buf, format="JPEG")
    return buf.getvalue()
SKILL_ROWS = [
    ("Coding", "Attendance export script for local admins", "JAAGO Tech Cell", "6–8 hrs", "Remote", "30 Nov"),
    ("Design", "Poster set for the winter clothes drive", "Media team", "3–4 hrs", "Remote", "22 Nov"),
    ("Photography", "Document the Sunday health camp", "Health pillar", "4 hrs", "On-site", "24 Nov"),
    ("Teaching", "Weekend maths circle for Class 6–8", "Bright Minds", "2 hrs / week", "On-site", "Ongoing"),
    ("Content writing", "Write 3 success stories for the newsletter", "Communications", "3 hrs", "Remote", "28 Nov"),
    ("Teaching", "Digital literacy basics for women SHG", "Women Empowerment", "2 hrs / session", "Hybrid", "5 Dec"),
]


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.asha, self.bikram = make_member("Asha Rout"), make_member("Bikram Das")
        self.c, self.cb = client_for(self.asha.user), client_for(self.bikram.user)
        self.admin = client_for(make_admin())
        for pk, (skill, title, org, effort, mode, deadline) in enumerate(SKILL_ROWS, start=1):
            SkillRequest.objects.create(pk=pk, skill=skill, title=title, org=org, effort=effort, mode=mode, deadline=deadline)

    def take(self, client=None, ref="ch1"):
        return (client or self.c).post(PL, {"challengeId": ref}, format="json")

    def proof(self, pk, text=PROOF, client=None, photo=True):
        data = {"proof": text}
        if photo is not False:
            data["photo"] = SimpleUploadedFile("proof.jpg", photo if isinstance(photo, bytes) else _tiny_jpeg(), content_type="image/jpeg")
        return (client or self.c).post(f"{PL}{pk}/proof/", data, format="multipart")

    def decide(self, contribution_id, action="approve"):
        return self.admin.post(f"{QUEUE}{contribution_id}/{action}/")


class CatalogTests(Base):
    def test_the_challenges_and_requests_the_frontend_shows(self):
        ch = self.c.get(CH).json()["challenges"]
        self.assertEqual([c["id"] for c in ch], ["ch1", "ch2", "ch3"])
        self.assertEqual(ch[0], {"id": "ch1", "title": "7-day no single-use plastic", "days": 7, "cause": "Environment",
                                 "proof": "Share a photo log; a coordinator verifies it."})
        sk = self.c.get(SK).json()["requests"]
        self.assertEqual([s["id"] for s in sk], ["1", "2", "3", "4", "5", "6"])
        self.assertEqual(set(sk[0]), {"id", "skill", "title", "org", "effort", "mode", "deadline"})

    def test_members_only(self):
        for url in (CH, SK, PL, OF):
            self.assertEqual(client_for(make_admin()).get(url).status_code, 403)
            self.assertIn(APIClient().get(url).status_code, (401, 403))


class TakePledgeTests(Base):
    def test_taking_a_pledge(self):
        r = self.take()
        self.assertEqual(r.status_code, 201)
        p = r.json()
        self.assertEqual((p["challengeId"], p["title"], p["days"], p["cause"], p["status"], p["step"], p["daysLeft"], p["proof"], p["proofSentAt"]),
                         ("ch1", "7-day no single-use plastic", 7, "Environment", "doing", 1, 7, None, None))
        self.assertEqual(p["proofHint"], "Share a photo log; a coordinator verifies it.")
        e = PledgeEntry.objects.get()
        self.assertEqual(e.member, self.asha)
        # 7 days minus the moment it took to save (zero on a coarse clock, so allow exactly 7 days)
        self.assertTrue(timedelta(days=6, hours=23) < e.due_at - e.taken_at <= timedelta(days=7))

    def test_the_title_and_deadline_come_from_the_catalog_never_the_client(self):
        r = self.c.post(PL, {"challengeId": "ch1", "title": "Easy one", "days": 1, "dueAt": "2020-01-01"}, format="json")
        self.assertEqual((r.json()["title"], r.json()["days"]), ("7-day no single-use plastic", 7))

    def test_unknown_or_bad_challenges(self):
        self.assertEqual(self.take(ref="ch99").status_code, 404)
        self.assertEqual(self.c.post(PL, {}, format="json").status_code, 400)
        self.assertEqual(self.c.post(PL, {"challengeId": "x" * 21}, format="json").status_code, 400)
        self.assertFalse(PledgeEntry.objects.exists())

    def test_each_pledge_only_once(self):
        self.take()
        r = self.take()
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already took this pledge."))
        self.assertEqual(self.take(self.cb).status_code, 201)  # another member can take it
        with self.assertRaises(IntegrityError), transaction.atomic():
            PledgeEntry.objects.create(member=self.asha, challenge_ref="ch1", title="x", days=1, due_at=timezone.now())

    def test_at_most_five_open_pledges(self):
        extra = {f"x{i}": {"id": f"x{i}", "title": f"Extra {i}", "days": 5, "cause": "Health", "proof": "n/a"} for i in range(4)}
        with mock.patch.dict(catalog.CHALLENGES, extra):
            for ref in ("ch1", "ch2", "ch3", "x0", "x1"):
                self.assertEqual(self.take(ref=ref).status_code, 201, ref)
            r = self.take(ref="x2")
            self.assertEqual((r.status_code, r.json()["error"]), (409, "You are already doing 5 pledges. Finish one first."))
            PledgeEntry.objects.filter(challenge_ref="ch1").update(due_at=timezone.now() - timedelta(days=1))  # one lapses
            self.assertEqual(self.take(ref="x2").status_code, 201)

    def test_my_pledges_are_private_and_newest_first(self):
        self.take(ref="ch1")
        self.take(ref="ch2")
        self.take(self.cb, ref="ch3")
        self.assertEqual([p["challengeId"] for p in self.c.get(PL).json()["pledges"]], ["ch2", "ch1"])
        self.assertEqual([p["challengeId"] for p in self.cb.get(PL).json()["pledges"]], ["ch3"])

    def test_taking_is_rate_limited(self):
        codes = [self.c.post(PL, {}, format="json").status_code for _ in range(62)]
        self.assertIn(429, codes[60:])


class ProofTests(Base):
    def setUp(self):
        super().setUp()
        self.pledge = self.take().json()

    def test_sending_proof_puts_it_in_the_queue_for_a_coordinator(self):
        r = self.proof(self.pledge["id"])
        self.assertEqual(r.status_code, 200)
        p = r.json()
        self.assertEqual((p["status"], p["step"], p["proof"], p["daysLeft"]), ("proof_sent", 2, PROOF, 0))
        self.assertIsNotNone(p["proofSentAt"])
        c = Contribution.objects.get()
        self.assertEqual((c.kind, c.source, c.status, c.pillar, c.title, c.member), ("campaign", "pledge", "PENDING", "Environment", "7-day no single-use plastic", self.asha))
        row = self.admin.get(QUEUE).json()["results"][0]
        self.assertEqual((row["type"], row["title"], row["details"], row["submittedBy"]), ("photo", "7-day no single-use plastic", f"Proof: {PROOF}", "Asha Rout"))
        self.assertTrue(row["proofPhoto"])

    def test_verified_is_the_fourth_step_and_it_counts_on_the_profile(self):
        self.proof(self.pledge["id"])
        self.decide(Contribution.objects.get().pk)
        p = self.c.get(PL).json()["pledges"][0]
        self.assertEqual((p["status"], p["step"]), ("verified", 3))
        impact = self.c.get("/api/v1/member/impact/").json()
        self.assertEqual(impact["pillarCounts"]["Environment"], 1)  # the mandala petal fills
        self.assertEqual(impact["recent"][0]["verifiedBy"], "Pledge proof")

    def test_a_proof_a_coordinator_does_not_accept(self):
        self.proof(self.pledge["id"])
        self.decide(Contribution.objects.get().pk, "reject")
        self.assertEqual(self.c.get(PL).json()["pledges"][0]["status"], "not_accepted")
        self.assertEqual(self.c.get("/api/v1/member/impact/").json()["pillarCounts"]["Environment"], 0)

    def test_the_proof_is_validated(self):
        for bad in ("", "   ", "too short", "x" * 301, "<script>alert(1)</script> and more text", "Null\x00 byte in the proof text"):
            self.assertEqual(self.proof(self.pledge["id"], bad).status_code, 400, bad)
        self.assertEqual(self.proof(self.pledge["id"], "x" * 300).status_code, 200)  # the limit itself is allowed

    def test_a_photo_is_required(self):
        r = self.proof(self.pledge["id"], photo=False)
        self.assertEqual(r.status_code, 400)
        self.assertFalse(PledgeEntry.objects.get().proof_photo)

    def test_the_photo_must_be_a_real_image(self):
        r = self.proof(self.pledge["id"], photo=b"not actually a jpeg")
        self.assertEqual(r.status_code, 400)
        self.assertFalse(Contribution.objects.exists())

    def test_only_once(self):
        self.proof(self.pledge["id"])
        r = self.proof(self.pledge["id"])
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already sent your proof."))
        self.assertEqual(Contribution.objects.count(), 1)

    def test_not_after_the_deadline(self):
        PledgeEntry.objects.update(due_at=timezone.now() - timedelta(minutes=1))
        r = self.proof(self.pledge["id"])
        self.assertEqual((r.status_code, r.json()["error"]), (409, "The deadline for this pledge has passed."))
        self.assertEqual(self.c.get(PL).json()["pledges"][0]["status"], "expired")
        self.assertFalse(Contribution.objects.exists())

    def test_the_last_minute_still_counts(self):
        PledgeEntry.objects.update(due_at=timezone.now() + timedelta(minutes=1))
        self.assertEqual(self.proof(self.pledge["id"]).status_code, 200)

    def test_nobody_else_can_send_proof_for_my_pledge(self):
        self.assertEqual(self.proof(self.pledge["id"], client=self.cb).status_code, 404)
        self.assertEqual(self.proof(99999).status_code, 404)
        self.assertFalse(Contribution.objects.exists())

    def test_a_failed_send_leaves_nothing_behind(self):
        with mock.patch("apps.impact.pledges.record_activity", side_effect=RuntimeError("boom")):
            with self.assertRaises(RuntimeError):
                self.proof(self.pledge["id"])
        self.assertEqual((PledgeEntry.objects.get().proof_sent_at, Contribution.objects.count()), (None, 0))

    def test_the_waiting_list_cap_applies(self):
        Contribution.objects.bulk_create([Contribution(member=self.asha, kind="skill", title="x", occurred_on=timezone.localdate()) for _ in range(MAX_PENDING)])
        r = self.proof(self.pledge["id"])
        self.assertEqual((r.status_code, r.json()["error"]), (429, "You have too many items waiting for verification."))

    def test_days_left_counts_down(self):
        PledgeEntry.objects.update(due_at=timezone.now() + timedelta(days=2, hours=3))
        self.assertEqual(self.c.get(PL).json()["pledges"][0]["daysLeft"], 3)


class SkillOfferTests(Base):
    def test_offering_a_skill(self):
        r = self.c.post(OF, {"requestId": "2"}, format="json")
        self.assertEqual(r.status_code, 201)
        o = r.json()
        self.assertEqual((o["requestId"], o["title"], o["org"], o["skill"], o["status"]), ("2", "Poster set for the winter clothes drive", "Media team", "Design", "pending"))
        c = Contribution.objects.get()
        self.assertEqual((c.kind, c.status, c.member, c.title), ("skill", "PENDING", self.asha, "Poster set for the winter clothes drive"))

    def test_the_queue_shows_who_is_offering_what(self):
        self.c.post(OF, {"requestId": "1"}, format="json")
        row = self.admin.get(QUEUE).json()["results"][0]
        self.assertEqual((row["type"], row["details"], row["submittedBy"]), ("hours", "Skill offer for JAAGO Tech Cell: Attendance export script for local admins", "Asha Rout"))

    def test_approving_counts_as_a_skill_contribution(self):
        self.c.post(OF, {"requestId": "3"}, format="json")
        self.decide(Contribution.objects.get().pk)
        self.assertEqual(self.c.get(OF).json()["offers"][0]["status"], "verified")
        self.assertEqual(self.c.get("/api/v1/member/impact/").json()["stats"]["skills"], 1)

    def test_a_rejected_offer(self):
        self.c.post(OF, {"requestId": "3"}, format="json")
        self.decide(Contribution.objects.get().pk, "reject")
        self.assertEqual(self.c.get(OF).json()["offers"][0]["status"], "not_accepted")
        self.assertEqual(self.c.get("/api/v1/member/impact/").json()["stats"]["skills"], 0)

    def test_the_title_and_org_come_from_the_catalog(self):
        r = self.c.post(OF, {"requestId": "1", "title": "Anything", "org": "Anyone"}, format="json")
        self.assertEqual((r.json()["title"], r.json()["org"]), ("Attendance export script for local admins", "JAAGO Tech Cell"))

    def test_one_offer_per_request_and_unknown_requests(self):
        self.c.post(OF, {"requestId": "1"}, format="json")
        r = self.c.post(OF, {"requestId": "1"}, format="json")
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already sent an offer for this request."))
        self.assertEqual(Contribution.objects.count(), 1)  # the failed one left no ledger row behind
        self.assertEqual(self.c.post(OF, {"requestId": "99"}, format="json").status_code, 404)
        self.assertEqual(self.c.post(OF, {}, format="json").status_code, 400)
        self.assertEqual(self.cb.post(OF, {"requestId": "1"}, format="json").status_code, 201)

    def test_at_most_five_offers_waiting(self):
        for ref in ("1", "2", "3", "4", "5"):
            self.assertEqual(self.c.post(OF, {"requestId": ref}, format="json").status_code, 201, ref)
        r = self.c.post(OF, {"requestId": "6"}, format="json")
        self.assertEqual((r.status_code, r.json()["error"]), (409, "You already have 5 offers waiting. Wait for a coordinator first."))
        self.decide(Contribution.objects.filter(kind="skill").first().pk)  # one is dealt with
        self.assertEqual(self.c.post(OF, {"requestId": "6"}, format="json").status_code, 201)

    def test_only_plain_digit_ids_are_requests(self):
        for ref in ("abc", "٣", "1; DROP", "-1", "0", "9" * 12):  # none is a request, and none is an error
            r = self.c.post(OF, {"requestId": ref}, format="json")
            self.assertEqual(r.status_code, 404, ref)
        self.assertEqual(SkillOffer.objects.count(), 0)  # a refused offer leaves nothing behind

    def test_my_offers_are_private(self):
        self.c.post(OF, {"requestId": "1"}, format="json")
        self.assertEqual(len(self.c.get(OF).json()["offers"]), 1)
        self.assertEqual(self.cb.get(OF).json()["offers"], [])

    def test_the_waiting_list_cap_applies(self):
        Contribution.objects.bulk_create([Contribution(member=self.asha, kind="skill", title="x", occurred_on=timezone.localdate()) for _ in range(MAX_PENDING)])
        self.assertEqual(self.c.post(OF, {"requestId": "1"}, format="json").status_code, 429)

    def test_the_database_allows_one_offer_per_request(self):
        self.c.post(OF, {"requestId": "1"}, format="json")
        c2 = record_activity(self.asha, "skill", title="again")
        with self.assertRaises(IntegrityError), transaction.atomic():
            SkillOffer.objects.create(member=self.asha, request_ref="1", title="x", org="y", skill="z", contribution=c2)

    def test_only_members_can_offer_or_pledge(self):
        for c in (self.admin, client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)), APIClient()):
            self.assertIn(c.post(OF, {"requestId": "1"}, format="json").status_code, (401, 403))
            self.assertIn(c.post(PL, {"challengeId": "ch1"}, format="json").status_code, (401, 403))
        self.assertFalse(SkillOffer.objects.exists() or PledgeEntry.objects.exists())

    def test_the_queue_still_needs_few_queries_with_pledges_and_offers_in_it(self):
        for ref in ("1", "2", "3"):
            self.c.post(OF, {"requestId": ref}, format="json")
        p = self.take().json()
        self.proof(p["id"])
        with self.assertNumQueries(2):  # the count and the page: proofs and offers are joined in
            self.admin.get(QUEUE)
