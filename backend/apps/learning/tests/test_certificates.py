"""Tests for task 2.8 (certificates). badge_for / profile / notify are faked through the seam
(apps/learning/cert_deps.py); the Celery job runs eagerly; PDFs are kept in memory."""
import datetime as dt
import re
from types import SimpleNamespace
from unittest import mock

from celery import current_app
from django.core.cache import cache
from django.core.files.storage import InMemoryStorage
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts import roles
from apps.accounts.testing import client_for, make_member, make_role_user
from apps.audit.models import AuditLog
from apps.learning import cert_deps, cert_pdf, cert_views
from apps.learning.models import CODE_ALPHABET, Certificate, make_code
from apps.learning.views import DeniedThrottle, LearningThrottle

SECRET_EMAIL, SECRET_REG = "asha.private@example.com", "2105123456"  # a login e-mail and a 10-digit registration number


def u(name, *args):
    return reverse(f"certificates:{name}", args=args)


def verify_url(code):
    return f"/api/v1/public/certificates/verify/{code}"


@override_settings(CELERY_TASK_ALWAYS_EAGER=True)
class Base(TestCase):
    level_reached = 5

    def setUp(self):
        cache.clear()
        for throttle in (cert_views.CertificateThrottle, cert_views.RequestThrottle,
                         cert_views.VerifyThrottle, LearningThrottle, DeniedThrottle):
            patcher = mock.patch.object(throttle, "rate", "100000/min")
            patcher.start()
            self.addCleanup(patcher.stop)
        # fakes for the other people's pieces, injected through the seam
        self.reached = self.level_reached
        for name, fake in {
            "badge_for": lambda semester, joined: self.reached,
            "get_profile": lambda user: SimpleNamespace(semester=3, joined_at=dt.date(2025, 1, 1), name=getattr(getattr(user, "member_profile", None), "name", "")),
            "notify": mock.Mock(),
        }.items():
            patcher = mock.patch.object(cert_deps, name, fake)
            patcher.start()
            self.addCleanup(patcher.stop)
        patcher = mock.patch.object(Certificate._meta.get_field("pdf"), "storage", InMemoryStorage())
        patcher.start()
        self.addCleanup(patcher.stop)
        previous = current_app.conf.task_always_eager
        current_app.conf.task_always_eager = True
        self.addCleanup(setattr, current_app.conf, "task_always_eager", previous)

        self.users = {}
        for name in (*roles.ALL_ROLES, "member2"):
            if name == roles.MEMBER:  # a real member with a profile; the e-mail and registration number are the private values
                profile = make_member("Asha Rao", reg_no=SECRET_REG)
                profile.user.email = SECRET_EMAIL
                profile.user.save()
                self.users[name] = profile.user
            else:
                self.users[name] = make_role_user(roles.MEMBER if name == "member2" else name)
        self.member, self.member2 = self.as_user(roles.MEMBER), self.as_user("member2")
        self.admin = self.as_user(roles.MAIN_ADMIN)
        self.anon = APIClient()

    def as_user(self, name):
        return client_for(self.users[name])

    def request_cert(self, client=None, level=3, **extra):
        return (client or self.member).post(u("request"), {"badgeLevel": level, **extra}, format="json")

    def issued(self, level=3):
        self.assertEqual(self.request_cert(level=level).status_code, 202)
        return Certificate.objects.get(member=self.users[roles.MEMBER], badge_level=level)


class MemberTests(Base):
    def test_request_runs_the_job_and_issues_a_pdf_with_a_qr(self):
        with mock.patch.object(cert_pdf, "QrCodeWidget", wraps=cert_pdf.QrCodeWidget) as qr:
            r = self.request_cert()
        self.assertEqual(r.status_code, 202, r.content)
        cert = Certificate.objects.get()
        self.assertEqual((cert.status, cert.holder_name), ("ISSUED", "Asha Rao"))
        self.assertIsNotNone(cert.issued_at)
        self.assertRegex(cert.pdf.name, r"^certificates/[0-9a-f]{32}\.pdf$")  # random file name
        data = cert.pdf.open("rb").read()
        self.assertTrue(data.startswith(b"%PDF"))
        self.assertIn(b"Asha Rao", data)
        self.assertIn(cert.code.encode(), data)
        # the QR encodes the public verify URL, and the PDF really contains the drawn modules
        self.assertEqual(qr.call_args.args[0], f"http://localhost:5173/verify/{cert.code}")
        self.assertGreater(len(re.findall(rb"\bre\b", data)), 150)  # one border + the QR modules
        self.assertEqual(r.json()["status"], "ISSUED")

    def test_verify_url_base_comes_from_settings(self):
        with override_settings(CERTIFICATE_VERIFY_BASE_URL="https://jaago.example/"):
            self.assertEqual(cert_pdf.verify_url("ABC"), "https://jaago.example/verify/ABC")

    def test_owner_downloads_the_pdf(self):
        cert = self.issued()
        r = self.member.get(u("download", cert.pk))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Content-Type"], "application/pdf")
        self.assertIn("attachment", r["Content-Disposition"])
        self.assertEqual(r["Cache-Control"], "private, no-store")
        self.assertEqual(b"".join(r.streaming_content), cert.pdf.open("rb").read())

    def test_repeat_request_returns_the_same_certificate(self):
        first = self.request_cert()
        again = self.request_cert()
        self.assertEqual((first.status_code, again.status_code), (202, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual(Certificate.objects.count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="certificate.request").count(), 1)
        self.assertEqual(AuditLog.objects.filter(action="certificate.issue").count(), 1)

    def test_member_without_the_badge_gets_403(self):
        self.reached = 2
        r = self.request_cert(level=3)
        self.assertEqual(r.status_code, 403)
        self.assertIn("error", r.json())
        self.assertEqual(Certificate.objects.count(), 0)
        self.reached = 0
        self.assertEqual(self.request_cert(level=1).status_code, 403)

    def test_a_higher_badge_covers_lower_levels(self):
        self.reached = 4
        self.assertEqual(self.request_cert(level=2).status_code, 202)
        self.assertEqual(self.request_cert(level=4).status_code, 202)
        self.assertEqual(self.request_cert(level=5).status_code, 403)

    def test_missing_dependencies_give_503_and_grant_nothing(self):
        for name in ("badge_for", "get_profile"):
            with mock.patch.object(cert_deps, name, None):
                self.assertEqual(self.request_cert().status_code, 503, name)
        with override_settings(CELERY_TASK_ALWAYS_EAGER=False, CELERY_BROKER_URL=""):
            self.assertEqual(self.request_cert().status_code, 503)
        with mock.patch.object(cert_deps, "get_profile", lambda user: None):
            self.assertEqual(self.request_cert().status_code, 503)
        self.assertEqual(Certificate.objects.count(), 0)

    def test_client_cannot_set_code_status_or_level_and_input_is_validated(self):
        r = self.request_cert(level=3, code="AAAAAAAAAAAAAAAA", status="ISSUED", member=self.users["member2"].pk,
                              badge_level=8, holderName="Fake Name")
        self.assertEqual(r.status_code, 202)
        cert = Certificate.objects.get()
        self.assertNotEqual(cert.code, "AAAAAAAAAAAAAAAA")
        self.assertEqual((cert.badge_level, cert.member, cert.holder_name), (3, self.users[roles.MEMBER], "Asha Rao"))
        for bad in (0, 9, -1, "x", None, 3.5):
            self.assertEqual(self.request_cert(level=bad).status_code, 400, bad)
        self.assertEqual(self.member.post(u("request"), {}, format="json").status_code, 400)

    def test_other_members_certificates_are_invisible(self):
        cert = self.issued()
        self.assertEqual(self.member2.get(u("detail", cert.pk)).status_code, 404)
        self.assertEqual(self.member2.get(u("download", cert.pk)).status_code, 404)
        self.assertEqual(self.member2.get(u("list")).json()["count"], 0)
        self.assertEqual(self.member.get(u("list")).json()["count"], 1)
        self.assertEqual(self.member.get(u("detail", cert.pk)).json()["code"], cert.code)

    def test_anonymous_and_other_roles_are_refused_on_member_endpoints(self):
        cert = self.issued()
        calls = [("post", u("request")), ("get", u("list")), ("get", u("detail", cert.pk)), ("get", u("download", cert.pk))]
        for method, url in calls:
            self.assertEqual(getattr(self.anon, method)(url).status_code, 401, url)
            for role in (roles.MAIN_ADMIN, roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN):
                self.assertEqual(getattr(self.as_user(role), method)(url).status_code, 403, (role, url))

    def test_download_unavailable_until_issued(self):
        cert = Certificate.objects.create(member=self.users[roles.MEMBER], badge_level=1, holder_name="x")
        self.assertEqual(self.member.get(u("download", cert.pk)).status_code, 409)

    def test_name_is_the_real_name_never_the_username(self):
        cert = self.issued()
        self.assertNotIn(SECRET_REG, cert.holder_name)
        self.request_cert(self.member2, level=1)
        other = Certificate.objects.get(member=self.users["member2"]).holder_name
        self.assertEqual(other, "Member")  # the profile's name
        self.assertNotIn("@", cert.holder_name + other)  # never the login e-mail

    def test_notifications_are_sent_when_notify_exists(self):
        self.request_cert()
        messages = [c.args[1] for c in cert_deps.notify.call_args_list]
        self.assertEqual(messages, ["Certificate requested", "Certificate ready"])

    def test_works_without_notify(self):
        with mock.patch.object(cert_deps, "notify", None):
            self.assertEqual(self.request_cert().status_code, 202)

    def test_list_query_count_is_constant(self):
        for level in (1, 2, 3):
            self.request_cert(level=level)
        with self.assertNumQueries(2):  # count, rows (no token lookup: the test signs in with force_authenticate)
            self.assertEqual(self.member.get(u("list")).json()["count"], 3)
        for level in (4, 5):
            self.request_cert(level=level)
        with self.assertNumQueries(2):
            self.member.get(u("list"))

    def test_request_throttle_returns_429(self):
        with mock.patch.object(cert_views.RequestThrottle, "rate", "2/min"):
            codes = [self.request_cert(level=lvl).status_code for lvl in (1, 2, 3)]
        self.assertEqual(codes, [202, 202, 429])


class JobFailureTests(Base):
    def test_failed_pdf_sets_failed_without_crashing_and_retry_works(self):
        with mock.patch("apps.learning.tasks.build_pdf", side_effect=RuntimeError("disk on fire")):
            with self.assertLogs("apps.learning.tasks", level="ERROR") as logs:
                r = self.request_cert()
        self.assertEqual(r.status_code, 202)
        self.assertEqual(r.json()["status"], "FAILED")
        text = "\n".join(logs.output)
        self.assertIn("RuntimeError", text)
        for private in ("Asha", SECRET_REG, SECRET_EMAIL):  # no personal data in the log
            self.assertNotIn(private, text)
        cert = Certificate.objects.get()
        self.assertFalse(cert.pdf)

        retry = self.request_cert()  # safe retry: same row, no duplicate
        self.assertEqual((retry.status_code, retry.json()["status"], retry.json()["id"]),
                         (202, "ISSUED", str(cert.pk)))
        self.assertEqual(Certificate.objects.count(), 1)
        self.assertTrue(AuditLog.objects.filter(action="certificate.retry").exists())

    def test_queue_failure_answers_503_and_allows_retry(self):
        with mock.patch.object(cert_deps, "enqueue", side_effect=ConnectionError("broker down")):
            r = self.request_cert()
        self.assertEqual(r.status_code, 503)
        self.assertEqual(Certificate.objects.get().status, "FAILED")
        self.assertEqual(self.request_cert().status_code, 202)

    def test_the_job_is_safe_to_run_twice(self):
        from apps.learning.tasks import generate_certificate
        cert = self.issued()
        name = cert.pdf.name
        self.assertEqual(generate_certificate(cert.pk), "skipped")
        cert.refresh_from_db()
        self.assertEqual(cert.pdf.name, name)
        self.assertEqual(generate_certificate(99999), "skipped")


class VerifyTests(Base):
    PRIVATE = (SECRET_EMAIL, SECRET_REG, "asha.private", "mobile", "phone", "email", "registration")

    def test_real_code_returns_only_the_allowed_fields(self):
        cert = self.issued()
        r = self.anon.get(verify_url(cert.code))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {"valid": True, "name": "Asha Rao", "badge": "Sapling",
                                    "issuedAt": cert.issued_at.date().isoformat()})
        body = r.content.decode().lower()
        for private in self.PRIVATE:
            self.assertNotIn(private.lower(), body)
        self.assertEqual(r["Cache-Control"], "public, max-age=60")
        self.assertEqual(self.anon.get(verify_url(cert.code.lower())).json()["valid"], True)

    def test_fake_empty_long_and_sql_like_codes_are_invalid_and_never_500(self):
        cert = self.issued()
        fakes = ["A" * 16, make_code(), "", "x" * 5000, "' OR 1=1 --", "%27%20OR%20%271%27=%271", "a'; DROP TABLE x;--",
                 "../../etc/passwd", "ÄÖÜ" * 6, "0" * 16, cert.code[:-1], cert.code + "A", "   ", "%00", "\\x00"]
        answers = set()
        for fake in fakes:
            r = self.anon.get(verify_url(fake))
            self.assertEqual(r.status_code, 404, fake)
            self.assertEqual(r.json(), {"valid": False}, fake)
            answers.add((r.status_code, r.content, r["Content-Type"]))
        self.assertEqual(len(answers), 1)  # identical response for every bad code
        self.assertEqual(self.anon.get("/api/v1/public/certificates/verify/").json(), {"valid": False})
        self.assertEqual(Certificate.objects.count(), 1)

    def test_revoked_and_unfinished_certificates_are_invalid(self):
        cert = self.issued()
        for state in ("REVOKED", "REQUESTED", "FAILED"):
            Certificate.objects.filter(pk=cert.pk).update(status=state)
            r = self.anon.get(verify_url(cert.code))
            self.assertEqual((r.status_code, r.json()), (404, {"valid": False}), state)
        Certificate.objects.filter(pk=cert.pk).update(status="ISSUED")
        self.assertEqual(self.anon.get(verify_url(cert.code)).status_code, 200)

    def test_unknown_codes_are_cached_briefly(self):
        fake = make_code()
        self.anon.get(verify_url(fake))
        with self.assertNumQueries(0):
            self.assertEqual(self.anon.get(verify_url(fake)).status_code, 404)
        with self.assertNumQueries(0):  # malformed codes never touch the database
            self.anon.get(verify_url("nope"))

    def test_verify_is_throttled_per_ip(self):
        with mock.patch.object(cert_views.VerifyThrottle, "rate", "3/min"):
            codes = [self.anon.get(verify_url(make_code())).status_code for _ in range(4)]
        self.assertEqual(codes, [404, 404, 404, 429])
        with mock.patch.object(cert_views.VerifyThrottle, "rate", "1/min"):
            cache.clear()
            self.anon.get(verify_url("x"))
            self.assertIn("error", self.anon.get(verify_url("x")).json())

    def test_no_login_needed_and_a_bad_token_is_ignored(self):
        cert = self.issued()
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer not-a-real-token")
        self.assertEqual(client.get(verify_url(cert.code)).status_code, 200)

    def test_codes_are_random_long_and_unique(self):
        codes = {make_code() for _ in range(2000)}
        self.assertEqual(len(codes), 2000)
        for code in list(codes)[:50]:
            self.assertEqual(len(code), 16)
            self.assertTrue(set(code) <= set(CODE_ALPHABET))
        self.assertNotEqual(sorted(codes), list(codes) and sorted(codes, key=lambda c: c[::-1]))  # not ordered


class AdminTests(Base):
    def test_other_roles_are_refused_on_admin_endpoints(self):
        cert = self.issued()
        calls = [("get", u("admin-list")), ("post", u("admin-revoke", cert.pk)), ("post", u("admin-reissue", cert.pk))]
        for method, url in calls:
            self.assertEqual(getattr(self.anon, method)(url).status_code, 401, url)
            for role in (roles.MEMBER, roles.ATTENDANCE_ADMIN, roles.EVENT_ADMIN):
                self.assertEqual(getattr(self.as_user(role), method)(url).status_code, 403, (role, url))
        cert.refresh_from_db()
        self.assertEqual(cert.status, "ISSUED")
        self.assertFalse(AuditLog.objects.filter(action__in=["certificate.revoke", "certificate.reissue"]).exists())

    def test_list_filter_and_pagination(self):
        self.issued(1)
        self.issued(2)
        Certificate.objects.filter(badge_level=2).update(status="FAILED")
        data = self.admin.get(u("admin-list")).json()
        self.assertEqual(data["count"], 2)
        self.assertEqual(data["results"][0]["memberId"], self.users[roles.MEMBER].pk)
        self.assertEqual(self.admin.get(u("admin-list"), {"status": "failed"}).json()["count"], 1)
        self.assertEqual(self.admin.get(u("admin-list"), {"status": "nope"}).status_code, 400)
        self.assertEqual(self.admin.get(u("admin-list"), {"pageSize": 100000}).status_code, 200)

    def test_revoke_makes_the_code_invalid_and_is_audited(self):
        cert = self.issued()
        self.assertEqual(self.anon.get(verify_url(cert.code)).status_code, 200)
        r = self.admin.post(u("admin-revoke", cert.pk))
        self.assertEqual((r.status_code, r.json()["status"]), (200, "REVOKED"))
        self.assertEqual(self.anon.get(verify_url(cert.code)).json(), {"valid": False})
        row = AuditLog.objects.get(action="certificate.revoke")
        self.assertEqual((row.target, row.actor), (f"certificate:{cert.pk}", self.users[roles.MAIN_ADMIN]))
        self.assertEqual(self.admin.post(u("admin-revoke", cert.pk)).status_code, 409)
        self.assertEqual(self.admin.post(u("admin-revoke", 99999)).status_code, 404)
        self.assertEqual(self.member.post(u("request"), {"badgeLevel": 3}, format="json").json()["status"], "REVOKED")

    def test_reissue_builds_a_new_pdf_for_the_same_code(self):
        cert = self.issued()
        old_file, code = cert.pdf.name, cert.code
        self.admin.post(u("admin-revoke", cert.pk))
        r = self.admin.post(u("admin-reissue", cert.pk))
        self.assertEqual((r.status_code, r.json()["status"], r.json()["code"]), (202, "ISSUED", code))
        cert.refresh_from_db()
        self.assertNotEqual(cert.pdf.name, old_file)
        self.assertFalse(cert.pdf.storage.exists(old_file))
        self.assertEqual(self.anon.get(verify_url(code)).status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action="certificate.reissue").exists())
        self.assertEqual(Certificate.objects.count(), 1)
        Certificate.objects.filter(pk=cert.pk).update(status="REQUESTED")
        self.assertEqual(self.admin.post(u("admin-reissue", cert.pk)).status_code, 409)
