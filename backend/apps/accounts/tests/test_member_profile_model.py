"""Task 1.3 — MemberProfile model, validators, constraints and JAAGO ID generation.
Needs Django:  python manage.py test apps.accounts.tests.test_member_profile_model
"""
import threading
from datetime import date
from unittest import mock, skipUnless

from django.core.exceptions import ValidationError
from django.db import IntegrityError, connection, transaction
from django.test import TestCase, TransactionTestCase, override_settings

from apps.accounts.models import JaagoIdSequence, MemberProfile, Role, User
from apps.accounts.services import create_member_profile, next_jaago_id, normalise_mobile

from .helpers import FAST_HASHER, make_admin, make_member

VALID = dict(name="Asha Rao", semester=3, reg_no="2301010042", mobile="9876543210")


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class MemberProfileModelTests(TestCase):
    def test_profile_is_created_with_a_jaago_id_and_todays_join_date(self):
        user = User.objects.create_user("a@example.com")
        profile = create_member_profile(user, **VALID)
        self.assertRegex(profile.jaago_id, r"^JG-\d{4}-\d{4}$")
        self.assertEqual(profile.joined_at, date.today())
        self.assertEqual(user.member_profile, profile)
        self.assertEqual(profile.skills, [])

    def test_mobile_is_normalised(self):
        self.assertEqual(normalise_mobile(" +91 98765-43210 "), "+919876543210")
        profile = create_member_profile(User.objects.create_user("a@example.com"), **{**VALID, "mobile": "98765 43210"})
        self.assertEqual(profile.mobile, "9876543210")

    def test_reg_no_is_ascii_letters_and_digits_of_any_length_up_to_the_column(self):
        user = User.objects.create_user("a@example.com")
        for bad in ("", "2301 010042", "2301-010042", "２３０１０１００４２", "x" * 65):  # full-width digits; one past the column size
            with self.subTest(reg_no=bad), self.assertRaises(ValidationError):
                create_member_profile(user, **{**VALID, "reg_no": bad})

    def test_reg_no_accepts_letters_digits_and_is_stored_in_upper_case(self):
        for n, (given, stored) in enumerate((("123", "123"), ("22bce0042", "22BCE0042"), ("A" * 64, "A" * 64), (" 2301010042 ", "2301010042"))):
            user = User.objects.create_user(f"u{n}@example.com")
            self.assertEqual(create_member_profile(user, **{**VALID, "reg_no": given}).reg_no, stored)

    def test_reg_no_is_unique_whatever_the_letter_case(self):
        create_member_profile(User.objects.create_user("a@example.com"), **{**VALID, "reg_no": "22bce0042"})
        with self.assertRaises(ValidationError):
            create_member_profile(User.objects.create_user("b@example.com"), **{**VALID, "reg_no": "22BCE0042"})

    def test_semester_must_be_1_to_8(self):
        user = User.objects.create_user("a@example.com")
        for bad in (0, 9, -1):
            with self.subTest(semester=bad), self.assertRaises(ValidationError):
                create_member_profile(user, **{**VALID, "semester": bad})
        for ok in (1, 8):
            u = User.objects.create_user(f"s{ok}@example.com")
            self.assertEqual(create_member_profile(u, **{**VALID, "semester": ok, "reg_no": f"230101004{ok}"}).semester, ok)

    def test_mobile_must_look_like_a_phone_number(self):
        user = User.objects.create_user("a@example.com")
        for bad in ("12345", "abcdefghij", "98765432101234567", "98765 4321x"):
            with self.subTest(mobile=bad), self.assertRaises(ValidationError):
                create_member_profile(user, **{**VALID, "mobile": bad})

    def test_reg_no_is_unique(self):
        make_member("a@example.com", reg_no="2301010042")
        with self.assertRaises(ValidationError):
            make_member("b@example.com", reg_no="2301010042")

    def test_one_profile_per_user(self):
        user = make_member("a@example.com")
        with self.assertRaises(ValidationError):
            create_member_profile(user, **{**VALID, "reg_no": "2301010043"})

    def test_admins_cannot_have_a_member_profile(self):
        with self.assertRaises(ValidationError):
            create_member_profile(make_admin(), **VALID)

    def test_skills_are_validated(self):
        user = User.objects.create_user("a@example.com")
        for bad in ("python", [""], [1], ["x" * 41], ["s"] * 21):
            with self.subTest(skills=bad), self.assertRaises(ValidationError):
                create_member_profile(user, **{**VALID, "skills": bad})

    def test_a_list_of_valid_skills_is_accepted(self):
        user = User.objects.create_user("a@example.com")
        profile = create_member_profile(user, **{**VALID, "skills": ["python"]})
        self.assertEqual(profile.skills, ["python"])


    def test_database_rejects_bad_values_even_when_validators_are_skipped(self):
        user = User.objects.create_user("a@example.com")
        base = dict(user=user, jaago_id="JG-2026-0001", name="A", semester=3, reg_no="2301010042", mobile="9876543210")
        for field, bad in (("semester", 9), ("reg_no", "bad value!"), ("jaago_id", "XX-1")):
            with self.subTest(field=field), self.assertRaises(IntegrityError), transaction.atomic():
                MemberProfile(**{**base, field: bad}).save()  # save() skips validators on purpose

    def test_deleting_the_user_deletes_the_profile(self):
        user = make_member()
        user.delete()
        self.assertEqual(MemberProfile.objects.count(), 0)


@override_settings(PASSWORD_HASHERS=FAST_HASHER)
class JaagoIdTests(TestCase):
    def test_ids_are_sequential_within_a_year(self):
        a, b, c = next_jaago_id(), next_jaago_id(), next_jaago_id()
        year = date.today().year
        self.assertEqual([a, b, c], [f"JG-{year}-0001", f"JG-{year}-0002", f"JG-{year}-0003"])

    def test_counter_restarts_in_a_new_year(self):
        with mock.patch("apps.accounts.services.timezone.localdate", return_value=date(2026, 12, 31)):
            self.assertEqual(next_jaago_id(), "JG-2026-0001")
        with mock.patch("apps.accounts.services.timezone.localdate", return_value=date(2027, 1, 1)):
            self.assertEqual(next_jaago_id(), "JG-2027-0001")

    def test_format_grows_past_four_digits_instead_of_breaking(self):
        year = date.today().year
        JaagoIdSequence.objects.create(year=year, last_number=9999)
        self.assertEqual(next_jaago_id(), f"JG-{year}-10000")

    def test_failed_registration_does_not_burn_a_number(self):
        user = User.objects.create_user("a@example.com")
        with self.assertRaises(ValidationError):
            create_member_profile(user, **{**VALID, "reg_no": "bad value!"})
        year = date.today().year
        self.assertEqual(create_member_profile(user, **VALID).jaago_id, f"JG-{year}-0001")

    def test_two_profiles_never_share_an_id(self):
        ids = {make_member(f"m{i}@example.com", reg_no=f"230101{i:04d}").member_profile.jaago_id for i in range(10)}
        self.assertEqual(len(ids), 10)


@skipUnless(connection.vendor == "postgresql", "row-lock concurrency needs PostgreSQL (SQLite serialises writers anyway)")
class JaagoIdConcurrencyTests(TransactionTestCase):
    """Run with DATABASE_URL pointing at PostgreSQL:  python manage.py test apps.accounts.tests.test_member_profile_model"""

    def test_parallel_registrations_get_distinct_ids(self):
        results, errors = [], []

        def register(n):
            try:
                user = User.objects.create_user(f"p{n}@example.com")
                profile = create_member_profile(user, **{**VALID, "reg_no": f"2301{n:06d}"})
                results.append(profile.jaago_id)
            except Exception as exc:  # noqa: BLE001 - collected and asserted below
                errors.append(exc)
            finally:
                connection.close()

        threads = [threading.Thread(target=register, args=(n,)) for n in range(12)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(errors, [])
        self.assertEqual(len(results), 12)
        self.assertEqual(len(set(results)), 12)
