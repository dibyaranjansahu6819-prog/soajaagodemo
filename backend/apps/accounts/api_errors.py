"""API errors for the account endpoints. config.api.exceptions renders them as {"error": "..."}."""
from rest_framework import status
from rest_framework.exceptions import APIException


class InvalidGoogleToken(APIException):
    # Deliberately NOT AuthenticationFailed: DRF turns that into 403 on views without an
    # authentication scheme, and the plan wants 401 for a bad credential.
    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = "Google sign-in could not be verified. Please try again."
    default_code = "invalid_google_token"


class ServiceUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "This service is temporarily unavailable. Please try again shortly."
    default_code = "service_unavailable"


class LoginRefused(APIException):
    """An account that may not sign in this way (admin, disabled, e-mail already in use)."""

    status_code = status.HTTP_403_FORBIDDEN
    default_code = "login_refused"


class AdminLoginRefused(APIException):
    """One message for every reason an admin login fails (wrong password, unknown account, locked,
    disabled, removed): it must never say which."""

    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = "Invalid email or password, or the account is temporarily locked."
    default_code = "admin_login_refused"


class AdminCodeRefused(APIException):
    """One message for every reason an admin one-time password is not accepted (wrong, expired, used up, unknown
    e-mail, disabled, locked): it must never say which."""

    status_code = status.HTTP_401_UNAUTHORIZED
    default_detail = "That password is wrong or has expired. Ask for a new one."
    default_code = "admin_code_refused"


class AccountTemporarilyLocked(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Too many failed attempts. This account is temporarily locked."
    default_code = "account_locked"


class LocalAdminEmailInUse(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "An account with this email already exists (it may be a removed account). Use a different email."
    default_code = "email_in_use"


class AlreadyOnboarded(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "You have already completed onboarding."
    default_code = "already_onboarded"


class RegNoAlreadyRegistered(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This registration number is already registered. Please contact support if this is a mistake."
    default_code = "reg_no_in_use"


class EmailAlreadyInUse(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "An account with this email already exists. Please contact support."
    default_code = "email_in_use"


class NoSuchMember(APIException):
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "No member matches these details."
    default_code = "no_such_member"


class AlreadyTrusted(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This member is already trusted."
    default_code = "already_trusted"
