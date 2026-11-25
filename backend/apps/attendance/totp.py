"""Rotating attendance code (an authenticator-style TOTP).

Why: a static QR can be screenshotted and sent to a friend, who gets the member marked present while
absent. The member's card now shows a code that changes every 15 seconds. The phone computes it by
itself (no network needed at the venue); the server recomputes it from the same secret.

THE ALGORITHM (the frontend must match this exactly)
    secret   = bytes from GET member/qr/ (base64)
    counter  = floor(unix_seconds / 15)                     -> 8 bytes, big-endian
    mac      = HMAC-SHA256(secret, counter_bytes)           -> 32 bytes
    offset   = mac[31] & 0x0f
    number   = ((mac[offset] & 0x7f) << 24) | (mac[offset+1] << 16) | (mac[offset+2] << 8) | mac[offset+3]
    code     = (number mod 1_000_000), left-padded with zeros to 6 digits

The server accepts the code of the current 15-second step and the previous one, so a code lives
15 to 30 seconds. Test vectors (also checked in the tests):
    secret = bytes 0..19 (base64 "AAECAwQFBgcICQoLDA0ODxAREhM=")
    unix_seconds 1700000000 -> counter 113333333 -> code "598209"
    unix_seconds 1700000014 -> counter 113333334 -> code "754764"
    unix_seconds 1700000029 -> counter 113333335 -> code "595627"
"""
import base64
import hashlib
import hmac
import struct
import time

from django.conf import settings

STEP_SECONDS = 15
DIGITS = 6
BACK_STEPS = 1     # also accept the previous step: scanning and clock drift take a few seconds
FORWARD_STEPS = 0  # never accept a future step
SECRET_BYTES = 20


def _now() -> float:
    return time.time()  # one place to freeze time in tests


def secret_for(member) -> bytes:
    """The member's secret, derived from the server key, so nothing extra is stored.
    Bumping `member.qr_epoch` gives a new secret and kills the old one."""
    msg = f"jaago-qr:{member.pk}:{member.qr_epoch}".encode()
    return hmac.new(settings.QR_SECRET_KEY.encode(), msg, hashlib.sha256).digest()[:SECRET_BYTES]


def secret_b64(member) -> str:
    return base64.b64encode(secret_for(member)).decode()


def code_for(secret: bytes, counter: int) -> str:
    mac = hmac.new(secret, struct.pack(">Q", counter), hashlib.sha256).digest()
    offset = mac[-1] & 0x0F
    number = struct.unpack(">I", mac[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(number % 10 ** DIGITS).zfill(DIGITS)


def counter_at(unix_seconds: float) -> int:
    return int(unix_seconds // STEP_SECONDS)


def current_code(member, now=None) -> str:
    return code_for(secret_for(member), counter_at(_now() if now is None else now))


def verify_code(member, code: str, now=None) -> bool:
    """True when `code` is the member's code for the current step or the allowed earlier one."""
    # plain ASCII digits only: str.isdigit() also accepts other scripts' digits, which compare_digest cannot handle
    if not isinstance(code, str) or len(code) != DIGITS or not (code.isascii() and code.isdigit()):
        return False
    secret = secret_for(member)
    c = counter_at(_now() if now is None else now)
    ok = False
    for counter in range(c - BACK_STEPS, c + FORWARD_STEPS + 1):
        ok |= hmac.compare_digest(code_for(secret, counter), code)  # no early exit: constant time
    return ok
