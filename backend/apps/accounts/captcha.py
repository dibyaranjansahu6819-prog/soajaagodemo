"""Task 1.6 — server-side captcha verification (Cloudflare Turnstile by default, reCAPTCHA optional).

CONTRACT (unchanged since Task 1.4; other apps — onboarding, pledge, public forms — call it too):
  * called as  captcha.verify_captcha(token, request)  BEFORE any credential is looked at
  * returns None when the captcha passed
  * raises CaptchaFailed       -> the API answers 400 (missing, wrong, expired or already-used captcha)
  * raises CaptchaUnavailable  -> the API answers 503 (provider unreachable / slow / erroring, or our
                                  secret key is missing or rejected)

HOW IT WORKS
  The browser widget produces a one-time token. We POST it, with our SECRET key (settings, from the
  environment) and the client IP, to the provider's `siteverify` URL and trust only a JSON answer with
  `success: true`. Both providers use the same request/response shape; CAPTCHA_PROVIDER picks which.

FAILS CLOSED. Every path that does not end in a confirmed `success: true` raises. There is no retry
and no "allow on error". The single exception is local development: CAPTCHA_DEV_BYPASS=true AND
DEBUG=true. With DEBUG off the bypass is ignored even if set, and production refuses to start with
it on (config/settings_prod.py).

Nothing here logs the token, the secret, or the provider's response body.
"""
import logging

import requests
from django.conf import settings

from apps.audit.services import client_ip

logger = logging.getLogger(__name__)

# provider -> (siteverify URL, name of the settings value holding our secret key)
PROVIDERS = {
    "turnstile": ("https://challenges.cloudflare.com/turnstile/v0/siteverify", "TURNSTILE_SECRET"),
    "recaptcha": ("https://www.google.com/recaptcha/api/siteverify", "RECAPTCHA_SECRET"),
}
MAX_TOKEN_LENGTH = 4096  # Turnstile tokens are up to 2048 characters; Google reCAPTCHA tokens can be longer. The forms allow 4096.
DEFAULT_TIMEOUT_SECONDS = 5

# Provider error codes that mean OUR side is wrong or the provider is broken (503), not that the
# visitor's token is bad (400). Any other failure is treated as a bad token.
_SERVICE_ERROR_CODES = frozenset({"missing-input-secret", "invalid-input-secret", "internal-error"})


class CaptchaFailed(Exception):
    """The captcha token is missing, wrong, expired or already used."""


class CaptchaUnavailable(Exception):
    """The captcha could not be verified (provider down or slow, or not configured correctly)."""


def _provider_config():
    """Return (url, secret) for the configured provider, or raise CaptchaUnavailable."""
    provider = str(getattr(settings, "CAPTCHA_PROVIDER", "") or "").strip().lower()
    if provider not in PROVIDERS:
        logger.error("CAPTCHA_PROVIDER is not one of %s; captcha checks are refused.", sorted(PROVIDERS))
        raise CaptchaUnavailable("Captcha provider is not configured.")
    url, secret_setting = PROVIDERS[provider]
    secret = str(getattr(settings, secret_setting, "") or "").strip()
    if not secret:
        logger.error("%s is not set; captcha checks are refused.", secret_setting)
        raise CaptchaUnavailable("Captcha secret key is not configured.")
    return url, secret


def verify_captcha(token, request=None) -> None:
    if getattr(settings, "CAPTCHA_DEV_BYPASS", False) and settings.DEBUG:
        logger.warning("CAPTCHA IS NOT BEING VERIFIED (CAPTCHA_DEV_BYPASS, development only).")
        return

    # A missing / junk token can never be valid: refuse without spending a provider call.
    if not isinstance(token, str) or not token.strip() or len(token) > MAX_TOKEN_LENGTH:
        logger.info("Captcha rejected: token missing or malformed (length %s).", len(token) if isinstance(token, str) else "n/a")
        raise CaptchaFailed("Captcha token is missing or malformed.")

    url, secret = _provider_config()

    payload = {"secret": secret, "response": token.strip()}
    remote_ip = client_ip(request)  # honours NUM_PROXIES, same rule as throttling and the audit log
    if remote_ip:
        payload["remoteip"] = remote_ip

    timeout = getattr(settings, "CAPTCHA_VERIFY_TIMEOUT_SECONDS", DEFAULT_TIMEOUT_SECONDS)
    try:
        response = requests.post(url, data=payload, timeout=timeout)
    except requests.Timeout:
        logger.warning("Captcha provider timed out.")
        raise CaptchaUnavailable("Captcha provider timed out.") from None
    except requests.RequestException as exc:
        logger.warning("Captcha provider could not be reached (%s).", type(exc).__name__)  # class only, no text
        raise CaptchaUnavailable("Captcha provider is unreachable.") from None

    if response.status_code != 200:
        logger.warning("Captcha provider answered HTTP %s.", response.status_code)
        raise CaptchaUnavailable("Captcha provider returned an error.")
    try:
        result = response.json()
    except ValueError:
        logger.warning("Captcha provider returned a non-JSON answer.")
        raise CaptchaUnavailable("Captcha provider returned an invalid answer.") from None
    if not isinstance(result, dict) or not isinstance(result.get("success"), bool):
        logger.warning("Captcha provider returned an unexpected answer shape.")
        raise CaptchaUnavailable("Captcha provider returned an invalid answer.")

    if result["success"] is True:
        return

    raw_codes = result.get("error-codes")
    codes = [c for c in raw_codes if isinstance(c, str)] if isinstance(raw_codes, list) else []
    if _SERVICE_ERROR_CODES.intersection(codes):
        logger.error("Captcha provider rejected our configuration or failed: %s", ", ".join(sorted(codes)[:5]))
        raise CaptchaUnavailable("Captcha provider rejected the request.")
    # e.g. missing-input-response, invalid-input-response, timeout-or-duplicate (expired / already used)
    logger.info("Captcha rejected: %s", ", ".join(sorted(codes)[:5]) or "no error code")
    raise CaptchaFailed("Captcha verification failed.")
