"""Query-count tests for the notification endpoints (work plan v3 section 4, "No slow queries").

Each number is the MEASURED baseline of the current implementation (22 Nov 2026), not a limit chosen in advance (see
apps/accounts/tests/test_query_counts.py for the rules). Setup (members, notifications, tokens, a warm-up request)
happens outside the assertion blocks; the JWT user lookup is part of every authenticated request and is counted.
The list endpoint must run the same number of queries for 0, 1 and a full page of notifications: that is the N+1 check.
"""
from django.core.cache import cache
from django.test import TestCase, override_settings

from apps.accounts.tests.helpers import FAST_HASHER, client_for, make_member
from apps.notifications.models import Notification
from apps.notifications.services import notify

LIST = "/api/v1/member/notifications/"
READ_ALL = "/api/v1/member/notifications/read-all/"

# GET member/notifications/ = 4: (1) the user from the access token, (2) the IsOnboardedMember permission check
# (does a member profile exist), (3) ONE page query for this member's notifications (newest first, pageSize + 1 rows
# for hasNext, no COUNT), (4) the unread counter (a COUNT limited to this member's unread rows, served by the
# (member, read_at, -id) index). No query per notification.
LIST_QUERIES = 4
# POST member/notifications/<id>/read/ = 5: user, permission check, the member's own notification by id, one
# conditional UPDATE (so a simultaneous second request cannot overwrite the read time), one refresh of read_at.
READ_ONE_QUERIES = 5
# POST member/notifications/read-all/ = 3: user, permission check, ONE UPDATE for all of the member's unread rows
# (a single statement whatever the number of rows).
READ_ALL_QUERIES = 3


def read_url(pk):
    return f"/api/v1/member/notifications/{pk}/read/"


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class NotificationQueryCountTests(TestCase):
    def setUp(self):
        cache.clear()
        self.member = make_member("asha@example.com")
        self.client = client_for(self.member)
        self.other = make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das")

    def add(self, count, member=None, start=0):
        return [notify(member or self.member, f"Title {i}", f"Body {i}") for i in range(start, start + count)]

    def test_list_has_the_same_query_count_for_1_notification_and_for_a_full_page(self):
        self.add(1)
        self.client.get(LIST)  # warm-up: not measured
        with self.assertNumQueries(LIST_QUERIES):
            small = self.client.get(LIST)
        self.assertEqual(len(small.json()["results"]), 1)

        self.add(59, start=1)  # 60 now: more than one page of 50
        with self.assertNumQueries(LIST_QUERIES):
            large = self.client.get(f"{LIST}?pageSize=50")
        self.assertEqual(len(large.json()["results"]), 50)
        self.assertTrue(large.json()["hasNext"])

    def test_an_empty_list_has_the_same_count_as_a_full_one(self):
        self.client.get(LIST)
        with self.assertNumQueries(LIST_QUERIES):
            self.assertEqual(self.client.get(LIST).json()["results"], [])

    def test_list_count_does_not_depend_on_other_members_notifications(self):
        self.add(3)
        self.client.get(LIST)
        self.add(40, member=self.other)
        with self.assertNumQueries(LIST_QUERIES):
            self.assertEqual(self.client.get(LIST).status_code, 200)

    def test_unread_filter_and_second_page_keep_the_same_count(self):
        self.add(30)
        self.client.get(LIST)
        for query in ("?unread=true", "?pageSize=10&page=2"):
            with self.subTest(query=query), self.assertNumQueries(LIST_QUERIES):
                self.assertEqual(self.client.get(f"{LIST}{query}").status_code, 200)

    def test_mark_one_read_query_count_is_fixed(self):
        first, second = self.add(2)
        self.client.post(read_url(first.pk))  # warm-up on another row
        with self.assertNumQueries(READ_ONE_QUERIES):
            self.assertEqual(self.client.post(read_url(second.pk)).status_code, 200)

    def test_mark_all_read_is_one_update_whatever_the_number_of_rows(self):
        self.add(3)
        self.client.post(READ_ALL)  # warm-up
        self.add(40, start=3)
        with self.assertNumQueries(READ_ALL_QUERIES):
            response = self.client.post(READ_ALL)
        self.assertEqual(response.json()["updated"], 40)
        self.assertFalse(Notification.objects.filter(member=self.member.member_profile, read_at__isnull=True).exists())
