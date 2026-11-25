"""Task 1.6 — server-side captcha verification. The provider's HTTP call (requests.post) is mocked
everywhere: these tests never touch the network.

    python manage.py test apps.accounts.tests.test_captcha
"""
from unittest import mock

import requests
from django.test import RequestFactory, SimpleTestCase, override_settings

from apps.accounts import captcha

POST = "apps.accounts.captcha.requests.post"
SECRET = "TEST-SECRET-VALUE"
TOKEN = "visitor-token-123"


def provider_answer(body, status=200):
    response = mock.Mock(status_code=status)
    if isinstance(body, Exception):
        response.json.side_effect = body
    else:
        response.json.return_value = body
    return response


@override_settings(CAPTCHA_PROVIDER="turnstile", TURNSTILE_SECRET=SECRET, RECAPTCHA_SECRET="R-SECRET",
                   CAPTCHA_DEV_BYPASS=False, DEBUG=False, CAPTCHA_VERIFY_TIMEOUT_SECONDS=5)
class VerifyCaptchaTests(SimpleTestCase):
    def verify(self, answer, token=TOKEN, request=None):
        kwargs = {"side_effect": answer} if isinstance(answer, Exception) else {"return_value": answer}
        with mock.patch(POST, **kwargs) as post:
            self.post = post
            return captcha.verify_captcha(token, request)

    # ------------------------------------------------------------------ valid
    def test_valid_token_passes_and_returns_none(self):
        self.assertIsNone(self.verify(provider_answer({"success": True})))

    def test_turnstile_request_carries_secret_token_ip_and_a_timeout(self):
        request = RequestFactory().post("/x/", REMOTE_ADDR="203.0.113.7")
        self.verify(provider_answer({"success": True}), request=request)
        self.post.assert_called_once()
        args, kwargs = self.post.call_args
        self.assertEqual(args[0], "https://challenges.cloudflare.com/turnstile/v0/siteverify")
        self.assertEqual(kwargs["data"], {"secret": SECRET, "response": TOKEN, "remoteip": "203.0.113.7"})
        self.assertEqual(kwargs["timeout"], 5)

    def test_no_request_means_no_remote_ip_is_sent(self):
        self.verify(provider_answer({"success": True}))
        self.assertNotIn("remoteip", self.post.call_args.kwargs["data"])

    @override_settings(CAPTCHA_PROVIDER="recaptcha")
    def test_recaptcha_uses_its_own_url_and_secret(self):
        self.verify(provider_answer({"success": True}))
        args, kwargs = self.post.call_args
        self.assertEqual(args[0], "https://www.google.com/recaptcha/api/siteverify")
        self.assertEqual(kwargs["data"]["secret"], "R-SECRET")

    @override_settings(CAPTCHA_PROVIDER=" Turnstile ")
    def test_provider_name_is_case_and_space_insensitive(self):
        self.assertIsNone(self.verify(provider_answer({"success": True})))

    # ------------------------------------------------------------------ missing / malformed token
    def test_missing_or_junk_tokens_fail_without_calling_the_provider(self):
        for token in (None, "", "   ", 123, ["x"], {"a": 1}, "x" * 4097):
            with self.subTest(token=repr(token)[:30]):
                with mock.patch(POST) as post, self.assertRaises(captcha.CaptchaFailed):
                    captcha.verify_captcha(token)
                post.assert_not_called()

    # ------------------------------------------------------------------ invalid / expired / reused
    def test_rejected_tokens_raise_captcha_failed(self):
        for codes in (["invalid-input-response"], ["missing-input-response"], ["timeout-or-duplicate"],
                      ["bad-request"], [], ["something-new"]):
            with self.subTest(codes=codes):
                with self.assertRaises(captcha.CaptchaFailed):
                    self.verify(provider_answer({"success": False, "error-codes": codes}))

    def test_expired_or_already_used_token_is_a_captcha_failure(self):
        with self.assertRaises(captcha.CaptchaFailed):
            self.verify(provider_answer({"success": False, "error-codes": ["timeout-or-duplicate"]}))

    def test_only_a_literal_true_counts_as_success(self):
        for success in ("true", 1, "yes"):
            with self.subTest(success=success), self.assertRaises(captcha.CaptchaUnavailable):
                self.verify(provider_answer({"success": success}))

    # ------------------------------------------------------------------ timeout / provider errors
    def test_timeout_is_unavailable(self):
        with self.assertRaises(captcha.CaptchaUnavailable):
            self.verify(requests.Timeout("slow"))

    def test_network_errors_are_unavailable(self):
        for exc in (requests.ConnectionError("down"), requests.exceptions.SSLError("tls"), requests.RequestException("x")):
            with self.subTest(exc=type(exc).__name__), self.assertRaises(captcha.CaptchaUnavailable):
                self.verify(exc)

    def test_provider_http_errors_are_unavailable(self):
        for status in (400, 403, 429, 500, 502, 503):
            with self.subTest(status=status), self.assertRaises(captcha.CaptchaUnavailable):
                self.verify(provider_answer({"success": True}, status=status))  # even a "success" body on an error status

    def test_garbage_answers_are_unavailable(self):
        for body in (ValueError("not json"), ["list"], "text", None, {}, {"success": None}, {"error-codes": []}):
            with self.subTest(body=repr(body)[:30]), self.assertRaises(captcha.CaptchaUnavailable):
                self.verify(provider_answer(body))

    def test_our_own_misconfiguration_reported_by_the_provider_is_unavailable_not_the_visitors_fault(self):
        for code in ("invalid-input-secret", "missing-input-secret", "internal-error"):
            with self.subTest(code=code), self.assertRaises(captcha.CaptchaUnavailable):
                self.verify(provider_answer({"success": False, "error-codes": [code, "invalid-input-response"]}))

    def test_malformed_error_codes_do_not_crash(self):
        with self.assertRaises(captcha.CaptchaFailed):
            self.verify(provider_answer({"success": False, "error-codes": "oops"}))
        with self.assertRaises(captcha.CaptchaFailed):
            self.verify(provider_answer({"success": False, "error-codes": [1, None, {"a": 1}]}))

    # ------------------------------------------------------------------ configuration fails closed
    @override_settings(TURNSTILE_SECRET="")
    def test_missing_secret_is_unavailable_and_nothing_is_sent(self):
        with mock.patch(POST) as post, self.assertRaises(captcha.CaptchaUnavailable):
            captcha.verify_captcha(TOKEN)
        post.assert_not_called()

    @override_settings(TURNSTILE_SECRET="   ")
    def test_blank_secret_is_unavailable(self):
        with self.assertRaises(captcha.CaptchaUnavailable):
            self.verify(provider_answer({"success": True}))

    @override_settings(CAPTCHA_PROVIDER="hcaptcha")
    def test_unknown_provider_is_unavailable(self):
        with mock.patch(POST) as post, self.assertRaises(captcha.CaptchaUnavailable):
            captcha.verify_captcha(TOKEN)
        post.assert_not_called()

    @override_settings(CAPTCHA_PROVIDER="")
    def test_empty_provider_is_unavailable(self):
        with self.assertRaises(captcha.CaptchaUnavailable):
            self.verify(provider_answer({"success": True}))

    # ------------------------------------------------------------------ development bypass
    @override_settings(CAPTCHA_DEV_BYPASS=True, DEBUG=False)
    def test_bypass_is_ignored_when_debug_is_off(self):
        with self.assertRaises(captcha.CaptchaFailed):
            self.verify(provider_answer({"success": False, "error-codes": ["invalid-input-response"]}))
        self.post.assert_called_once()  # the real check ran

    @override_settings(CAPTCHA_DEV_BYPASS=True, DEBUG=False, TURNSTILE_SECRET="")
    def test_bypass_with_debug_off_does_not_rescue_a_missing_secret(self):
        with self.assertRaises(captcha.CaptchaUnavailable):
            captcha.verify_captcha(TOKEN)

    @override_settings(CAPTCHA_DEV_BYPASS=True, DEBUG=True)
    def test_bypass_works_only_in_development_and_is_loud(self):
        with mock.patch(POST) as post, self.assertLogs("apps.accounts.captcha", level="WARNING") as logs:
            self.assertIsNone(captcha.verify_captcha(""))
        post.assert_not_called()
        self.assertIn("NOT BEING VERIFIED", logs.output[0])

    @override_settings(CAPTCHA_DEV_BYPASS=False, DEBUG=True)
    def test_debug_alone_does_not_skip_the_check(self):
        with self.assertRaises(captcha.CaptchaFailed):
            self.verify(provider_answer({"success": False, "error-codes": ["invalid-input-response"]}))

    # ------------------------------------------------------------------ secrets stay out of logs and errors
    def test_neither_token_nor_secret_is_logged_or_put_in_exceptions(self):
        cases = [
            provider_answer({"success": False, "error-codes": ["invalid-input-response"]}),
            provider_answer({"success": False, "error-codes": ["invalid-input-secret"]}),
            provider_answer({}, status=500),
            requests.Timeout(f"{SECRET} {TOKEN}"),
            requests.ConnectionError(f"{SECRET} {TOKEN}"),
        ]
        with self.assertLogs("apps.accounts.captcha", level="DEBUG") as logs:
            for answer in cases:
                try:
                    self.verify(answer)
                except (captcha.CaptchaFailed, captcha.CaptchaUnavailable) as exc:
                    self.assertNotIn(SECRET, str(exc))
                    self.assertNotIn(TOKEN, str(exc))
            with self.assertRaises(captcha.CaptchaUnavailable), override_settings(TURNSTILE_SECRET=""):
                captcha.verify_captcha(TOKEN)
        joined = "\n".join(logs.output)
        self.assertNotIn(SECRET, joined)
        self.assertNotIn(TOKEN, joined)

    def test_the_timeout_comes_from_settings(self):
        with override_settings(CAPTCHA_VERIFY_TIMEOUT_SECONDS=2):
            self.verify(provider_answer({"success": True}))
        self.assertEqual(self.post.call_args.kwargs["timeout"], 2)
