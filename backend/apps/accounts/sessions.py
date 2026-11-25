"""Tasks 1.4 / 1.5 — issuing, rotating and revoking login sessions (one place for all of it).

Access token  -> JSON response body; the frontend keeps it in memory only (never localStorage).
Refresh token -> HttpOnly cookie only (never in a body). Server-side it is a simplejwt token with
                 rotation + blacklist, so refresh retires the old token and logout kills it.

REALM (token audience). Every token carries a `realm` claim: "member" for member accounts,
"admin" for main/local admins. It is derived from the account's role when the token is issued and
checked again on every request (apps/accounts/authentication.py), so a member token can never act
as an admin token or the other way round, even if a role changes while a token is still alive.
(The claim is called `realm`, not `aud`: PyJWT rejects a token with `aud` when the decoder was not
given an audience, and simplejwt supports only one audience per project.)
Each realm has its own refresh cookie (name + path), so the admin portal never shares a cookie
with the member site.
"""
from django.conf import settings
from django.db import IntegrityError, transaction
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Role, User

REALM_CLAIM = "realm"


class Realm:
    MEMBER = "member"
    ADMIN = "admin"


class SessionInvalid(Exception):
    """The refresh cookie is missing, forged, expired, already used, or for another realm/account."""


def realm_for_user(user) -> str:
    return Realm.MEMBER if user.role == Role.MEMBER else Realm.ADMIN


def issue_tokens(user, realm: str | None = None) -> tuple[str, str]:
    """Return (access_token, refresh_token) as strings for `user`.

    `realm` defaults to the one that matches the account's role; passing a different one is a bug,
    so it is refused here rather than producing a token that authentication would reject later.
    """
    expected = realm_for_user(user)
    if realm is not None and realm != expected:
        raise ValueError("Token realm does not match the account's role.")
    refresh = RefreshToken.for_user(user)
    refresh[REALM_CLAIM] = expected  # the access token copies custom claims from the refresh token
    return str(refresh.access_token), str(refresh)


# --------------------------------------------------------------------------- refresh cookie
def cookie_name(realm: str) -> str:
    return settings.ADMIN_REFRESH_COOKIE_NAME if realm == Realm.ADMIN else settings.REFRESH_COOKIE_NAME


def cookie_path(realm: str) -> str:
    return settings.ADMIN_REFRESH_COOKIE_PATH if realm == Realm.ADMIN else settings.REFRESH_COOKIE_PATH


def set_refresh_cookie(response, refresh_token: str, realm: str = Realm.MEMBER) -> None:
    response.set_cookie(
        cookie_name(realm),
        refresh_token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path=cookie_path(realm),
        domain=settings.REFRESH_COOKIE_DOMAIN,
        secure=settings.REFRESH_COOKIE_SECURE,
        httponly=True,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
    )


def clear_refresh_cookie(response, realm: str = Realm.MEMBER) -> None:
    response.delete_cookie(
        cookie_name(realm),
        path=cookie_path(realm),
        domain=settings.REFRESH_COOKIE_DOMAIN,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
    )


# --------------------------------------------------------------------------- rotate / revoke
def _open_refresh_token(raw: str | None, realm: str) -> RefreshToken:
    """Parse and verify (signature, expiry, blacklist) a refresh token, and check its realm."""
    if not raw:
        raise SessionInvalid()
    try:
        token = RefreshToken(raw)
    except TokenError:
        raise SessionInvalid() from None
    if token.get(REALM_CLAIM) != realm:
        raise SessionInvalid()
    return token


def rotate_refresh_token(raw: str | None, realm: str) -> tuple[User, str, str]:
    """Exchange a valid refresh token for a new (access, refresh) pair; the old one is blacklisted.

    A refresh token works exactly once: a second use (replay, or a race between two tabs) fails.
    The account is re-checked every time, so a disabled or re-roled account stops refreshing.
    """
    old = _open_refresh_token(raw, realm)
    try:
        user = User.objects.filter(pk=old["user_id"]).first()
    except (KeyError, ValueError, TypeError):
        raise SessionInvalid() from None
    if user is None or not user.is_active or realm_for_user(user) != realm:
        raise SessionInvalid()
    try:
        with transaction.atomic():
            _entry, newly_blacklisted = old.blacklist()
            if not newly_blacklisted:  # someone else used this token first
                raise SessionInvalid()
            access, refresh = issue_tokens(user, realm)
    except IntegrityError:  # two simultaneous refreshes: only one wins
        raise SessionInvalid() from None
    return user, access, refresh


def revoke_all_refresh_tokens(user) -> None:
    """Blacklist every live refresh token of `user` (disable, remove, password change, lockout)."""
    live = OutstandingToken.objects.filter(user=user, blacklistedtoken__isnull=True).values_list("id", flat=True)
    BlacklistedToken.objects.bulk_create([BlacklistedToken(token_id=pk) for pk in live], ignore_conflicts=True)


def revoke_refresh_token(raw: str | None, realm: str):
    """Blacklist the refresh token behind `raw`. Never raises; returns its user or None.

    Logging out with a missing, expired or already-revoked cookie is still a successful logout.
    """
    try:
        token = _open_refresh_token(raw, realm)
        user = User.objects.filter(pk=token["user_id"]).first()
        token.blacklist()
    except (SessionInvalid, KeyError, ValueError, TypeError, IntegrityError):
        return None
    return user
