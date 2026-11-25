"""IP resolution and secret scrubbing (pure Python, no Django needed)."""
import unittest

from apps.audit.utils import REDACTED, resolve_client_ip, scrub_extra


class ResolveClientIpTests(unittest.TestCase):
    def test_without_trusted_proxies_the_socket_address_wins_and_forwarded_header_is_ignored(self):
        self.assertEqual(resolve_client_ip("203.0.113.7", "198.51.100.9", 0), "203.0.113.7")
        self.assertEqual(resolve_client_ip("203.0.113.7", "198.51.100.9", None), "203.0.113.7")

    def test_one_trusted_proxy_uses_the_last_forwarded_entry(self):
        # A client can prepend fake entries; only the one our proxy appended (rightmost) counts.
        header = "6.6.6.6, 198.51.100.9"
        self.assertEqual(resolve_client_ip("10.0.0.1", header, 1), "198.51.100.9")

    def test_two_trusted_proxies_use_the_second_from_the_right(self):
        header = "6.6.6.6, 198.51.100.9, 172.16.0.5"
        self.assertEqual(resolve_client_ip("10.0.0.1", header, 2), "198.51.100.9")

    def test_more_proxies_than_entries_uses_the_first_entry(self):
        self.assertEqual(resolve_client_ip("10.0.0.1", "198.51.100.9", 3), "198.51.100.9")

    def test_garbage_forwarded_value_falls_back_to_the_socket_address(self):
        self.assertEqual(resolve_client_ip("203.0.113.7", "not-an-ip", 1), "203.0.113.7")
        self.assertEqual(resolve_client_ip("203.0.113.7", "'; DROP TABLE x;--", 1), "203.0.113.7")

    def test_ipv6_is_supported_and_invalid_remote_gives_none(self):
        self.assertEqual(resolve_client_ip("2001:db8::1", None, 0), "2001:db8::1")
        self.assertIsNone(resolve_client_ip("", None, 0))
        self.assertIsNone(resolve_client_ip(None, None, 1))


class ScrubExtraTests(unittest.TestCase):
    def test_sensitive_keys_are_redacted_at_any_depth(self):
        clean = scrub_extra(
            {
                "password": "hunter2",
                "newPassword": "x",
                "nested": {"refreshToken": "abc", "ok": 1},
                "items": [{"Authorization": "Bearer abc", "name": "keep"}],
                "captcha_token": "t",
                "apiKey": "k",
            }
        )
        self.assertEqual(clean["password"], REDACTED)
        self.assertEqual(clean["newPassword"], REDACTED)
        self.assertEqual(clean["nested"], {"refreshToken": REDACTED, "ok": 1})
        self.assertEqual(clean["items"], [{"Authorization": REDACTED, "name": "keep"}])
        self.assertEqual(clean["captcha_token"], REDACTED)
        self.assertEqual(clean["apiKey"], REDACTED)

    def test_normal_values_are_kept(self):
        data = {"voucherContacted": True, "reason": "spam", "count": 3}
        self.assertEqual(scrub_extra(data), data)
