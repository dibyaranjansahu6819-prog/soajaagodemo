"""Pure helpers for the audit log (no Django imports, so they are easy to test).

* resolve_client_ip — find the client's IP without trusting spoofable headers.
* scrub_extra — make sure secrets can never be written into the audit log.
"""
import ipaddress
import re
from typing import Any

# Keys whose values must never reach the log (work plan v3 §5: no tokens or passwords in logs).
_SENSITIVE_KEY = re.compile(r"pass(word|wd)?|token|secret|authorization|cookie|otp|captcha|api[_-]?key", re.IGNORECASE)
REDACTED = "[redacted]"


def _valid_ip(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return str(ipaddress.ip_address(value.strip()))
    except ValueError:
        return None


def resolve_client_ip(remote_addr: str | None, forwarded_for: str | None, num_proxies: int | None) -> str | None:
    """Return the client IP.

    `num_proxies` is how many TRUSTED proxies sit in front of the app (the same NUM_PROXIES value
    DRF's throttles use). With 0 the socket address is used and X-Forwarded-For is ignored, so a
    client cannot forge its address. With N proxies the Nth entry from the RIGHT of
    X-Forwarded-For is used: that is the address our outermost trusted proxy saw. Anything that is
    not a valid IP falls back to the socket address.
    """
    remote = _valid_ip(remote_addr)
    if not num_proxies or num_proxies < 1 or not forwarded_for:
        return remote
    hosts = [h.strip() for h in forwarded_for.split(",") if h.strip()]
    if not hosts:
        return remote
    candidate = _valid_ip(hosts[-min(num_proxies, len(hosts))])
    return candidate or remote


def scrub_extra(value: Any) -> Any:
    """Recursively replace values stored under sensitive-looking keys with a placeholder."""
    if isinstance(value, dict):
        return {
            key: (REDACTED if isinstance(key, str) and _SENSITIVE_KEY.search(key) else scrub_extra(item))
            for key, item in value.items()
        }
    if isinstance(value, (list, tuple)):
        return [scrub_extra(item) for item in value]
    return value
