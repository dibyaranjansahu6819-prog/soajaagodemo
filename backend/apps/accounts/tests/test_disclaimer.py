"""Task 1.10 — disclaimer acceptance.

    python manage.py test apps.accounts.tests.test_disclaimer

The race between two requests of the same member is SIMULATED (real concurrency needs PostgreSQL).
"""
import json
from unittest import mock

from django.core import serializers as django_serializers
from django.core.cache import cache
from django.core.exceptions import ImproperlyConfigured
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, connection, transaction
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from apps.accounts import disclaimer
from apps.accounts.models import DisclaimerAcceptance, DisclaimerImmutableError, Role, Team
from apps.accounts.throttles import DisclaimerRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, client_for, make_admin, make_member

URL = "/api/v1/member/disclaimer/"
BODY = {"version": 1, "guidelines": True, "privacyPolicy": True, "recordsKept": True}


@override_settings(PASSWORD_HASHERS=FAST_HASHER, DISCLAIMER_CURRENT_VERSION=1)
class DisclaimerBase(TestCase):
    def setUp(self):
        cache.clear()
        rate = mock.patch.object(DisclaimerRateThrottle, "THROTTLE_RATES", {"disclaimer": "1000/min"})
        rate.start()
        self.addCleanup(rate.stop)
        self.member = make_member("asha@example.com")
        self.profile = self.member.member_profile
        self.client = client_for(self.member)

    def accept(self, client=None, **overrides):
        body = {**BODY, **overrides}
        for key in [k for k, v in overrides.items() if v is ...]:
            del body[key]
        return (client or self.client).post(URL, body, format="json")


# ===================================================================== accepting
class AcceptTests(DisclaimerBase):
    def test_first_acceptance_is_201_with_version_and_server_time(self):
        response = self.accept()
        self.assertEqual(response.status_code, 201, response.content)
        body = response.json()
        self.assertEqual(set(body), {"version", "acceptedAt"})
        self.assertEqual(body["version"], 1)
        row = DisclaimerAcceptance.objects.get()
        self.assertEqual((row.member, row.version), (self.profile, 1))
        self.assertTrue(row.guidelines and row.privacy_policy and row.records_kept)
        self.assertTrue(body["acceptedAt"].startswith(row.accepted_at.astimezone(row.accepted_at.tzinfo).isoformat()[:19]))

    def test_a_repeat_is_200_with_the_original_time_and_no_new_row(self):
        first = self.accept().json()
        second = self.accept()
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.json(), first)
        self.assertEqual(DisclaimerAcceptance.objects.count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="disclaimer.accept").count(), 1)  # only the first is audited

    def test_get_before_and_after_acceptance(self):
        before = self.client.get(URL)
        self.assertEqual(before.status_code, 200)
        self.assertEqual(before.json(), {"currentVersion": 1, "accepted": False, "acceptedAt": None})
        accepted_at = self.accept().json()["acceptedAt"]
        after = self.client.get(URL).json()
        self.assertEqual(after, {"currentVersion": 1, "accepted": True, "acceptedAt": accepted_at})

    def test_a_new_version_needs_a_fresh_acceptance_and_old_rows_stay(self):
        self.accept()
        self.assertTrue(disclaimer.has_accepted_current(self.member))
        with override_settings(DISCLAIMER_CURRENT_VERSION=2):
            self.assertFalse(disclaimer.has_accepted_current(self.member))
            self.assertEqual(self.client.get(URL).json(), {"currentVersion": 2, "accepted": False, "acceptedAt": None})
            self.assertEqual(self.accept(version=1).status_code, 400)  # the old text is no longer accepted
            response = self.accept(version=2)
            self.assertEqual(response.status_code, 201)
            self.assertTrue(disclaimer.has_accepted_current(self.member))
        self.assertEqual(sorted(DisclaimerAcceptance.objects.values_list("version", flat=True)), [1, 2])

    def test_acceptance_is_per_member(self):
        other = make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das")
        self.accept()
        self.assertEqual(client_for(other).get(URL).json()["accepted"], False)  # Asha's acceptance is not Bela's
        self.assertFalse(disclaimer.has_accepted_current(other))
        self.assertEqual(self.accept(client_for(other)).status_code, 201)
        self.assertEqual(DisclaimerAcceptance.objects.count(), 2)

    def test_the_response_never_contains_private_data(self):
        body = self.accept().content + self.client.get(URL).content
        for private in (self.profile.reg_no.encode(), self.profile.mobile.encode(), b"asha@example.com", self.profile.jaago_id.encode()):
            self.assertNotIn(private, body)


# ===================================================================== access
class AccessTests(DisclaimerBase):
    def test_anonymous_gets_401(self):
        for call in (lambda c: c.get(URL), lambda c: c.post(URL, BODY, format="json")):
            self.assertEqual(call(client_for()).status_code, 401)
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_a_member_without_a_profile_gets_403(self):
        newcomer = client_for(make_member("new@example.com", profile=False))
        for response in (newcomer.get(URL), newcomer.post(URL, BODY, format="json")):
            self.assertEqual(response.status_code, 403)
            self.assertEqual(response.json(), {"error": "Complete onboarding first."})
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_admins_get_403(self):
        for role, team in ((Role.MAIN_ADMIN, None), (Role.LOCAL_ADMIN, Team.ATTENDANCE), (Role.LOCAL_ADMIN, Team.EVENTS)):
            admin = client_for(make_admin(f"{role}{team}@example.com", role, team))
            with self.subTest(role=role, team=team):
                self.assertEqual(admin.get(URL).status_code, 403)
                self.assertEqual(admin.post(URL, BODY, format="json").status_code, 403)
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_a_disabled_member_is_refused(self):
        self.member.is_active = False
        self.member.save()
        self.assertIn(self.accept().status_code, (401, 403))
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_other_methods_are_not_allowed(self):
        self.accept()
        for method in ("put", "patch", "delete"):
            self.assertEqual(getattr(self.client, method)(URL, BODY, format="json").status_code, 405)
        self.assertEqual(DisclaimerAcceptance.objects.count(), 1)

    def test_posts_are_throttled_per_member_and_gets_are_not(self):
        other = client_for(make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das"))
        with mock.patch.object(DisclaimerRateThrottle, "THROTTLE_RATES", {"disclaimer": "3/min"}):
            codes = [self.accept(version=9).status_code for _ in range(4)]
            others = self.accept(other).status_code
            reads = [self.client.get(URL).status_code for _ in range(6)]
        self.assertEqual(codes, [400, 400, 400, 429])
        self.assertEqual(others, 201)
        self.assertEqual(set(reads), {200})


# ===================================================================== validation
class ValidationTests(DisclaimerBase):
    BOXES = ("guidelines", "privacyPolicy", "recordsKept")

    def assert_rejected(self, response, field):
        self.assertEqual(response.status_code, 400, response.content)
        self.assertIn(field, response.json()["fields"])
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_each_box_false_missing_or_not_a_real_true_is_rejected(self):
        for box in self.BOXES:
            for label, value in {"false": False, "missing": ..., "null": None, "string true": "true", "string True": "True",
                                 "number 1": 1, "yes": "yes", "empty": "", "list": [True], "object": {}}.items():
                with self.subTest(box=box, value=label):
                    self.assert_rejected(self.accept(**{box: value}), box if box != "privacyPolicy" else "privacyPolicy")

    def test_all_three_missing_or_an_empty_body(self):
        for body in ({}, {"version": 1}, None):
            response = self.client.post(URL, body or {}, format="json")
            self.assertEqual(response.status_code, 400)
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_stale_future_and_invalid_versions_are_rejected(self):
        cases = {
            "zero": 0, "negative": -1, "future": 2, "far future": 999999, "string": "1", "float": 1.0, "float 1.5": 1.5,
            "bool": True, "null": None, "missing": ..., "list": [1], "huge": 10 ** 30,
        }
        for label, value in cases.items():
            with self.subTest(version=label):
                self.assert_rejected(self.accept(version=value), "version")

    def test_a_stale_version_says_so(self):
        with override_settings(DISCLAIMER_CURRENT_VERSION=3):
            response = self.accept(version=2)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["fields"]["version"], [disclaimer.STALE_VERSION_MESSAGE])

    def test_non_json_and_malformed_bodies(self):
        self.assertEqual(self.client.post(URL, "not json", content_type="application/json").status_code, 400)
        self.assertEqual(self.client.post(URL, json.dumps([1, 2]), content_type="application/json").status_code, 400)
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_client_supplied_time_member_and_id_are_ignored(self):
        other = make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das")
        response = self.accept(acceptedAt="2001-01-01T00:00:00Z", accepted_at="2001-01-01T00:00:00Z",
                               member=other.member_profile.pk, memberId=other.member_profile.pk, id=999, userId=other.pk)
        self.assertEqual(response.status_code, 201, response.content)
        row = DisclaimerAcceptance.objects.get()
        self.assertEqual(row.member, self.profile)
        self.assertGreater(row.accepted_at.year, 2020)
        self.assertFalse(DisclaimerAcceptance.objects.filter(member=other.member_profile).exists())
        self.assertNotEqual(row.pk, 999)

    def test_the_repeat_ignores_a_different_client_time(self):
        first = self.accept().json()
        again = self.accept(acceptedAt="2001-01-01T00:00:00Z")
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.json(), first)


# ===================================================================== the setting
class SettingTests(TestCase):
    def test_the_default_version_is_one(self):
        from django.conf import settings
        self.assertEqual(settings.DISCLAIMER_CURRENT_VERSION, 1)
        self.assertEqual(disclaimer.current_version(), 1)

    def test_a_misconfigured_version_fails_loudly_instead_of_accepting_anything(self):
        member = make_member("asha@example.com")
        for bad in (0, -1, "1", 1.5, None, True):
            with self.subTest(bad=bad), override_settings(DISCLAIMER_CURRENT_VERSION=bad):
                with self.assertRaises(ImproperlyConfigured):
                    disclaimer.current_version()
                with self.assertRaises(ImproperlyConfigured):
                    disclaimer.has_accepted_current(member)


# ===================================================================== the helper for other apps
class HelperTests(DisclaimerBase):
    def test_has_accepted_current(self):
        self.assertFalse(disclaimer.has_accepted_current(self.member))
        self.accept()
        self.assertTrue(disclaimer.has_accepted_current(self.member))

    def test_helper_is_false_for_everyone_who_is_not_an_active_accepted_member(self):
        self.accept()
        self.assertFalse(disclaimer.has_accepted_current(None))
        self.assertFalse(disclaimer.has_accepted_current(make_member("n@example.com", profile=False)))
        self.assertFalse(disclaimer.has_accepted_current(make_admin("m@example.com")))
        self.member.is_active = False
        self.assertFalse(disclaimer.has_accepted_current(self.member))

    def test_helper_does_not_need_the_model_and_costs_one_query(self):
        self.accept()
        with CaptureQueriesContext(connection) as ctx:
            self.assertTrue(disclaimer.has_accepted_current(self.member))
        self.assertEqual(len(ctx), 1)

    def test_a_broken_acceptance_for_another_version_does_not_count(self):
        DisclaimerAcceptance.objects.create(member=self.profile, version=7, guidelines=True, privacy_policy=True, records_kept=True)
        self.assertFalse(disclaimer.has_accepted_current(self.member))


# ===================================================================== audit
class AuditTests(DisclaimerBase):
    def test_the_audit_entry_contains_the_version_only(self):
        self.accept()
        entry = AuditLog.objects.get(action="disclaimer.accept")
        self.assertEqual(entry.actor, self.member)
        self.assertEqual(entry.extra, {"version": 1})
        self.assertEqual(entry.target, f"accounts.memberprofile:{self.profile.pk}")
        flat = f"{entry.extra} {entry.target}"
        for private in (self.profile.reg_no, self.profile.mobile, self.profile.name, self.profile.jaago_id):
            self.assertNotIn(private, flat)

    def test_failed_or_repeated_requests_write_no_audit_entry(self):
        self.accept(version=5)
        self.accept(guidelines=False)
        self.assertFalse(AuditLog.objects.filter(action="disclaimer.accept").exists())

    def test_acceptance_rolls_back_if_the_audit_write_fails(self):
        with mock.patch("apps.accounts.disclaimer.log_action", side_effect=RuntimeError("audit down")):
            with self.assertRaises(RuntimeError):
                disclaimer.accept(self.profile, 1)
        self.assertFalse(DisclaimerAcceptance.objects.exists())


# ===================================================================== race
class RaceTests(DisclaimerBase):
    def test_the_losing_request_gets_200_with_the_winners_row_not_500(self):
        winner = DisclaimerAcceptance.objects.create(member=self.profile, version=1, guidelines=True, privacy_policy=True, records_kept=True)

        def lost(*args, **kwargs):  # our lookup missed the winner's row; the insert's validation sees it
            return DisclaimerAcceptance.objects.create(member=self.profile, version=1, guidelines=True, privacy_policy=True, records_kept=True)

        with mock.patch.object(DisclaimerAcceptance.objects, "get_or_create", side_effect=lost):
            response = self.accept()
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(DisclaimerAcceptance.objects.count(), 1)
        self.assertEqual(response.json()["version"], winner.version)
        self.assertFalse(AuditLog.objects.filter(action="disclaimer.accept").exists())

    def test_unrelated_validation_errors_are_not_masked(self):
        error = DjangoValidationError({"guidelines": ["Something else."]})
        with mock.patch.object(DisclaimerAcceptance.objects, "get_or_create", side_effect=error):
            with self.assertRaises(DjangoValidationError):
                disclaimer.accept(self.profile, 1)
        mixed = DjangoValidationError({"__all__": [DjangoValidationError("dup", code="unique_together")], "guidelines": ["bad"]})
        DisclaimerAcceptance.objects.create(member=self.profile, version=1, guidelines=True, privacy_policy=True, records_kept=True)
        with mock.patch.object(DisclaimerAcceptance.objects, "get_or_create", side_effect=mixed):
            with self.assertRaises(DjangoValidationError):
                disclaimer.accept(self.profile, 1)

    def test_database_integrity_errors_are_not_swallowed(self):
        with mock.patch.object(DisclaimerAcceptance.objects, "get_or_create", side_effect=IntegrityError("boom")):
            with self.assertRaises(IntegrityError):
                disclaimer.accept(self.profile, 1)


# ===================================================================== constraints and immutability
def make_row(profile, version=1, **overrides):
    values = dict(member=profile, version=version, guidelines=True, privacy_policy=True, records_kept=True)
    values.update(overrides)
    return DisclaimerAcceptance(**values)


class ConstraintTests(DisclaimerBase):
    def test_unique_per_member_and_version(self):
        make_row(self.profile).save()
        with self.assertRaises(DjangoValidationError):
            make_row(self.profile).save()
        make_row(self.profile, version=2).save()  # another version is fine
        self.assertEqual(DisclaimerAcceptance.objects.count(), 2)

    def test_the_database_itself_rejects_a_duplicate(self):
        make_row(self.profile).save()
        with self.assertRaises(IntegrityError), transaction.atomic():
            DisclaimerAcceptance._base_manager.bulk_create([make_row(self.profile)])

    def test_all_three_boxes_must_be_true_in_the_model_and_the_database(self):
        for box in ("guidelines", "privacy_policy", "records_kept"):
            with self.subTest(box=box):
                with self.assertRaises(DjangoValidationError):
                    make_row(self.profile, **{box: False}).save()
                with self.assertRaises(IntegrityError), transaction.atomic():
                    DisclaimerAcceptance._base_manager.bulk_create([make_row(self.profile, **{box: False})])
        self.assertFalse(DisclaimerAcceptance.objects.exists())

    def test_the_version_must_be_positive_in_the_model_and_the_database(self):
        with self.assertRaises(DjangoValidationError):
            make_row(self.profile, version=0).save()
        with self.assertRaises(IntegrityError), transaction.atomic():
            DisclaimerAcceptance._base_manager.bulk_create([make_row(self.profile, version=0)])

    def test_the_member_is_required(self):
        with self.assertRaises(Exception):
            DisclaimerAcceptance(version=1, guidelines=True, privacy_policy=True, records_kept=True).save()


class ImmutabilityTests(DisclaimerBase):
    def setUp(self):
        super().setUp()
        self.row = make_row(self.profile)
        self.row.save()

    def test_a_row_cannot_be_edited_or_deleted(self):
        self.row.version = 5
        attempts = {
            "save": self.row.save,
            "instance delete": self.row.delete,
            "queryset delete": lambda: DisclaimerAcceptance.objects.all().delete(),
            "queryset update": lambda: DisclaimerAcceptance.objects.all().update(version=9),
            "bulk_update": lambda: DisclaimerAcceptance.objects.bulk_update([self.row], ["version"]),
            "update_or_create": lambda: DisclaimerAcceptance.objects.update_or_create(
                member=self.profile, version=1, defaults={"guidelines": True}),
        }
        for label, attempt in attempts.items():
            with self.subTest(label):
                with self.assertRaises(DisclaimerImmutableError), transaction.atomic():  # own savepoint
                    attempt()
        self.assertEqual(DisclaimerAcceptance.objects.get().version, 1)

    def test_the_member_profile_cannot_be_deleted_while_it_has_an_acceptance(self):
        from django.db.models import ProtectedError

        with self.assertRaises(ProtectedError):
            self.profile.delete()
        with self.assertRaises(ProtectedError):
            self.member.delete()

    def test_bulk_create_validates_every_row(self):
        other = make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das").member_profile
        with self.assertRaises(DjangoValidationError):
            DisclaimerAcceptance.objects.bulk_create([make_row(other), make_row(other, guidelines=False)])
        self.assertFalse(DisclaimerAcceptance.objects.filter(member=other).exists())  # the whole batch rolled back
        with self.assertRaises(DjangoValidationError):
            DisclaimerAcceptance.objects.bulk_create([make_row(self.profile)])  # duplicate
        created = DisclaimerAcceptance.objects.bulk_create([make_row(other), make_row(other, version=2)])
        self.assertEqual(len(created), 2)

    def test_bulk_create_conflict_options_are_refused(self):
        other = make_member("b@example.com", reg_no="2301010043", mobile="9876543211", name="Bela Das").member_profile
        for option in ({"ignore_conflicts": True}, {"update_conflicts": True, "update_fields": ["version"], "unique_fields": ["member", "version"]}):
            with self.subTest(option=sorted(option)):
                with self.assertRaises(DisclaimerImmutableError):
                    DisclaimerAcceptance.objects.bulk_create([make_row(other)], **option)

    def test_fixture_loading_cannot_overwrite_a_row(self):
        text = json.dumps([{"model": "accounts.disclaimeracceptance", "pk": self.row.pk, "fields": {
            "member": self.profile.pk, "version": 1, "guidelines": True, "privacy_policy": True, "records_kept": True,
            "accepted_at": "2001-01-01T00:00:00Z"}}])
        with self.assertRaises(DisclaimerImmutableError):
            for obj in django_serializers.deserialize("json", text):
                obj.save()
        self.row.refresh_from_db()
        self.assertGreater(self.row.accepted_at.year, 2020)

    def test_fixture_loading_cannot_insert_an_invalid_row(self):
        text = json.dumps([{"model": "accounts.disclaimeracceptance", "fields": {
            "member": self.profile.pk, "version": 2, "guidelines": True, "privacy_policy": False, "records_kept": True,
            "accepted_at": "2026-11-20T10:00:00Z"}}])
        with self.assertRaises(IntegrityError), transaction.atomic():
            for obj in django_serializers.deserialize("json", text):
                obj.save()
        self.assertEqual(DisclaimerAcceptance.objects.count(), 1)

    def test_no_endpoint_can_change_or_remove_an_acceptance(self):
        for method in ("put", "patch", "delete"):
            for url in (URL, f"{URL}{self.row.pk}/"):
                self.assertIn(getattr(self.client, method)(url, BODY, format="json").status_code, (404, 405))
        self.assertEqual(DisclaimerAcceptance.objects.count(), 1)
