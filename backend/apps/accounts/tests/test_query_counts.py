"""Query-count tests for Person 1's busiest endpoints (work plan v3 section 4, "No slow queries":
"Write assertNumQueries tests on the busiest endpoints").

How to read these tests
* Each number below is the MEASURED baseline of the current implementation (22 Nov 2026), not a limit picked in
  advance. If a change makes an endpoint run more queries, the test fails and the author must decide whether the new
  query is intended (then update the number and its comment) or an accident such as an N+1.
* Authentication is part of every authenticated request, so the JWT user lookup is counted. Everything else that
  setup needs (creating users, tokens, rows, a warm-up request) happens OUTSIDE the assertion block.
* Each endpoint is also called with a small and a large amount of data. The count must be the same: that is the
  "no N+1" check. Where a count could legitimately differ, the test says so.
* Throttle counters live in the cache, not in the database, so throttling adds no queries.
* Savepoints: tests run inside a transaction, so `transaction.atomic()` inside a view shows up as SAVEPOINT / RELEASE
  statements here. They are counted below and called out; a production request has the same real queries without them.
"""
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.sessions import issue_tokens

from .helpers import FAST_HASHER, client_for, make_admin, make_member

ME = "/api/v1/auth/me/"
CSRF = "/api/v1/auth/csrf/"
REFRESH = "/api/v1/auth/refresh/"
PROFILE = "/api/v1/member/profile/"
DIRECTORY = "/api/v1/admin/members/"
COOKIE = "jaago_refresh"

# GET auth/me/ = 4: (1) the user from the access token, (2) the member profile (name, JAAGO ID only),
# (3) the Google identity and (4) the admin profile. MeView reads (3) and (4) for every caller, even a member whose
# name already came from (2): a fixed overhead of 2 queries, not a per-row cost (see the report; behaviour unchanged).
ME_QUERIES = 4
# POST auth/refresh/ = 11: 7 real queries (blacklist check, user x2, outstanding-token lookup, blacklisted-token
# lookup, INSERT blacklisted token, INSERT new outstanding token) + 4 SAVEPOINT / RELEASE statements from the
# `transaction.atomic()` blocks, which only appear because the test itself runs inside a transaction.
REFRESH_QUERIES = 11
# GET member/profile/ = 2: (1) the user from the access token, (2) the profile joined with its user.
PROFILE_GET_QUERIES = 2
# PATCH member/profile/ = 3: the same two, then (3) one UPDATE of the profile row.
PROFILE_PATCH_QUERIES = 3
# GET admin/members/ = 2: (1) the user from the access token, (2) ONE page query that joins the user table
# (select_related) and fetches pageSize + 1 rows to compute hasNext. There is no COUNT(*) and no per-row query.
DIRECTORY_QUERIES = 2


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class QueryCountBase(TestCase):
    def setUp(self):
        cache.clear()

    def many_members(self, count, start=0):
        """`count` deterministic members numbered start .. start+count-1 (call again with a new `start` to add more)."""
        for index in range(start, start + count):
            make_member(
                f"member{index:03d}@example.com", reg_no=f"23010{index:05d}", mobile=f"98765{index:05d}",
                name=f"Member {index:03d}",
            )


class MeQueryCountTests(QueryCountBase):
    def test_member_me_query_count_is_fixed_and_independent_of_other_members(self):
        client = client_for(make_member())
        client.get(ME)  # warm-up: not measured
        with self.assertNumQueries(ME_QUERIES):
            self.assertEqual(client.get(ME).status_code, 200)
        self.many_members(30, start=1)
        with self.assertNumQueries(ME_QUERIES):
            self.assertEqual(client.get(ME).status_code, 200)

    def test_admin_me_query_count_is_the_same(self):
        client = client_for(make_admin())
        client.get(ME)
        with self.assertNumQueries(ME_QUERIES):
            self.assertEqual(client.get(ME).status_code, 200)

    def test_a_member_without_a_profile_yet_has_the_same_count(self):
        client = client_for(make_member("new@example.com", profile=False))
        client.get(ME)
        with self.assertNumQueries(ME_QUERIES):
            self.assertEqual(client.get(ME).json()["needsOnboarding"], True)


class RefreshQueryCountTests(QueryCountBase):
    def sign_in(self, email, reg_no, mobile, earlier_sessions=0):
        """Create a member and a genuine refresh cookie plus CSRF token (setup, outside any assertion)."""
        client = APIClient(enforce_csrf_checks=True)
        user = make_member(email, reg_no=reg_no, mobile=mobile)
        for _ in range(earlier_sessions):
            issue_tokens(user)  # earlier sessions: outstanding tokens the member already has
        _access, refresh = issue_tokens(user)
        client.cookies[COOKIE] = refresh
        token = client.get(CSRF).json()["csrfToken"]
        return lambda: client.post(REFRESH, HTTP_X_CSRFTOKEN=token)

    def test_refresh_query_count_is_fixed(self):
        self.sign_in("warm@example.com", "2301000001", "9000000011")()  # warm-up with a different member
        refresh = self.sign_in("measured@example.com", "2301000002", "9000000012")
        with self.assertNumQueries(REFRESH_QUERIES):
            self.assertEqual(refresh().status_code, 200)

    def test_refresh_count_does_not_grow_with_the_tokens_a_member_already_has(self):
        self.sign_in("warm@example.com", "2301000001", "9000000011")()
        refresh = self.sign_in("many@example.com", "2301000003", "9000000013", earlier_sessions=15)
        with self.assertNumQueries(REFRESH_QUERIES):
            self.assertEqual(refresh().status_code, 200)


class ProfileQueryCountTests(QueryCountBase):
    def test_get_profile_query_count_is_fixed_and_independent_of_other_members(self):
        client = client_for(make_member(skills=["First aid", "Teaching"], college="SOA", branch="CSE", area="Bhubaneswar"))
        client.get(PROFILE)
        with self.assertNumQueries(PROFILE_GET_QUERIES):
            self.assertEqual(client.get(PROFILE).status_code, 200)
        self.many_members(30, start=1)
        with self.assertNumQueries(PROFILE_GET_QUERIES):
            self.assertEqual(client.get(PROFILE).status_code, 200)

    def test_patch_profile_query_count_is_fixed(self):
        client = client_for(make_member())
        client.patch(PROFILE, {"college": "Warm-up"}, format="json")
        with self.assertNumQueries(PROFILE_PATCH_QUERIES):
            self.assertEqual(client.patch(PROFILE, {"college": "SOA University"}, format="json").status_code, 200)


class DirectoryQueryCountTests(QueryCountBase):
    def setUp(self):
        super().setUp()
        self.client = client_for(make_admin())

    def test_directory_page_has_the_same_query_count_for_1_row_and_for_a_full_page(self):
        self.many_members(1)
        self.client.get(DIRECTORY)  # warm-up
        with self.assertNumQueries(DIRECTORY_QUERIES):
            small = self.client.get(DIRECTORY)
        self.assertEqual(len(small.json()["results"]), 1)

        self.many_members(40, start=1)  # 41 members: more than one page of 25
        with self.assertNumQueries(DIRECTORY_QUERIES):
            large = self.client.get(f"{DIRECTORY}?pageSize=25")
        self.assertEqual(len(large.json()["results"]), 25)
        self.assertTrue(large.json()["hasNext"])

    def test_search_and_filters_keep_the_same_count(self):
        self.many_members(12)
        self.client.get(DIRECTORY)
        for query in ("?q=Member%2000", "?q=member00@example", "?q=2301000", "?semester=3&leader=false&status=active"):
            with self.subTest(query=query), self.assertNumQueries(DIRECTORY_QUERIES):
                self.assertEqual(self.client.get(f"{DIRECTORY}{query}").status_code, 200)

    def test_second_page_has_the_same_count(self):
        self.many_members(30)
        self.client.get(DIRECTORY)
        with self.assertNumQueries(DIRECTORY_QUERIES):
            page = self.client.get(f"{DIRECTORY}?pageSize=10&page=2")
        self.assertEqual(len(page.json()["results"]), 10)
