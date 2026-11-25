"""Task 1.5 — access-token authentication that also checks the token's realm (member / admin).

AccessTokenAuthentication (the project default) accepts an access token whose realm matches the
account's current role. MemberAccessTokenAuthentication / AdminAccessTokenAuthentication pin a view
to one realm; admin endpoints (Task 1.7) use the admin one.
Refresh tokens are never accepted here (simplejwt only accepts AccessToken).
"""
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken

from .sessions import REALM_CLAIM, Realm, realm_for_user


class AccessTokenAuthentication(JWTAuthentication):
    realm: str | None = None  # None = any realm, as long as it matches the account

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        claim = token.get(REALM_CLAIM)
        if claim != realm_for_user(user) or (self.realm is not None and claim != self.realm):
            raise InvalidToken("This token cannot be used here.")
        return user, token


class MemberAccessTokenAuthentication(AccessTokenAuthentication):
    realm = Realm.MEMBER


class AdminAccessTokenAuthentication(AccessTokenAuthentication):
    realm = Realm.ADMIN
