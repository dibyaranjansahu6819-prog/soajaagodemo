"""Task 1.4 — the Google token verification boundary (apps/accounts/google.py).

Two layers:
  * GoogleClaimChecksTests mocks google-auth's verify_oauth2_token (so no network, no crypto) and
    proves OUR checks: issuer, audience, email_verified, sub/e-mail shape, error mapping.
  * GoogleRealSignatureTests builds a throw-away RSA key and certificate, signs real RS256 ID
    tokens and lets the REAL google-auth library verify them. This is what proves that forged,
    expired and wrong-audience tokens are rejected for the right reasons.
No live Google credentials or network access are used anywhere.

    python manage.py test apps.accounts.tests.test_google_verification
"""
import json
import time
import unittest
from unittest import mock

from apps.accounts import google
from apps.accounts.google import (
    CertsTransport,
    GoogleClaims,
    GoogleNotConfigured,
    GoogleTokenInvalid,
    GoogleUnavailable,
    verify_google_id_token,
)

CLIENT_ID = "test-client-id.apps.googleusercontent.com"


def good_claims(**overrides):
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "110169484474386276334",
        "email": "Asha.Rao@Example.com",
        "email_verified": True,
        "name": "  Asha Rao  ",
        "exp": int(time.time()) + 3600,
        "iat": int(time.time()),
    }
    claims.update(overrides)
    return claims


class GoogleClaimChecksTests(unittest.TestCase):
    def verify(self, claims=None, side_effect=None, **kwargs):
        with mock.patch.object(google.google_id_token, "verify_oauth2_token", return_value=claims, side_effect=side_effect) as m:
            result = verify_google_id_token("a.b.c", client_id=CLIENT_ID, transport=mock.Mock(served_from_cache=False), **kwargs)
        self.m = m
        return result

    def test_valid_claims_return_only_sub_email_and_name(self):
        result = self.verify(good_claims())
        self.assertEqual(result, GoogleClaims(sub="110169484474386276334", email="asha.rao@example.com", name="Asha Rao"))

    def test_audience_and_clock_skew_are_passed_to_google_auth(self):
        self.verify(good_claims())
        _args, kwargs = self.m.call_args
        self.assertEqual(kwargs["audience"], CLIENT_ID)
        self.assertEqual(kwargs["clock_skew_in_seconds"], google.CLOCK_SKEW_SECONDS)

    def test_library_rejections_become_token_invalid(self):
        for message in ("Token expired", "Wrong recipient, payload audience != required audience",
                        "Could not verify token signature.", "Wrong number of segments in token: b'abc'"):
            with self.subTest(message=message), self.assertRaises(GoogleTokenInvalid):
                self.verify(side_effect=ValueError(message))

    def test_error_text_from_the_library_never_leaks_into_our_exception(self):
        with self.assertRaises(GoogleTokenInvalid) as ctx:
            self.verify(side_effect=ValueError("secret-token-fragment"))
        self.assertNotIn("secret-token-fragment", repr(ctx.exception))

    def test_certificate_download_failure_is_unavailable_not_invalid(self):
        from google.auth import exceptions

        with self.assertRaises(GoogleUnavailable):
            self.verify(side_effect=exceptions.TransportError("network down"))

    def test_wrong_issuer_is_rejected_even_if_the_library_let_it_through(self):
        for iss in ("https://evil.example.com", "accounts.google.com.evil.com", None, ""):
            with self.subTest(iss=iss), self.assertRaises(GoogleTokenInvalid):
                self.verify(good_claims(iss=iss))

    def test_both_official_issuer_spellings_are_accepted(self):
        for iss in ("accounts.google.com", "https://accounts.google.com"):
            self.assertEqual(self.verify(good_claims(iss=iss)).sub, "110169484474386276334")

    def test_wrong_or_missing_audience_is_rejected_even_if_the_library_let_it_through(self):
        for aud in ("another-app.apps.googleusercontent.com", None, "", [CLIENT_ID]):
            with self.subTest(aud=aud), self.assertRaises(GoogleTokenInvalid):
                self.verify(good_claims(aud=aud))

    def test_unverified_email_is_rejected(self):
        for value in (False, None, "true", "True", 1, "false"):
            with self.subTest(email_verified=value), self.assertRaises(GoogleTokenInvalid):
                self.verify(good_claims(email_verified=value))
        claims = good_claims()
        del claims["email_verified"]
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(claims)

    def test_missing_or_malformed_sub_or_email_is_rejected(self):
        for overrides in ({"sub": ""}, {"sub": None}, {"sub": 12345}, {"sub": "x" * 256},
                          {"email": ""}, {"email": None}, {"email": "no-at-sign"}):
            with self.subTest(overrides=overrides), self.assertRaises(GoogleTokenInvalid):
                self.verify(good_claims(**overrides))

    def test_missing_name_is_allowed_and_becomes_empty(self):
        claims = good_claims()
        del claims["name"]
        self.assertEqual(self.verify(claims).name, "")

    def test_non_dict_result_is_rejected(self):
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(["not", "a", "dict"])

    def test_empty_or_oversized_or_non_string_tokens_never_reach_google_auth(self):
        for token in ("", "   ", None, 123, "x" * (google.MAX_TOKEN_LENGTH + 1)):
            with self.subTest(token=str(token)[:10]), mock.patch.object(google.google_id_token, "verify_oauth2_token") as m:
                with self.assertRaises(GoogleTokenInvalid):
                    verify_google_id_token(token, client_id=CLIENT_ID, transport=mock.Mock())
                m.assert_not_called()

    def test_missing_client_id_refuses_instead_of_skipping_the_audience_check(self):
        for empty in ("", None):
            with self.subTest(client_id=empty), mock.patch.object(google.google_id_token, "verify_oauth2_token") as m:
                with self.assertRaises(GoogleNotConfigured):
                    verify_google_id_token("a.b.c", client_id=empty or "", transport=mock.Mock())
                m.assert_not_called()

    def test_stale_cached_certificates_are_refreshed_once_after_a_signature_failure(self):
        transport = mock.Mock(served_from_cache=True)
        side_effects = [ValueError("Could not verify token signature."), good_claims()]
        with mock.patch.object(google.google_id_token, "verify_oauth2_token", side_effect=side_effects) as m:
            result = verify_google_id_token("a.b.c", client_id=CLIENT_ID, transport=transport)
        self.assertEqual(m.call_count, 2)
        transport.purge.assert_called_once()
        self.assertEqual(result.email, "asha.rao@example.com")

    def test_an_expired_token_does_not_trigger_a_certificate_refresh(self):
        transport = mock.Mock(served_from_cache=True)
        with mock.patch.object(google.google_id_token, "verify_oauth2_token", side_effect=ValueError("Token expired")) as m:
            with self.assertRaises(GoogleTokenInvalid):
                verify_google_id_token("a.b.c", client_id=CLIENT_ID, transport=transport)
        self.assertEqual(m.call_count, 1)
        transport.purge.assert_not_called()


class CertsTransportTests(unittest.TestCase):
    class FakeCache(dict):
        def set(self, key, value, ttl=None):
            self[key] = value

        def delete(self, key):
            self.pop(key, None)

    def test_certificates_are_downloaded_once_then_served_from_cache(self):
        inner = mock.Mock(return_value=mock.Mock(status=200, data=b'{"kid": "pem"}'))
        transport = CertsTransport(self.FakeCache(), inner=inner)
        first = transport("https://example.test/certs")
        second = transport("https://example.test/certs")
        self.assertEqual(first.status, 200)
        self.assertEqual(second.data, b'{"kid": "pem"}')
        self.assertEqual(inner.call_count, 1)
        self.assertTrue(transport.served_from_cache)

    def test_failed_downloads_are_not_cached(self):
        inner = mock.Mock(return_value=mock.Mock(status=500, data=b"oops"))
        transport = CertsTransport(self.FakeCache(), inner=inner)
        transport("https://example.test/certs")
        transport("https://example.test/certs")
        self.assertEqual(inner.call_count, 2)

    def test_purge_forces_a_fresh_download(self):
        inner = mock.Mock(return_value=mock.Mock(status=200, data=b"{}"))
        transport = CertsTransport(self.FakeCache(), inner=inner)
        transport("https://example.test/certs")
        transport.purge()
        transport("https://example.test/certs")
        self.assertEqual(inner.call_count, 2)


# --------------------------------------------------------------------------- real signatures
try:  # needs google-auth plus the `cryptography` package (requirements-dev.txt)
    import datetime

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    from google.auth import crypt as google_crypt
    from google.auth import jwt as google_jwt

    HAVE_CRYPTO = True
except ImportError:  # pragma: no cover
    HAVE_CRYPTO = False


def _make_key_and_cert(common_name="test-google"):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, common_name)])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=30)).sign(key, hashes.SHA256())
    )
    private_pem = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    return private_pem, cert.public_bytes(serialization.Encoding.PEM).decode()


@unittest.skipUnless(HAVE_CRYPTO, "install requirements-dev.txt (google-auth + cryptography) to run the real-signature tests")
class GoogleRealSignatureTests(unittest.TestCase):
    """The REAL google-auth verifies tokens signed by a fake 'Google'. Nothing is mocked except the
    download of the certificate list."""

    KID = "test-key-1"

    @classmethod
    def setUpClass(cls):
        cls.private_pem, cls.cert_pem = _make_key_and_cert()
        cls.other_private_pem, _ = _make_key_and_cert("attacker")  # a different key, same kid claimed

    def transport(self):
        body = json.dumps({self.KID: self.cert_pem}).encode()
        return mock.Mock(return_value=mock.Mock(status=200, data=body, headers={}), served_from_cache=False)

    def sign(self, claims, pem=None, kid=None):
        signer = google_crypt.RSASigner.from_string(pem or self.private_pem, kid or self.KID)
        token = google_jwt.encode(signer, claims)
        return token.decode() if isinstance(token, bytes) else token

    def verify(self, token, client_id=CLIENT_ID):
        return verify_google_id_token(token, client_id=client_id, transport=self.transport())

    def test_a_genuinely_signed_token_is_accepted(self):
        result = self.verify(self.sign(good_claims()))
        self.assertEqual(result.email, "asha.rao@example.com")
        self.assertEqual(result.sub, "110169484474386276334")

    def test_forged_signature_is_rejected(self):
        forged = self.sign(good_claims(), pem=self.other_private_pem)  # signed by someone else
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(forged)

    def test_tampered_payload_is_rejected(self):
        import base64

        header, payload, signature = self.sign(good_claims(email="victim@example.com")).split(".")
        evil = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        evil["email"] = "admin@example.com"
        payload2 = base64.urlsafe_b64encode(json.dumps(evil).encode()).rstrip(b"=").decode()
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(".".join([header, payload2, signature]))

    def test_expired_token_is_rejected(self):
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(self.sign(good_claims(exp=int(time.time()) - 3600, iat=int(time.time()) - 7200)))

    def test_token_for_another_app_is_rejected(self):
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(self.sign(good_claims(aud="someone-elses-app.apps.googleusercontent.com")))

    def test_wrong_issuer_is_rejected(self):
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(self.sign(good_claims(iss="https://evil.example.com")))

    def test_unverified_email_is_rejected(self):
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(self.sign(good_claims(email_verified=False)))

    def test_unsigned_alg_none_token_is_rejected(self):
        import base64

        def b64(obj):
            return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()

        token = b64({"alg": "none", "typ": "JWT"}) + "." + b64(good_claims()) + "."
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(token)

    def test_garbage_is_rejected(self):
        for junk in ("not-a-token", "a.b.c", "....", "eyJhbGciOiJSUzI1NiJ9.e30."):
            with self.subTest(junk=junk), self.assertRaises(GoogleTokenInvalid):
                self.verify(junk)

    def test_unknown_key_id_is_rejected(self):
        with self.assertRaises(GoogleTokenInvalid):
            self.verify(self.sign(good_claims(), kid="some-other-kid"))

    def test_client_id_must_be_configured(self):
        with self.assertRaises(GoogleNotConfigured):
            self.verify(self.sign(good_claims()), client_id="")
