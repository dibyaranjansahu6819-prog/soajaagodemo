"""Task 1.4 — server-side verification of a Google ID token. This is the ONLY place that talks to
google-auth; everything else (and every test) mocks this boundary.

google-auth checks the RS256 signature against Google's published certificates, the audience
(`aud` must be our client ID), the expiry (`exp`, with a small clock-skew allowance) and the issuer.
We then re-check issuer and audience ourselves, require `email_verified is True`, and return ONLY
the three values the rest of the code is allowed to use: sub, email and name.

Nothing here logs the token or the library's error text (it can echo parts of the token).
"""
import hashlib
import logging
from dataclasses import dataclass

from google.auth import exceptions as google_exceptions
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

logger = logging.getLogger(__name__)

ISSUERS = frozenset({"accounts.google.com", "https://accounts.google.com"})
MAX_TOKEN_LENGTH = 4096  # real ID tokens are ~1-2 KB; anything bigger is junk
CLOCK_SKEW_SECONDS = 10
CERTS_CACHE_SECONDS = 3600  # Google rotates signing keys slowly; fetching them per login would not scale


class GoogleTokenInvalid(Exception):
    """Forged, expired, wrong audience/issuer, unverified e-mail, or malformed token."""


class GoogleUnavailable(Exception):
    """Google's certificates could not be fetched (network problem). Not the user's fault."""


class GoogleNotConfigured(Exception):
    """GOOGLE_CLIENT_ID is empty. Without it the audience cannot be checked, so we refuse to run."""


@dataclass(frozen=True)
class GoogleClaims:
    sub: str
    email: str
    name: str


class _CachedResponse:
    """The tiny response shape google-auth reads from a transport: .status, .headers, .data."""

    def __init__(self, status, data, headers=None):
        self.status = status
        self.data = data
        self.headers = headers or {}


class CertsTransport:
    """google-auth transport that caches Google's certificate download (GET only).

    `cache` needs get / set / delete (Django's cache API). Only 200 responses are cached.
    """

    def __init__(self, cache, inner=None, ttl=CERTS_CACHE_SECONDS):
        self._cache = cache
        self._inner = inner
        self._ttl = ttl
        self.served_from_cache = False
        self._keys = set()

    @staticmethod
    def _key(url):
        return "google-certs:" + hashlib.sha256(url.encode()).hexdigest()

    def __call__(self, url, method="GET", body=None, headers=None, timeout=None, **kwargs):
        key = self._key(url)
        self._keys.add(key)
        cached = self._cache.get(key) if self._cache is not None else None
        if cached is not None:
            self.served_from_cache = True
            return _CachedResponse(200, cached.encode("utf-8"))
        self.served_from_cache = False
        if self._inner is None:
            self._inner = google_requests.Request()
        response = self._inner(url, method=method, body=body, headers=headers, timeout=timeout or 10, **kwargs)
        if response.status == 200 and self._cache is not None:
            try:
                self._cache.set(key, response.data.decode("utf-8"), self._ttl)
            except Exception:  # a cache outage must not break login
                logger.warning("Could not cache Google certificates.")
        return response

    def purge(self):
        if self._cache is not None:
            for key in self._keys:
                self._cache.delete(key)


def _default_transport():
    from django.core.cache import cache

    return CertsTransport(cache)


def verify_google_id_token(token, *, client_id=None, transport=None) -> GoogleClaims:
    """Verify `token` and return its sub/email/name, or raise one of the three errors above."""
    if client_id is None:
        from django.conf import settings

        client_id = settings.GOOGLE_CLIENT_ID
    if not client_id:
        raise GoogleNotConfigured()  # never fall through to audience=None (that would skip the check)
    if not isinstance(token, str) or not token.strip() or len(token) > MAX_TOKEN_LENGTH:
        raise GoogleTokenInvalid()
    transport = transport or _default_transport()

    claims = None
    for attempt in (0, 1):
        try:
            claims = google_id_token.verify_oauth2_token(
                token, transport, audience=client_id, clock_skew_in_seconds=CLOCK_SKEW_SECONDS
            )
            break
        except google_exceptions.TransportError:
            raise GoogleUnavailable() from None
        except (ValueError, google_exceptions.GoogleAuthError) as exc:
            # If the signing key was rotated, our cached certificates are stale: refresh once, but
            # only for signature failures (an expired token must not force a download every time).
            if attempt == 0 and getattr(transport, "served_from_cache", False) and "signature" in str(exc).lower():
                transport.purge()
                continue
            raise GoogleTokenInvalid() from None
    if not isinstance(claims, dict):
        raise GoogleTokenInvalid()

    # Defence in depth: do not rely on the library alone for the security-critical checks.
    if claims.get("iss") not in ISSUERS:
        raise GoogleTokenInvalid()
    if claims.get("aud") != client_id:
        raise GoogleTokenInvalid()
    if claims.get("email_verified") is not True:  # a string like "true" is not accepted
        raise GoogleTokenInvalid()
    sub, email, name = claims.get("sub"), claims.get("email"), claims.get("name")
    if not isinstance(sub, str) or not sub or len(sub) > 255:
        raise GoogleTokenInvalid()
    if not isinstance(email, str) or "@" not in email or len(email) > 254:
        raise GoogleTokenInvalid()
    name = name.strip()[:120] if isinstance(name, str) else ""
    return GoogleClaims(sub=sub, email=email.strip().lower(), name=name)
