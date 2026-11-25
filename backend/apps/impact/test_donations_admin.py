from rest_framework.test import APIClient

from apps.accounts.models import User, Role, Team
from apps.accounts.testing import ApiTestCase, client_for, make_admin, make_member

from .models import Contribution, Donation
from .services import platform_totals, record_activity

URL = "/api/v1/admin/donations/"
QUEUE = "/api/v1/admin/verification/"


class Base(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.admin_user = make_admin()
        self.admin = client_for(self.admin_user)
        self.asha, self.bikram = make_member("Asha Rout"), make_member("Bikram Das")

    def donate(self, member, category="books", quantity=12, drop="Khandagiri community centre", status="PENDING", description=""):
        c = record_activity(member, "donation", title=f"{quantity} × {category}", source="desk", status=status,
                            verified_by=self.admin_user if status == "VERIFIED" else None)
        return Donation.objects.create(contribution=c, category=category, quantity=quantity, drop_point=drop, description=description)

    def rows(self, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        return self.admin.get(f"{URL}?{qs}").json()


class InventoryTests(Base):
    def test_the_row_matches_the_donations_table(self):
        d = self.donate(self.asha, "books", 12, "ITER desk", description="Class 6 maths")
        row = self.rows()["results"][0]
        self.assertEqual(row, {"id": d.id, "contributionId": d.contribution_id, "donor": "Asha Rout", "donorId": self.asha.jaago_id,
                               "category": "books", "categoryLabel": "Books", "quantity": 12, "description": "Class 6 maths",
                               "dropPoint": "ITER desk", "date": d.contribution.occurred_on.isoformat(), "status": "Pending"})

    def test_newest_first_with_the_tables_status_words(self):
        self.donate(self.asha, status="VERIFIED")
        self.donate(self.bikram, status="PENDING")
        self.donate(self.asha, status="REJECTED")
        self.assertEqual([r["status"] for r in self.rows()["results"]], ["Rejected", "Pending", "Verified"])

    def test_verifying_one_uses_the_queue_with_the_contribution_id(self):
        d = self.donate(self.asha, quantity=15)
        self.assertEqual(self.admin.post(f"{QUEUE}{self.rows()['results'][0]['contributionId']}/approve/").status_code, 200)
        self.assertEqual(self.rows()["results"][0]["status"], "Verified")
        self.assertEqual(Contribution.objects.get(pk=d.contribution_id).status, "VERIFIED")

    def test_filters(self):
        self.donate(self.asha, "books", status="VERIFIED")
        self.donate(self.asha, "clothes", status="PENDING")
        self.donate(self.bikram, "plants", status="PENDING")
        self.assertEqual({r["category"] for r in self.rows(status="pending")["results"]}, {"clothes", "plants"})
        self.assertEqual([r["category"] for r in self.rows(status="verified")["results"]], ["books"])
        self.assertEqual([r["category"] for r in self.rows(category="plants")["results"]], ["plants"])
        self.assertEqual([r["donor"] for r in self.rows(q="bikram")["results"]], ["Bikram Das"])
        self.assertEqual([r["donor"] for r in self.rows(q=self.bikram.jaago_id.lower())["results"]], ["Bikram Das"])
        self.assertEqual(self.rows(q="nobody")["results"], [])
        self.assertEqual(self.admin.get(URL + "?status=maybe").status_code, 400)
        self.assertEqual(self.admin.get(URL + "?category=gold").status_code, 400)

    def test_totals_cover_every_donation_whatever_the_page_or_filter(self):
        self.donate(self.asha, quantity=10, status="VERIFIED")
        self.donate(self.bikram, quantity=5, status="VERIFIED")
        self.donate(self.asha, quantity=7, status="PENDING")
        self.donate(self.asha, quantity=100, status="REJECTED")  # never counted
        d = self.rows(status="pending", limit=1)
        self.assertEqual((len(d["results"]), d["totals"]), (1, {"itemsVerified": 15, "itemsPending": 7, "waiting": 1}))

    def test_no_donations_yet(self):
        d = self.rows()
        self.assertEqual((d["results"], d["totals"]), ([], {"itemsVerified": 0, "itemsPending": 0, "waiting": 0}))

    def test_pagination_and_page_size_cap(self):
        for i in range(3):
            self.donate(self.asha, quantity=i + 1)
        d = self.rows(limit=2)
        self.assertEqual((len(d["results"]), d["count"]), (2, 3))
        self.assertEqual(len(self.rows(limit=100000)["results"]), 3)

    def test_few_queries_whatever_the_size(self):
        for i in range(6):
            self.donate(self.asha)
        with self.assertNumQueries(3):  # count, the page (donor joined in), the totals
            self.admin.get(URL)

    def test_nothing_private_about_the_donor_is_exposed(self):
        donor = make_member("Private Donor", reg_no="2241016123", mobile="9876543210")
        self.donate(donor)
        text = str(self.rows())
        self.assertIn("Private Donor", text)  # the donor's name is shown, nothing else about them
        for secret in ("2241016123", "9876543210", "reg_no", "mobile", "email"):
            self.assertNotIn(secret, text)

    def test_only_the_main_admin(self):
        self.donate(self.asha)
        for c in (client_for(self.asha.user), client_for(make_admin(Role.LOCAL_ADMIN, Team.ATTENDANCE)),
                  client_for(make_admin(Role.LOCAL_ADMIN, Team.EVENTS)), APIClient()):
            self.assertIn(c.get(URL).status_code, (401, 403))


class PlatformTotalsTests(Base):
    def test_hours_and_items_count_verified_work_only(self):
        record_activity(self.asha, "mission", hours=3, status="VERIFIED", verified_by=self.admin_user)
        record_activity(self.bikram, "skill", hours=4.5, status="VERIFIED", verified_by=self.admin_user)
        record_activity(self.asha, "mission", hours=10)                        # pending
        record_activity(self.asha, "mission", hours=8, status="REJECTED")      # rejected
        self.donate(self.asha, quantity=20, status="VERIFIED")
        self.donate(self.bikram, quantity=30, status="PENDING")
        self.assertEqual(platform_totals(use_cache=False), {"verifiedHours": 7.5, "itemsDonated": 20})

    def test_an_empty_platform(self):
        self.assertEqual(platform_totals(use_cache=False), {"verifiedHours": 0.0, "itemsDonated": 0})

    def test_it_is_cached_for_a_minute(self):
        self.assertEqual(platform_totals()["itemsDonated"], 0)
        self.donate(self.asha, quantity=9, status="VERIFIED")
        self.assertEqual(platform_totals()["itemsDonated"], 0)                  # the cached answer
        self.assertEqual(platform_totals(use_cache=False)["itemsDonated"], 9)   # a fresh one
