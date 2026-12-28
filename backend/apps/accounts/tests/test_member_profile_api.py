"""Task 1.3 — profile endpoints: access control, validation, avatar upload.
Needs Django:  python manage.py test apps.accounts.tests.test_member_profile_api
"""
import shutil
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.cache import cache
from django.test import TestCase, override_settings

from apps.accounts.models import MemberProfile, Role, Team
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, client_for, image_bytes, make_admin, make_member

PROFILE_URL = "/api/v1/member/profile/"
AVATAR_URL = "/api/v1/member/profile/avatar/"


def detail_url(pk):
    return f"/api/v1/members/{pk}/profile/"


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class ProfileAccessTests(TestCase):
    def setUp(self):
        cache.clear()
        self.asha = make_member("asha@example.com", reg_no="2301010042", mobile="9876543210", name="Asha Rao")
        self.ravi = make_member("ravi@example.com", reg_no="2301010077", mobile="9123456780", name="Ravi K")

    def test_owner_sees_their_full_profile(self):
        response = client_for(self.asha).get(PROFILE_URL)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["regNo"], "2301010042")
        self.assertEqual(body["mobile"], "9876543210")
        self.assertEqual(body["email"], "asha@example.com")
        self.assertRegex(body["jaagoId"], r"^JG-\d{4}-\d{4}$")
        self.assertEqual(body["semester"], 3)
        self.assertIsNone(body["avatar"])
        self.assertNotIn("score", body)  # no points anywhere

    def test_legacy_avatar_does_not_break_profile(self):
        from apps.media_store.storage import DatabaseStorage

        MemberProfile.objects.filter(pk=self.asha.member_profile.pk).update(avatar="avatars/old.jpg")
        field = MemberProfile._meta.get_field("avatar")
        with patch.object(field, "storage", DatabaseStorage()):
            response = client_for(self.asha).get(PROFILE_URL)
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["avatar"])

    def test_response_never_contains_user_secrets_or_role_fields(self):
        body = client_for(self.asha).get(PROFILE_URL).json()
        for key in ("password", "role", "team", "isActive", "user"):
            self.assertNotIn(key, body)

    def test_owner_can_read_own_profile_by_id(self):
        response = client_for(self.asha).get(detail_url(self.asha.member_profile.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["regNo"], "2301010042")

    def test_another_member_cannot_read_a_private_profile(self):
        response = client_for(self.ravi).get(detail_url(self.asha.member_profile.pk))
        self.assertEqual(response.status_code, 403)
        text = response.content.decode()
        self.assertNotIn("2301010042", text)
        self.assertNotIn("9876543210", text)
        self.assertNotIn(self.asha.member_profile.jaago_id, text)

    def test_member_gets_403_for_ids_that_do_not_exist_too(self):
        # Same answer as for a real id, so ids cannot be probed.
        self.assertEqual(client_for(self.ravi).get(detail_url(999999)).status_code, 403)

    def test_anonymous_user_gets_401(self):
        for url in (PROFILE_URL, detail_url(self.asha.member_profile.pk), AVATAR_URL):
            with self.subTest(url=url):
                self.assertEqual(client_for().get(url).status_code, 401)

    def test_anonymous_user_cannot_modify_a_profile(self):
        response = client_for().patch(PROFILE_URL, {"name": "Hacker"})
        self.assertEqual(response.status_code, 401)
        self.asha.member_profile.refresh_from_db()
        self.assertEqual(self.asha.member_profile.name, "Asha Rao")

    def test_main_admin_can_read_any_complete_profile(self):
        response = client_for(make_admin("main@example.com")).get(detail_url(self.asha.member_profile.pk))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual((body["regNo"], body["mobile"], body["email"]), ("2301010042", "9876543210", "asha@example.com"))

    def test_the_owner_can_read_their_own_complete_profile_by_id(self):
        response = client_for(self.asha).get(detail_url(self.asha.member_profile.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.json()["regNo"], response.json()["mobile"]), ("2301010042", "9876543210"))

    def test_local_admins_cannot_read_any_members_profile(self):
        local_admins = [
            make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE),
            make_admin("events@example.com", Role.LOCAL_ADMIN, Team.EVENTS),
        ]
        for admin in local_admins:
            client = client_for(admin)
            for pk in (self.asha.member_profile.pk, 999999):  # a real id and a missing one look the same
                with self.subTest(admin=admin.email, pk=pk):
                    response = client.get(detail_url(pk))
                    self.assertEqual(response.status_code, 403)
                    text = response.content.decode()
                    for private in ("2301010042", "9876543210", "asha@example.com"):
                        self.assertNotIn(private, text)

    def test_local_admins_are_not_given_profile_data_through_other_account_endpoints(self):
        for admin in (make_admin("scan@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE),
                      make_admin("events@example.com", Role.LOCAL_ADMIN, Team.EVENTS)):
            client = client_for(admin)
            self.assertEqual(client.get(PROFILE_URL).status_code, 403)
            self.assertEqual(client.get("/api/v1/admin/members/").status_code, 403)
            self.assertEqual(client.get(f"/api/v1/admin/members/{self.asha.member_profile.pk}/trust-chain/").status_code, 403)
            me = client.get("/api/v1/auth/me/")
            self.assertEqual(me.status_code, 200)  # their own identity still works
            self.assertNotIn(b"2301010042", me.content)

    def test_admin_gets_404_for_a_missing_member(self):
        self.assertEqual(client_for(make_admin()).get(detail_url(999999)).status_code, 404)

    def test_disabled_admin_gets_nothing(self):
        admin = make_admin()
        admin.is_active = False
        admin.save()
        self.assertEqual(client_for(admin).get(detail_url(self.asha.member_profile.pk)).status_code, 401)

    def test_admins_cannot_edit_a_members_profile_or_use_the_member_endpoints(self):
        admin = make_admin()
        client = client_for(admin)
        self.assertEqual(client.get(PROFILE_URL).status_code, 403)
        self.assertEqual(client.patch(PROFILE_URL, {"name": "x"}).status_code, 403)
        self.assertEqual(client.patch(detail_url(self.asha.member_profile.pk), {"name": "x"}).status_code, 405)

    def test_member_cannot_modify_another_member_through_the_id_url(self):
        # The detail URL is read-only; the only write endpoint is the caller's own profile.
        response = client_for(self.ravi).patch(detail_url(self.asha.member_profile.pk), {"name": "Pwned"})
        self.assertEqual(response.status_code, 405)
        self.asha.member_profile.refresh_from_db()
        self.assertEqual(self.asha.member_profile.name, "Asha Rao")

    def test_member_without_profile_is_told_to_onboard(self):
        newcomer = make_member("new@example.com", profile=False)
        response = client_for(newcomer).get(PROFILE_URL)
        self.assertEqual(response.status_code, 404)
        self.assertIn("onboarding", response.json()["error"])

    def test_unknown_member_id_url_shape_is_validated(self):
        self.assertEqual(client_for(make_admin()).get("/api/v1/members/abc/profile/").status_code, 404)


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class ProfileUpdateTests(TestCase):
    def setUp(self):
        cache.clear()
        self.asha = make_member("asha@example.com", reg_no="2301010042", mobile="9876543210")
        self.client = client_for(self.asha)

    def test_owner_can_update_editable_fields(self):
        response = self.client.patch(
            PROFILE_URL,
            {"name": " Asha R. ", "semester": 4, "mobile": "+91 98765-00000", "college": "SOA", "branch": "CSE",
             "area": "Bhubaneswar", "skills": ["Teaching", "teaching", " First aid "]},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["name"], "Asha R.")
        self.assertEqual(body["semester"], 4)
        self.assertEqual(body["mobile"], "+919876500000")
        self.assertEqual(body["skills"], ["Teaching", "First aid"])  # trimmed, de-duplicated
        profile = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        self.assertEqual(profile.college, "SOA")

    def test_server_controlled_fields_cannot_be_changed(self):
        before = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        response = self.client.patch(
            PROFILE_URL,
            {"jaagoId": "JG-2099-9999", "joinedAt": "2001-01-01", "user": 999, "id": 999,
             "role": "main_admin", "team": "events", "isActive": False, "email": "evil@example.com", "name": "New Name"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        after = MemberProfile.objects.get(pk=before.pk)
        self.assertEqual(after.jaago_id, before.jaago_id)
        self.assertEqual(after.joined_at, before.joined_at)
        self.assertEqual(after.reg_no, "2301010042")
        self.assertEqual(after.user_id, self.asha.pk)
        self.assertEqual(after.name, "New Name")  # the one legitimate field in that body was applied
        self.asha.refresh_from_db()
        self.assertEqual((self.asha.role, self.asha.team, self.asha.is_active, self.asha.email),
                         (Role.MEMBER, None, True, "asha@example.com"))

    def test_invalid_values_are_rejected_with_field_errors(self):
        cases = {
            "semester": [0, 9, "x"],
            "mobile": ["123", "not-a-number"],
            "name": ["", "x" * 121],
            "skills": ["python", ["x" * 41], ["a"] * 21],
        }
        for field, values in cases.items():
            for value in values:
                with self.subTest(field=field, value=value):
                    response = self.client.patch(PROFILE_URL, {field: value}, format="json")
                    self.assertEqual(response.status_code, 400)
                    self.assertIn(field, response.json()["fields"])
        self.asha.member_profile.refresh_from_db()
        self.assertEqual(self.asha.member_profile.semester, 3)

    def test_owner_can_change_age_profession_and_registration_number(self):
        response = self.client.patch(
            PROFILE_URL, {"age": 21, "profession": " Teacher ", "regNo": "24e119c82"}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual((body["age"], body["profession"], body["regNo"]), (21, "Teacher", "24E119C82"))
        profile = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        self.assertEqual((profile.age, profile.profession, profile.reg_no), (21, "Teacher", "24E119C82"))

    def test_a_registration_number_change_is_audited_but_an_unchanged_one_is_not(self):
        before = AuditLog.objects.filter(action="member.reg_no_changed").count()
        self.client.patch(PROFILE_URL, {"regNo": "2301010042", "name": "Same Number"}, format="json")
        self.assertEqual(AuditLog.objects.filter(action="member.reg_no_changed").count(), before)
        self.client.patch(PROFILE_URL, {"regNo": "NEW123"}, format="json")
        entries = AuditLog.objects.filter(action="member.reg_no_changed")
        self.assertEqual(entries.count(), before + 1)
        self.assertEqual(entries.latest("pk").extra, {"from": "2301010042", "to": "NEW123"})

    def test_registration_number_taken_by_someone_else_is_refused_with_409(self):
        make_member("ravi@example.com", reg_no="2301010077", mobile="9111111111")
        response = self.client.patch(PROFILE_URL, {"regNo": "2301010077", "name": "Should not apply"}, format="json")
        self.assertEqual(response.status_code, 409)
        profile = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        self.assertEqual((profile.reg_no, profile.name != "Should not apply"), ("2301010042", True))
        # the same number in another letter case is still the same number
        make_member("kim@example.com", reg_no="AB12CD", mobile="9222222222")
        self.assertEqual(self.client.patch(PROFILE_URL, {"regNo": "ab12cd"}, format="json").status_code, 409)

    def test_age_profession_and_registration_number_are_validated(self):
        cases = {
            "age": [12, 101, "x"],
            "profession": ["", "x" * 101],
            "regNo": ["", "bad value!", "22-BCE-1", "x" * 65],
        }
        for field, values in cases.items():
            for value in values:
                with self.subTest(field=field, value=value):
                    response = self.client.patch(PROFILE_URL, {field: value}, format="json")
                    self.assertEqual(response.status_code, 400)
                    self.assertIn(field, response.json()["fields"])
        self.asha.member_profile.refresh_from_db()
        self.assertEqual(self.asha.member_profile.reg_no, "2301010042")

    def test_one_member_cannot_take_another_members_mobile_check_is_not_a_uniqueness_rule(self):
        # mobile is NOT unique (siblings share a number); only regNo is.
        make_member("ravi@example.com", reg_no="2301010077", mobile="9111111111")
        self.assertEqual(self.client.patch(PROFILE_URL, {"mobile": "9111111111"}, format="json").status_code, 200)


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class AvatarUploadTests(TestCase):
    def setUp(self):
        cache.clear()
        self._media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self._media, ignore_errors=True)
        self._override = override_settings(MEDIA_ROOT=self._media)
        self._override.enable()
        self.addCleanup(self._override.disable)
        self.asha = make_member("asha@example.com", reg_no="2301010042")
        self.client = client_for(self.asha)

    def upload(self, content, name="me.png", content_type="image/png"):
        return self.client.put(AVATAR_URL, {"avatar": SimpleUploadedFile(name, content, content_type)}, format="multipart")

    def test_valid_image_is_stored_under_a_random_name(self):
        first = self.upload(image_bytes("PNG"), name="../../etc/passwd.png")
        self.assertEqual(first.status_code, 200, first.content)
        url = first.json()["avatar"]
        self.assertRegex(url, r"/avatars/[0-9a-f]{32}\.jpg$")
        self.assertNotIn("passwd", url)
        self.assertNotIn("me.png", url)

    def test_uploading_again_replaces_and_removes_the_old_file(self):
        self.upload(image_bytes("PNG"))
        profile = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        old_name = profile.avatar.name
        self.assertTrue(profile.avatar.storage.exists(old_name))
        self.upload(image_bytes("JPEG"), name="b.jpg", content_type="image/jpeg")
        profile.refresh_from_db()
        self.assertNotEqual(profile.avatar.name, old_name)
        self.assertFalse(profile.avatar.storage.exists(old_name))

    def test_stored_file_is_a_real_jpeg_no_matter_what_was_uploaded(self):
        self.upload(image_bytes("PNG"), name="x.png")
        profile = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        with profile.avatar.open("rb") as stored:
            self.assertEqual(stored.read(3), b"\xff\xd8\xff")

    def test_text_file_renamed_to_jpg_is_rejected(self):
        response = self.upload(b"just some text", name="photo.jpg", content_type="image/jpeg")
        self.assertEqual(response.status_code, 400)
        self.assertIn("valid JPG, PNG or WebP", response.json()["error"])
        self.assertFalse(MemberProfile.objects.get(pk=self.asha.member_profile.pk).avatar)

    def test_html_and_script_payloads_are_rejected(self):
        for payload in (b"<script>alert(1)</script>", b"<?php echo 1; ?>", b"GIF89a<script>"):
            with self.subTest(payload=payload):
                self.assertEqual(self.upload(payload, name="a.png", content_type="image/png").status_code, 400)

    def test_wrong_declared_mime_type_does_not_matter_only_the_content_does(self):
        self.assertEqual(self.upload(image_bytes("PNG"), name="a.txt", content_type="text/plain").status_code, 200)
        self.assertEqual(self.upload(b"not an image", name="a.png", content_type="image/png").status_code, 400)

    def test_gif_is_rejected(self):
        self.assertEqual(self.upload(image_bytes("GIF"), name="a.gif", content_type="image/gif").status_code, 400)

    @override_settings(AVATAR_MAX_UPLOAD_BYTES=2048)
    def test_oversized_upload_is_rejected(self):
        big = image_bytes("PNG", size=(600, 600))
        self.assertGreater(len(big), 2048)
        response = self.upload(big)
        self.assertEqual(response.status_code, 400)
        self.assertIn("too large", response.json()["error"])
        self.assertFalse(MemberProfile.objects.get(pk=self.asha.member_profile.pk).avatar)

    def test_missing_file_is_rejected(self):
        self.assertEqual(self.client.put(AVATAR_URL, {}, format="multipart").status_code, 400)

    def test_json_body_is_not_accepted_for_the_upload(self):
        self.assertEqual(self.client.put(AVATAR_URL, {"avatar": "data"}, format="json").status_code, 415)

    def test_other_members_and_admins_cannot_use_the_upload(self):
        self.assertEqual(client_for().put(AVATAR_URL, {}, format="multipart").status_code, 401)
        admin = client_for(make_admin())
        response = admin.put(AVATAR_URL, {"avatar": SimpleUploadedFile("a.png", image_bytes("PNG"))}, format="multipart")
        self.assertEqual(response.status_code, 403)

    def test_delete_removes_the_avatar(self):
        self.upload(image_bytes("PNG"))
        profile = MemberProfile.objects.get(pk=self.asha.member_profile.pk)
        old_name = profile.avatar.name
        response = self.client.delete(AVATAR_URL)
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["avatar"])
        self.assertFalse(profile.avatar.storage.exists(old_name))

    def test_upload_is_throttled_per_member(self):
        from unittest import mock

        from apps.accounts.throttles import AvatarUploadRateThrottle

        with mock.patch.object(AvatarUploadRateThrottle, "THROTTLE_RATES", {"avatar_upload": "2/hour"}):
            codes = [self.upload(image_bytes("PNG", size=(50, 50))).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])
