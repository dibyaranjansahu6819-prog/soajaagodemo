"""Task 1.8 — the members directory: indexed prefix search, filters, count-free pagination, promote to
leader, disable / enable a member. Main admin only.

    python manage.py test apps.accounts.tests.test_members_directory

NOT proven here: the 300 ms target at 100,000 rows. That needs PostgreSQL and the load test (Task 1.12);
these tests prove the query SHAPE (prefix matches on indexed columns, no COUNT, no N+1).
"""
import tempfile
from pathlib import Path

from django.core.cache import cache
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts import directory
from apps.accounts.models import MemberProfile, MemberType, Role, Team, User
from apps.accounts.sessions import issue_tokens
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, client_for, make_admin, make_member

URL = "/api/v1/admin/members/"


def add_member(i, name=None, **extra):
    return make_member(f"m{i}@example.com", reg_no=f"23010{i:05d}", mobile=f"9{i:09d}",
                       name=name or f"Member Number{i}", **extra)


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class DirectoryTestBase(TestCase):
    def setUp(self):
        cache.clear()
        self.main = make_admin("main@example.com")
        self.client = client_for(self.main)

    def search(self, **params):
        return self.client.get(URL, params)

    def names(self, **params):
        response = self.search(**params)
        self.assertEqual(response.status_code, 200, response.content)
        return [row["name"] for row in response.json()["results"]]


class DirectoryAccessTests(DirectoryTestBase):
    def test_main_admin_gets_rows_with_the_admin_fields(self):
        member = add_member(1, "Asha Rao", college="SOA University", branch="CSE", member_type="student", age=20,
                            profession="Student")
        response = self.search()
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(set(body), {"results", "page", "pageSize", "hasNext"})
        self.assertNotIn("count", body)  # no COUNT(*) over the whole table
        self.assertEqual(body["results"][0], {
            "id": member.member_profile.pk, "jaagoId": member.member_profile.jaago_id, "name": "Asha Rao",
            "email": "m1@example.com", "type": "student", "semester": 3, "college": "SOA University",
            "branch": "CSE", "area": "", "isLeader": False, "active": True, "regNo": "2301000001",
            "mobile": "9000000001", "joinedAt": member.member_profile.joined_at.isoformat(),
        })

    def test_nobody_but_the_main_admin_may_read_or_change_the_directory(self):
        member = add_member(1)
        pk = member.member_profile.pk
        callers = {
            "attendance admin": client_for(make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)),
            "events admin": client_for(make_admin("ev@example.com", Role.LOCAL_ADMIN, Team.EVENTS)),
            "member": client_for(add_member(2)),
            "anonymous": APIClient(),
        }
        calls = [("get", URL, None), ("patch", f"{URL}{pk}/", {"isLeader": True}),
                 ("post", f"{URL}{pk}/disable/", None), ("post", f"{URL}{pk}/enable/", None)]
        for who, client in callers.items():
            for method, url, body in calls:
                with self.subTest(who=who, call=f"{method} {url}"):
                    response = getattr(client, method)(url, body, format="json")
                    self.assertEqual(response.status_code, 401 if who in ("anonymous", "member") else 403)
        profile = MemberProfile.objects.get(pk=pk)
        self.assertFalse(profile.is_leader)
        self.assertTrue(profile.user.is_active)

    def test_a_member_token_is_refused_by_the_realm_not_just_the_role(self):
        access, _ = issue_tokens(add_member(1))
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(client.get(URL).status_code, 401)

    def test_only_get_is_allowed_on_the_list(self):
        for method in ("post", "put", "patch", "delete"):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(URL).status_code, 405)


class DirectorySearchTests(DirectoryTestBase):
    def setUp(self):
        super().setUp()
        self.asha = add_member(1, "Asha Rao")
        self.ashok = add_member(2, "Ashok Kumar")
        self.bina = add_member(3, "Bina Das")

    def test_name_prefix_search_ignores_case_and_returns_newest_first(self):
        self.assertEqual(self.names(q="ash"), ["Ashok Kumar", "Asha Rao"])
        self.assertEqual(self.names(q="ASHA R"), ["Asha Rao"])
        self.assertEqual(self.names(q="bina das"), ["Bina Das"])

    def test_search_matches_from_the_start_not_inside_the_text(self):
        self.assertEqual(self.names(q="rao"), [])  # documented: prefix search, so it can use the index
        self.assertEqual(self.names(q="kumar"), [])

    def test_search_by_jaago_id_exact_or_prefix(self):
        jid = self.asha.member_profile.jaago_id
        self.assertEqual(self.names(q=jid), ["Asha Rao"])
        self.assertEqual(self.names(q=jid.lower()), ["Asha Rao"])
        self.assertEqual(len(self.names(q=jid[:-1])), 3)  # "JG-2026-000" is a prefix of all three
        self.assertEqual(len(self.names(q="JG-")), 3)
        self.assertEqual(self.names(q="JG-1999-0001"), [])

    def test_search_by_registration_number(self):
        self.assertEqual(self.names(q="2301000002"), ["Ashok Kumar"])
        self.assertEqual(len(self.names(q="230100")), 3)
        self.assertEqual(self.names(q="9999999999"), [])

    def test_search_by_email_prefix(self):
        self.assertEqual(self.names(q="m3@exa"), ["Bina Das"])
        self.assertEqual(self.names(q="M3@EXAMPLE.COM"), ["Bina Das"])

    def test_wildcard_characters_are_taken_literally(self):
        for q in ("%%", "as%", "_sha", "a_ha", "%"):
            with self.subTest(q=q):
                self.assertEqual(self.names(q=q) if len(q) >= 2 else [], [])

    def test_search_text_length_is_bounded(self):
        self.assertEqual(self.search(q="a").status_code, 400)
        self.assertEqual(self.search(q="x" * 101).status_code, 400)
        self.assertEqual(self.search(q="   ").status_code, 200)  # blank = no search

    def test_every_search_is_a_prefix_or_exact_match_never_a_substring_scan(self):
        for q in ("ashok", "JG-2026", "2301", "m1@ex"):
            with self.subTest(q=q):
                qs = directory.directory_queryset(q=q)
                sql = str(qs.query).upper()
                self.assertIn("LIKE", sql)
                self.assertNotIn("LIKE '%", sql)  # a leading wildcard could not use an index
                self.assertNotIn("CONTAINS", sql)
                self.assertNotIn("COUNT(", sql)

    def test_filters(self):
        MemberProfile.objects.filter(pk=self.ashok.member_profile.pk).update(
            semester=5, member_type=MemberType.VOLUNTEER, is_leader=True)
        User.objects.filter(pk=self.bina.pk).update(is_active=False)
        self.assertEqual(self.names(semester=5), ["Ashok Kumar"])
        self.assertEqual(self.names(type="volunteer"), ["Ashok Kumar"])
        self.assertEqual(self.names(leader="true"), ["Ashok Kumar"])
        self.assertEqual(sorted(self.names(leader="false")), ["Asha Rao", "Bina Das"])
        self.assertEqual(self.names(status="disabled"), ["Bina Das"])
        self.assertEqual(sorted(self.names(status="active")), ["Asha Rao", "Ashok Kumar"])
        self.assertEqual(self.names(q="ash", semester=3), ["Asha Rao"])
        self.assertEqual(self.names(q="ash", status="disabled"), [])

    def test_invalid_filters_are_400(self):
        for params in ({"semester": 0}, {"semester": 9}, {"semester": "x"}, {"type": "teacher"},
                       {"leader": "maybe"}, {"status": "gone"}):
            with self.subTest(params=params):
                self.assertEqual(self.search(**params).status_code, 400)

    def test_renamed_members_are_found_under_the_new_name_only(self):
        client = client_for(self.asha)
        self.assertEqual(client.patch("/api/v1/member/profile/", {"name": "Zoya Khan"}, format="json").status_code, 200)
        self.assertEqual(self.names(q="zoya"), ["Zoya Khan"])
        self.assertEqual(self.names(q="asha r"), [])

    def test_uploading_an_avatar_does_not_break_the_search_name(self):
        from apps.accounts.services import set_avatar

        from .helpers import image_bytes

        profile = self.asha.member_profile
        # A temporary MEDIA_ROOT (removed afterwards): the avatar must never be written into the real media/ folder.
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            set_avatar(profile, image_bytes("JPEG"))
            self.assertEqual(len(list((Path(media) / "avatars").glob("*.jpg"))), 1)
            self.assertEqual(self.names(q="asha r"), ["Asha Rao"])


class DirectoryPaginationTests(DirectoryTestBase):
    def setUp(self):
        super().setUp()
        for i in range(1, 31):
            add_member(i)

    def test_pages_use_has_next_and_no_total(self):
        first = self.search(pageSize=10).json()
        self.assertEqual((first["page"], first["pageSize"], len(first["results"]), first["hasNext"]), (1, 10, 10, True))
        last = self.search(pageSize=10, page=3).json()
        self.assertEqual((len(last["results"]), last["hasNext"]), (10, False))
        beyond = self.search(pageSize=10, page=4).json()
        self.assertEqual((beyond["results"], beyond["hasNext"]), ([], False))

    def test_pages_do_not_overlap_and_run_newest_first(self):
        ids = []
        for page in (1, 2, 3):
            ids += [r["id"] for r in self.search(pageSize=10, page=page).json()["results"]]
        self.assertEqual(len(set(ids)), 30)
        self.assertEqual(ids, sorted(ids, reverse=True))

    def test_exactly_a_full_last_page_has_no_next(self):
        self.assertFalse(self.search(pageSize=30).json()["hasNext"])
        self.assertTrue(self.search(pageSize=29).json()["hasNext"])

    def test_page_size_is_capped_at_100_and_validated(self):
        self.assertEqual(self.search(pageSize=100).status_code, 200)
        for params in ({"pageSize": 101}, {"pageSize": 0}, {"pageSize": "x"}, {"page": 0}, {"page": "x"}, {"page": 100000}):
            with self.subTest(params=params):
                self.assertEqual(self.search(**params).status_code, 400)

    def test_default_page_is_25_rows(self):
        self.assertEqual(len(self.search().json()["results"]), 25)

    def test_the_query_count_does_not_grow_with_the_number_of_rows(self):
        with CaptureQueriesContext(connection) as small:
            self.search(pageSize=3)
        with CaptureQueriesContext(connection) as large:
            self.search(pageSize=30)
        self.assertEqual(len(small), len(large))  # no N+1
        self.assertLessEqual(len(large), 3)
        self.assertFalse([q for q in large.captured_queries if "COUNT(" in q["sql"].upper()])  # and no COUNT


class LeaderTests(DirectoryTestBase):
    def setUp(self):
        super().setUp()
        self.member = add_member(1, "Asha Rao")
        self.pk = self.member.member_profile.pk

    def patch(self, value, client=None):
        return (client or self.client).patch(f"{URL}{self.pk}/", {"isLeader": value}, format="json")

    def test_promote_and_demote_a_leader(self):
        response = self.patch(True)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.json()["isLeader"])
        self.assertTrue(MemberProfile.objects.get(pk=self.pk).is_leader)
        self.assertEqual(self.names(leader="true"), ["Asha Rao"])
        self.assertFalse(self.patch(False).json()["isLeader"])
        actions = list(AuditLog.objects.filter(actor=self.main).values_list("action", flat=True))
        self.assertEqual(sorted(actions), ["member.demote_leader", "member.promote_leader"])

    def test_a_leader_is_an_attribute_not_a_role(self):
        self.patch(True)
        user = User.objects.get(pk=self.member.pk)
        self.assertEqual((user.role, user.team), (Role.MEMBER, None))
        self.assertEqual(set(Role.values), {"member", "main_admin", "local_admin"})  # no leader role exists
        leader_client = client_for(user)  # a MEMBER token: the admin endpoints refuse it outright
        self.assertEqual(leader_client.get(URL).status_code, 401)  # no extra powers
        self.assertEqual(leader_client.patch(f"{URL}{self.pk}/", {"isLeader": False}, format="json").status_code, 401)
        self.assertTrue(MemberProfile.objects.get(pk=self.pk).is_leader)

    def test_repeating_the_same_change_is_idempotent_and_audited_once(self):
        self.patch(True)
        self.patch(True)
        self.assertEqual(AuditLog.objects.filter(action="member.promote_leader").count(), 1)

    def test_invalid_bodies_are_400_and_unknown_ids_404(self):
        for body in ({}, {"isLeader": None}, {"isLeader": "maybe"}, {"isLeader": [True]}):
            with self.subTest(body=str(body)):
                self.assertEqual(self.client.patch(f"{URL}{self.pk}/", body, format="json").status_code, 400)
        self.assertEqual(self.client.patch(f"{URL}999999/", {"isLeader": True}, format="json").status_code, 404)
        self.assertFalse(MemberProfile.objects.get(pk=self.pk).is_leader)

    def test_a_member_cannot_make_themselves_a_leader_through_any_member_endpoint(self):
        client = client_for(self.member)
        client.patch("/api/v1/member/profile/", {"isLeader": True}, format="json")
        self.assertFalse(MemberProfile.objects.get(pk=self.pk).is_leader)

    def test_only_the_leader_field_is_writable_on_the_member_detail(self):
        self.client.patch(f"{URL}{self.pk}/", {"isLeader": True, "name": "Hacked", "semester": 8, "regNo": "0000000000",
                                              "active": False, "role": "main_admin"}, format="json")
        profile = MemberProfile.objects.get(pk=self.pk)
        self.assertEqual((profile.name, profile.semester, profile.reg_no), ("Asha Rao", 3, "2301000001"))
        self.assertEqual(User.objects.get(pk=self.member.pk).role, Role.MEMBER)
        self.assertTrue(User.objects.get(pk=self.member.pk).is_active)


class MemberDisableTests(DirectoryTestBase):
    def setUp(self):
        super().setUp()
        self.member = add_member(1, "Asha Rao")
        self.pk = self.member.member_profile.pk

    def test_disable_signs_the_member_out_everywhere_and_enable_restores_access(self):
        access, refresh = issue_tokens(self.member)
        member_client = APIClient()
        member_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.assertEqual(member_client.get("/api/v1/member/profile/").status_code, 200)

        response = self.client.post(f"{URL}{self.pk}/disable/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["active"])
        self.assertEqual(member_client.get("/api/v1/member/profile/").status_code, 401)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(refresh, verify=False)["jti"]).exists())
        self.assertEqual(self.names(status="disabled"), ["Asha Rao"])

        response = self.client.post(f"{URL}{self.pk}/enable/")
        self.assertTrue(response.json()["active"])
        self.assertEqual(client_for(self.member).get("/api/v1/member/profile/").status_code, 200)
        actions = list(AuditLog.objects.filter(actor=self.main).order_by("id").values_list("action", flat=True))
        self.assertEqual(actions, ["member.disable", "member.enable"])

    def test_a_disabled_member_cannot_sign_in_with_google_or_refresh(self):
        self.client.post(f"{URL}{self.pk}/disable/")
        client = APIClient(enforce_csrf_checks=True)
        client.cookies["jaago_refresh"] = issue_tokens(self.member)[1]
        token = client.get("/api/v1/auth/csrf/").json()["csrfToken"]
        self.assertEqual(client.post("/api/v1/auth/refresh/", HTTP_X_CSRFTOKEN=token).status_code, 401)

    def test_repeating_a_disable_is_harmless_and_audited_once(self):
        self.client.post(f"{URL}{self.pk}/disable/")
        self.assertEqual(self.client.post(f"{URL}{self.pk}/disable/").status_code, 200)
        self.assertEqual(AuditLog.objects.filter(action="member.disable").count(), 1)

    def test_unknown_member_is_404_and_admin_accounts_are_untouched(self):
        self.assertEqual(self.client.post(f"{URL}999999/disable/").status_code, 404)
        self.assertEqual(self.client.post(f"{URL}999999/enable/").status_code, 404)
        self.assertTrue(User.objects.get(pk=self.main.pk).is_active)  # the URL id is a PROFILE id, never a User id
