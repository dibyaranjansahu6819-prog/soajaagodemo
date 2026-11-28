"""Admin sign-in by an e-mailed one-time password, the main admin from .env, the emergency / setup commands, and the
safe change of an admin's sign-in e-mail. The captcha provider is mocked; mail goes to Django's in-memory outbox.

    python manage.py test apps.accounts.tests.test_admin_otp
"""
import re
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken

from apps.accounts import captcha
from apps.accounts.models import AdminEmailChange, AdminLoginCode, AdminProfile, Role, Team, User
from apps.accounts.sessions import issue_tokens
from apps.accounts.throttles import AdminLoginRateThrottle
from apps.audit.models import AuditLog

from .helpers import FAST_HASHER, client_for, make_admin, make_member

REQUEST = "/api/v1/auth/admin/code/request/"
VERIFY = "/api/v1/auth/admin/code/verify/"
CANCEL_LINK = "/api/v1/auth/admin/email-change/cancel/"
CHANGE = "/api/v1/admin/account/email-change/"
CONFIRM = CHANGE + "confirm/"
CANCEL = CHANGE + "cancel/"
LOCAL_ADMINS = "/api/v1/admin/local-admins/"
COOKIE = "jaago_admin_refresh"
GENERIC_REFUSAL = "That password is wrong or has expired. Ask for a new one."
CODE_IN_MAIL = re.compile(r"\n\s+([A-Z2-9]{5}-[A-Z2-9]{5})\n")


def code_in(message):
    found = CODE_IN_MAIL.search(message.body)
    assert found, message.body
    return found.group(1)


@override_settings(PASSWORD_HASHERS=FAST_HASHER, MAIN_ADMIN_EMAIL="")
class OtpBase(TestCase):
    def setUp(self):
        cache.clear()
        for patcher in (
            mock.patch("apps.accounts.captcha.verify_captcha", return_value=None),
            mock.patch.object(AdminLoginRateThrottle, "THROTTLE_RATES", {"auth_admin": "1000/min"}),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.client = APIClient()
        self.main = make_admin("main@example.com")
        self.local = make_admin("desk@example.com", Role.LOCAL_ADMIN, Team.ATTENDANCE)

    def ask(self, email="main@example.com", client=None):
        return (client or self.client).post(REQUEST, {"email": email, "captchaToken": "ok"}, format="json")

    def sign_in(self, email, code, client=None):
        return (client or self.client).post(VERIFY, {"email": email, "code": code}, format="json")

    def ask_and_get_code(self, email="main@example.com"):
        mail.outbox.clear()
        self.assertEqual(self.ask(email).status_code, 200)
        self.assertEqual(len(mail.outbox), 1, f"no e-mail was sent to {email}")
        return code_in(mail.outbox[0])


class RequestCodeTests(OtpBase):
    def test_an_admin_gets_one_e_mail_with_a_code_and_the_answer_never_says_whether_the_e_mail_exists(self):
        known = self.ask()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["main@example.com"])
        unknown = self.ask("nobody@example.com")
        self.assertEqual((known.status_code, unknown.status_code), (200, 200))
        self.assertEqual(known.json(), unknown.json())
        self.assertEqual(len(mail.outbox), 1)  # nothing for the unknown address
        row = AdminLoginCode.objects.get(user=self.main)
        self.assertEqual(row.expires_at - row.created_at < timedelta(minutes=11), True)

    def test_members_disabled_removed_and_locked_admins_get_nothing(self):
        make_member("member@example.com")
        self.local.is_active = False
        self.local.save()
        gone = make_admin("gone@example.com", Role.LOCAL_ADMIN, Team.EVENTS)
        AdminProfile.objects.create(user=gone, removed_at=timezone.now())
        locked = make_admin("locked@example.com", Role.LOCAL_ADMIN, Team.EVENTS)
        locked.locked_until = timezone.now() + timedelta(minutes=5)
        locked.save()
        for email in ("member@example.com", "desk@example.com", "gone@example.com", "locked@example.com"):
            with self.subTest(email=email):
                self.assertEqual(self.ask(email).status_code, 200)
        for blank in ("", "   "):  # not even an e-mail: refused as bad input
            self.assertEqual(self.ask(blank).status_code, 400)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(AdminLoginCode.objects.count(), 0)

    def test_the_captcha_comes_first(self):
        with mock.patch("apps.accounts.captcha.verify_captcha", side_effect=captcha.CaptchaFailed):
            self.assertEqual(self.ask().status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_an_account_can_be_asked_only_a_few_times_an_hour(self):
        for _ in range(5):
            self.ask()
        self.assertEqual(len(mail.outbox), 5)
        self.assertEqual(self.ask().status_code, 200)  # still the same answer
        self.assertEqual(len(mail.outbox), 5)  # but no sixth e-mail
        self.assertEqual(AuditLog.objects.filter(action="auth.admin_code_refused", extra__reason="too_many_requests").count(), 1)

    def test_a_new_code_cancels_the_older_one(self):
        first = self.ask_and_get_code()
        second = self.ask_and_get_code()
        self.assertNotEqual(first, second)
        self.assertEqual(self.sign_in("main@example.com", first).status_code, 401)
        self.assertEqual(self.sign_in("main@example.com", second).status_code, 200)

    def test_the_code_is_never_stored_or_logged(self):
        code = self.ask_and_get_code()
        plain = code.replace("-", "")
        self.assertNotIn(plain, AdminLoginCode.objects.get(user=self.main).code_hash)
        self.assertEqual(len(AdminLoginCode.objects.get(user=self.main).code_hash), 64)
        self.sign_in("main@example.com", code)
        blob = " ".join(f"{a.action} {a.extra}" for a in AuditLog.objects.all())
        self.assertNotIn(plain, blob)
        self.assertNotIn(code, blob)
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_code_sent").exists())

    def test_a_mail_outage_does_not_change_the_answer(self):
        with mock.patch("apps.accounts.admin_otp.send_mail", side_effect=OSError("smtp down")):
            self.assertEqual(self.ask().status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_code_email_failed").exists())


class VerifyCodeTests(OtpBase):
    def test_the_right_code_signs_in_once(self):
        code = self.ask_and_get_code()
        r = self.sign_in("main@example.com", code)
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertTrue(body["accessToken"])
        self.assertEqual((body["user"]["email"], body["user"]["role"], body["mustChangePassword"]), ("main@example.com", "main_admin", False))
        self.assertIn(COOKIE, r.cookies)
        self.assertTrue(r.cookies[COOKIE]["httponly"])
        self.assertEqual(self.sign_in("main@example.com", code).status_code, 401)  # works once
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_login", extra__method="one_time_password").exists())

    def test_the_access_token_opens_the_admin_api(self):
        r = self.sign_in("main@example.com", self.ask_and_get_code())
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['accessToken']}")
        self.assertEqual(client.get("/api/v1/admin/local-admins/").status_code, 200)

    def test_typing_style_does_not_matter(self):
        code = self.ask_and_get_code()
        typed = " " + code.lower().replace("-", " ") + " "
        self.assertEqual(self.sign_in("MAIN@example.com", typed).status_code, 200)

    def test_every_failure_is_the_same_401(self):
        good = self.ask_and_get_code("desk@example.com")
        self.local.is_active = False
        self.local.save()
        cases = [
            ("main@example.com", "ABCDE-FGHJK"),  # no code was ever asked for
            ("nobody@example.com", good),  # unknown e-mail
            ("desk@example.com", good),  # disabled account
            ("main@example.com", "short"),
        ]
        for email, code in cases:
            with self.subTest(email=email, code=code):
                r = self.sign_in(email, code)
                self.assertEqual(r.status_code, 401)
                self.assertEqual(r.json(), {"error": GENERIC_REFUSAL})

    def test_a_blank_code_is_refused_as_bad_input(self):
        self.assertEqual(self.sign_in("main@example.com", "").status_code, 400)

    def test_a_code_belongs_to_one_admin(self):
        code = self.ask_and_get_code("main@example.com")
        self.ask("desk@example.com")
        self.assertEqual(self.sign_in("desk@example.com", code).status_code, 401)

    def test_five_wrong_guesses_kill_the_code_even_for_the_right_one(self):
        code = self.ask_and_get_code()
        for _ in range(5):
            self.assertEqual(self.sign_in("main@example.com", "AAAAA-AAAAA").status_code, 401)
        self.assertEqual(self.sign_in("main@example.com", code).status_code, 401)
        self.assertEqual(AdminLoginCode.objects.get(user=self.main).tries, 5)

    def test_wrong_guesses_never_lock_the_account(self):
        for _ in range(12):
            self.ask()
            for _ in range(5):
                self.sign_in("main@example.com", "AAAAA-AAAAA")
            mail.outbox.clear()
            AdminLoginCode.objects.all().delete()
        self.main.refresh_from_db()
        self.assertEqual((self.main.failed_login_count, self.main.locked_until), (0, None))
        self.assertEqual(self.sign_in("main@example.com", self.ask_and_get_code()).status_code, 200)

    def test_an_expired_code_is_refused(self):
        code = self.ask_and_get_code()
        AdminLoginCode.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.sign_in("main@example.com", code).status_code, 401)

    def test_a_locked_account_cannot_sign_in(self):
        code = self.ask_and_get_code()
        self.main.locked_until = timezone.now() + timedelta(minutes=5)
        self.main.save()
        self.assertEqual(self.sign_in("main@example.com", code).status_code, 401)

    def test_old_password_sign_in_is_switched_off(self):
        r = APIClient().post("/api/v1/auth/admin/login/", {"email": "main@example.com", "password": "x", "captchaToken": "x"}, format="json")
        self.assertEqual(r.status_code, 404)
        # a signed-in admin has no password to change either
        r = client_for(self.main).post("/api/v1/auth/admin/change-password/", {"currentPassword": "x", "newPassword": "y" * 12}, format="json")
        self.assertEqual(r.status_code, 404)

    def test_a_member_cannot_use_it(self):
        member = make_member("member@example.com")
        self.ask("member@example.com")
        self.assertEqual(self.sign_in("member@example.com", "ABCDE-FGHJK").status_code, 401)
        self.assertEqual(AdminLoginCode.objects.filter(user=member).count(), 0)


class LocalAdminWithoutPasswordTests(OtpBase):
    def test_a_new_local_admin_has_no_password_and_signs_in_with_a_code(self):
        r = client_for(self.main).post(LOCAL_ADMINS, {"name": "Event Desk", "email": "New@Example.com", "team": "events"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertNotIn("temporaryPassword", r.json())
        user = User.objects.get(email="new@example.com")
        self.assertFalse(user.has_usable_password())
        self.assertFalse(user.must_change_password)
        signed = self.sign_in("new@example.com", self.ask_and_get_code("new@example.com"))
        self.assertEqual((signed.status_code, signed.json()["user"]["team"]), (200, "events"))


@override_settings(MAIN_ADMIN_EMAIL="owner@example.org", MAIN_ADMIN_NAME="Owner")
class MainAdminFromEnvTests(OtpBase):
    def setUp(self):
        super().setUp()
        User.objects.all().delete()

    def test_the_first_request_creates_the_main_admin_without_a_password(self):
        self.assertEqual(self.ask("Owner@Example.org").status_code, 200)
        user = User.objects.get(email="owner@example.org")
        self.assertEqual((user.role, user.team, user.is_active), (Role.MAIN_ADMIN, None, True))
        self.assertFalse(user.has_usable_password())
        self.assertEqual(AdminProfile.objects.get(user=user).name, "Owner")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.sign_in("owner@example.org", code_in(mail.outbox[0])).status_code, 200)
        self.ask("owner@example.org")
        self.assertEqual(User.objects.count(), 1)  # not created twice

    def test_nothing_is_created_for_any_other_e_mail(self):
        self.ask("someone@example.org")
        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(len(mail.outbox), 0)

    def test_it_never_makes_a_second_main_admin_while_one_is_active(self):
        make_admin("boss@example.com")
        self.ask("owner@example.org")
        self.assertFalse(User.objects.filter(email="owner@example.org").exists())

    def test_a_disabled_main_admin_does_not_block_the_first_one(self):
        old = make_admin("boss@example.com")
        old.is_active = False
        old.save()
        self.ask("owner@example.org")
        self.assertTrue(User.objects.filter(email="owner@example.org", role=Role.MAIN_ADMIN).exists())

    def test_an_e_mail_that_belongs_to_a_member_is_never_turned_into_an_admin(self):
        member = make_member("owner@example.org")
        self.ask("owner@example.org")
        member.refresh_from_db()
        self.assertEqual(member.role, Role.MEMBER)
        self.assertEqual(len(mail.outbox), 0)

    def test_the_command_does_the_same(self):
        out = StringIO()
        call_command("ensure_main_admin", stdout=out)
        self.assertIn("Created the main admin owner@example.org", out.getvalue())
        out = StringIO()
        call_command("ensure_main_admin", stdout=out)
        self.assertIn("already exists", out.getvalue())

    @override_settings(MAIN_ADMIN_EMAIL="")
    def test_the_command_needs_the_setting(self):
        out = StringIO()
        call_command("ensure_main_admin", stdout=out)
        self.assertIn("MAIN_ADMIN_EMAIL is empty", out.getvalue())


class CommandTests(OtpBase):
    def test_the_emergency_command_prints_a_working_code_and_is_audited(self):
        out = StringIO()
        call_command("issue_admin_code", "main@example.com", stdout=out)
        code = re.search(r"([A-Z2-9]{5}-[A-Z2-9]{5})", out.getvalue()).group(1)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(self.sign_in("main@example.com", code).status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_code_emergency").exists())
        self.assertNotIn(code.replace("-", ""), " ".join(str(a.extra) for a in AuditLog.objects.all()))

    def test_the_emergency_command_needs_a_real_active_admin(self):
        make_member("member@example.com")
        self.local.is_active = False
        self.local.save()
        for email in ("nobody@example.com", "member@example.com", "desk@example.com"):
            with self.assertRaises(CommandError):
                call_command("issue_admin_code", email, stdout=StringIO())

    def test_create_admin_makes_a_passwordless_account(self):
        call_command("create_admin", "--email", "Second@Example.com", "--name", "Second", "--role", "main_admin", stdout=StringIO())
        user = User.objects.get(email="second@example.com")
        self.assertEqual((user.role, user.is_active, user.has_usable_password()), (Role.MAIN_ADMIN, True, False))
        call_command("create_admin", "--email", "d2@example.com", "--name", "D", "--role", "local_admin", "--team", "events", stdout=StringIO())
        self.assertEqual(User.objects.get(email="d2@example.com").team, Team.EVENTS)
        for args in (["--email", "second@example.com", "--name", "x"], ["--email", "d3@example.com", "--name", "x", "--role", "local_admin"],
                     ["--email", "d4@example.com", "--name", "x", "--role", "main_admin", "--team", "events"]):
            with self.assertRaises(CommandError):
                call_command("create_admin", *args, stdout=StringIO())

    def test_the_demo_accounts_are_switched_off_only_when_asked(self):
        demo = [make_admin("main@soajaago.com"), make_admin("attendance@soajaago.com", Role.LOCAL_ADMIN, Team.ATTENDANCE),
                make_admin("events@soajaago.com", Role.LOCAL_ADMIN, Team.EVENTS)]
        issue_tokens(demo[0])
        out = StringIO()
        call_command("retire_demo_admins", stdout=out)
        self.assertIn("Nothing changed", out.getvalue())
        self.assertTrue(all(User.objects.get(pk=u.pk).is_active for u in demo))
        call_command("retire_demo_admins", "--yes", stdout=StringIO())
        for u in demo:
            fresh = User.objects.get(pk=u.pk)
            self.assertFalse(fresh.is_active)
            self.assertFalse(fresh.has_usable_password())
        self.assertTrue(BlacklistedToken.objects.exists())
        self.assertTrue(User.objects.get(pk=self.main.pk).is_active)  # others are untouched
        self.assertEqual(AuditLog.objects.filter(action="admin.demo_account_retired").count(), 3)


class EmailChangeTests(OtpBase):
    def setUp(self):
        super().setUp()
        self.me = client_for(self.main)

    def start(self, new="fresh@example.com", client=None):
        mail.outbox.clear()
        return (client or self.me).post(CHANGE, {"newEmail": new}, format="json")

    def start_and_confirm(self, new="fresh@example.com"):
        self.assertEqual(self.start(new).status_code, 201)
        code = code_in(mail.outbox[0])
        mail.outbox.clear()
        r = self.me.post(CONFIRM, {"code": code}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        return r

    def make_due(self):
        AdminEmailChange.objects.update(effective_at=timezone.now() - timedelta(minutes=1))

    def test_starting_sends_a_code_to_the_new_address_only(self):
        r = self.start()
        self.assertEqual(r.json(), {"pending": {"newEmail": "fresh@example.com", "confirmed": False, "effectiveAt": None}})
        self.assertEqual([m.to for m in mail.outbox], [["fresh@example.com"]])
        self.assertEqual(self.me.get(CHANGE).json()["pending"]["newEmail"], "fresh@example.com")
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "main@example.com")

    def test_the_new_address_must_be_new_and_valid(self):
        for body in ({"newEmail": "main@example.com"}, {"newEmail": "desk@example.com"}, {"newEmail": "not-an-email"}, {"newEmail": ""}, {}):
            with self.subTest(body=body):
                self.assertEqual(self.me.post(CHANGE, body, format="json").status_code, 400)
        self.assertEqual(AdminEmailChange.objects.count(), 0)
        self.assertEqual(len(mail.outbox), 0)

    def test_confirming_tells_the_old_address_and_starts_the_waiting_time(self):
        r = self.start_and_confirm()
        pending = r.json()["pending"]
        self.assertTrue(pending["confirmed"])
        effective = timezone.datetime.fromisoformat(pending["effectiveAt"])
        self.assertTrue(timedelta(hours=23, minutes=59) < effective - timezone.now() <= timedelta(hours=24))
        self.assertEqual([m.to for m in mail.outbox], [["main@example.com"]])
        self.assertIn("/cancel-email-change?token=", mail.outbox[0].body)
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "main@example.com")  # not yet

    def test_a_wrong_code_does_nothing_and_five_wrong_ones_cancel_the_change(self):
        self.start()
        good = code_in(mail.outbox[0])
        for _ in range(5):
            self.assertEqual(self.me.post(CONFIRM, {"code": "AAAAA-AAAAA"}, format="json").status_code, 400)
        self.assertEqual(self.me.post(CONFIRM, {"code": good}, format="json").status_code, 400)
        self.assertEqual(self.me.get(CHANGE).json(), {"pending": None})

    def test_an_expired_code_is_refused(self):
        self.start()
        code = code_in(mail.outbox[0])
        AdminEmailChange.objects.update(code_expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.me.post(CONFIRM, {"code": code}, format="json").status_code, 400)

    def test_only_the_admin_who_started_it_can_confirm_it(self):
        self.start()
        code = code_in(mail.outbox[0])
        other = client_for(self.local)
        self.assertEqual(other.post(CONFIRM, {"code": code}, format="json").status_code, 400)
        self.assertEqual(self.me.post(CONFIRM, {"code": code}, format="json").status_code, 200)

    def test_it_takes_effect_by_itself_when_either_address_is_used_after_the_waiting_time(self):
        self.start_and_confirm()
        session = issue_tokens(self.main)
        self.assertTrue(session)
        # before the time is up the old address still works and the account is unchanged
        self.assertEqual(self.sign_in("main@example.com", self.ask_and_get_code("main@example.com")).status_code, 200)
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "main@example.com")
        self.make_due()
        mail.outbox.clear()
        self.ask("fresh@example.com")  # asking at the NEW address makes it take over, then sends the code
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "fresh@example.com")
        recipients = sorted(m.to[0] for m in mail.outbox)
        self.assertEqual(recipients, ["fresh@example.com", "fresh@example.com", "main@example.com"])  # notice x2 + the code
        self.assertTrue(BlacklistedToken.objects.exists())  # every old session ended
        self.assertEqual(self.sign_in("main@example.com", "AAAAA-AAAAA").status_code, 401)  # the old address no longer exists
        code = code_in([m for m in mail.outbox if "sign-in password" in m.subject][0])
        self.assertEqual(self.sign_in("fresh@example.com", code).status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_email_changed").exists())

    def test_the_old_address_can_also_trigger_it_and_a_command_can_apply_it(self):
        self.start_and_confirm()
        self.make_due()
        self.ask("main@example.com")  # old address: applied first, so this address is gone and nothing is sent to it
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "fresh@example.com")
        self.start_and_confirm("third@example.com")
        self.make_due()
        out = StringIO()
        call_command("apply_admin_email_changes", stdout=out)
        self.assertIn("Applied 1 change(s)", out.getvalue())
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "third@example.com")

    def test_the_not_me_link_cancels_and_signs_the_account_out_everywhere(self):
        self.start_and_confirm()
        token = re.search(r"token=([A-Za-z0-9_-]+)", mail.outbox[0].body).group(1)
        issue_tokens(self.main)
        public = APIClient()
        self.assertEqual(public.post(CANCEL_LINK, {"token": "x" * 43}, format="json").json(), {"cancelled": False})
        r = public.post(CANCEL_LINK, {"token": token}, format="json")
        self.assertEqual((r.status_code, r.json()), (200, {"cancelled": True}))
        self.assertEqual(public.post(CANCEL_LINK, {"token": token}, format="json").json(), {"cancelled": False})  # once
        self.assertTrue(BlacklistedToken.objects.exists())
        self.make_due()
        self.ask("fresh@example.com")
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "main@example.com")  # it never happened
        self.assertEqual(self.me.get(CHANGE).json(), {"pending": None})

    def test_the_signed_in_admin_can_cancel_their_own_change(self):
        self.start_and_confirm()
        self.assertEqual(self.me.post(CANCEL, format="json").json(), {"pending": None})
        self.make_due()
        self.ask("fresh@example.com")
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "main@example.com")

    def test_if_someone_else_takes_the_address_while_waiting_the_change_is_dropped(self):
        self.start_and_confirm("race@example.com")
        make_member("race@example.com")
        self.make_due()
        self.ask("main@example.com")
        self.main.refresh_from_db()
        self.assertEqual(self.main.email, "main@example.com")
        self.assertTrue(AuditLog.objects.filter(action="auth.admin_email_change_failed").exists())

    def test_a_new_start_replaces_the_earlier_one(self):
        self.start("one@example.com")
        self.start("two@example.com")
        self.assertEqual(AdminEmailChange.objects.filter(cancelled_at__isnull=True).count(), 1)
        self.assertEqual(self.me.get(CHANGE).json()["pending"]["newEmail"], "two@example.com")

    def test_a_local_admin_can_move_their_own_e_mail_but_not_anyone_elses(self):
        mine = client_for(self.local)
        self.assertEqual(self.start("desk2@example.com", client=mine).status_code, 201)
        self.assertEqual(AdminEmailChange.objects.get().user_id, self.local.pk)
        self.assertEqual(self.me.get(CHANGE).json(), {"pending": None})

    def test_members_and_visitors_cannot_use_it(self):
        member = client_for(make_member("member@example.com"))
        for client in (member, APIClient()):
            for method, url in (("get", CHANGE), ("post", CHANGE), ("post", CONFIRM), ("post", CANCEL)):
                r = getattr(client, method)(url, {"newEmail": "x@example.com", "code": "x"}, format="json")
                self.assertIn(r.status_code, (401, 403), (method, url))
        self.assertEqual(AdminEmailChange.objects.count(), 0)

    def test_a_mail_outage_on_start_is_reported_and_leaves_nothing_usable(self):
        with mock.patch("apps.accounts.admin_otp.send_mail", side_effect=OSError("smtp down")):
            r = self.me.post(CHANGE, {"newEmail": "fresh@example.com"}, format="json")
        self.assertEqual(r.status_code, 503)

    def test_a_sign_in_code_cannot_confirm_an_e_mail_change(self):
        code = self.ask_and_get_code("main@example.com")  # a sign-in password, valid on its own
        self.start()
        self.assertEqual(self.me.post(CONFIRM, {"code": code}, format="json").status_code, 400)
