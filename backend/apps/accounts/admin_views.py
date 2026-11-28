"""Tasks 1.7 / 1.8 — admin sign-in, admin sessions, local-admin management, members directory.

Every view names its authentication (the ADMIN realm only) and its permission. Management endpoints are
main-admin only; a local admin gets 403 on all of them. Admin sessions use their own refresh cookie
(settings.ADMIN_REFRESH_COOKIE_NAME / _PATH) and tokens carrying realm "admin".
"""
import logging

from django.conf import settings
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import log_action
from config.api.pagination import NoCountPagination, StandardPagination

from . import admin_auth, admin_email_change, admin_otp, captcha, directory, local_admins
from .admin_serializers import (
    AdminCodeRequestSerializer,
    AdminCodeVerifySerializer,
    AdminLoginSerializer,
    ChangePasswordSerializer,
    DirectoryMemberSerializer,
    DirectoryQuerySerializer,
    EmailChangeCancelLinkSerializer,
    EmailChangeConfirmSerializer,
    EmailChangeStartSerializer,
    LocalAdminCreateSerializer,
    LocalAdminSerializer,
    MemberLeaderSerializer,
)
from .api_errors import AccountTemporarilyLocked, AdminCodeRefused, AdminLoginRefused, ServiceUnavailable
from .authentication import AdminAccessTokenAuthentication
from .models import Team
from .permissions import IsAttendanceAdmin, IsEventAdmin, IsMainAdmin
from .sessions import Realm, clear_refresh_cookie, issue_tokens, set_refresh_cookie
from .throttles import AdminLoginRateThrottle
from .views import LogoutView, RefreshView, _no_store

logger = logging.getLogger(__name__)

ANY_ADMIN = [IsMainAdmin | IsAttendanceAdmin | IsEventAdmin]


def admin_name(user) -> str:
    profile = getattr(user, "admin_profile", None)
    return profile.name if profile else ""


def admin_summary(user) -> dict:
    return {"id": user.pk, "email": user.email, "name": admin_name(user), "role": user.role, "team": user.team}


class AdminAPIView(APIView):
    """Base for admin endpoints: bearer access token of the ADMIN realm only."""

    authentication_classes = [AdminAccessTokenAuthentication]


# --------------------------------------------------------------------------- Task 1.7: sign-in and sessions
class AdminLoginView(APIView):
    """POST /api/v1/auth/admin/login/   { "email", "password", "captchaToken" }

    Order: input shape (400) -> captcha (400 / 503, before any password is looked at) -> credentials
    (one generic 401 for every failure, see apps/accounts/admin_auth.py). Five consecutive failures lock
    the account for 15 minutes.
    """

    authentication_classes = []  # this IS the login
    permission_classes = [AllowAny]
    throttle_classes = [AdminLoginRateThrottle]

    def post(self, request):
        if not settings.ADMIN_PASSWORD_LOGIN_ENABLED:  # admins sign in with e-mailed one-time passwords instead
            raise NotFound()
        data = AdminLoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)

        try:
            captcha.verify_captcha(data.validated_data["captcha_token"], request)
        except captcha.CaptchaFailed:
            return Response({"error": "Captcha verification failed."}, status=status.HTTP_400_BAD_REQUEST)
        except captcha.CaptchaUnavailable:
            raise ServiceUnavailable("Captcha verification is unavailable. Please try again shortly.") from None

        try:
            user = admin_auth.authenticate_admin(
                data.validated_data["email"], data.validated_data["password"], request
            )
        except admin_auth.AdminLoginFailed:
            raise AdminLoginRefused() from None

        access, refresh = issue_tokens(user)  # realm "admin", derived from the role
        log_action(user, "auth.admin_login", user, request=request)
        response = Response(
            {"access_token": access, "must_change_password": user.must_change_password, "user": admin_summary(user)}
        )
        set_refresh_cookie(response, refresh, Realm.ADMIN)
        return _no_store(response)


class AdminCodeRequestView(APIView):
    """POST /api/v1/auth/admin/code/request/   { "email", "captchaToken" }

    E-mails a one-time password to the admin with that e-mail. The answer is ALWAYS the same 200 message, whether
    the e-mail belongs to an admin or not (the reason is in the audit log only). Captcha first, then the throttle
    (per IP) and the per-account hourly limit inside admin_otp.request_code.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AdminLoginRateThrottle]

    def post(self, request):
        data = AdminCodeRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            captcha.verify_captcha(data.validated_data["captcha_token"], request)
        except captcha.CaptchaFailed:
            return Response({"error": "Captcha verification failed."}, status=status.HTTP_400_BAD_REQUEST)
        except captcha.CaptchaUnavailable:
            raise ServiceUnavailable("Captcha verification is unavailable. Please try again shortly.") from None
        admin_otp.request_code(data.validated_data["email"], request)
        return _no_store(Response({
            "message": "If that e-mail belongs to an admin, a one-time password has been sent. "
                       f"It works once and expires in {settings.ADMIN_CODE_MINUTES} minutes.",
        }))


class AdminCodeVerifyView(APIView):
    """POST /api/v1/auth/admin/code/verify/   { "email", "code" }

    A correct, unused, unexpired code gives the same session as a password sign-in used to (access token in the
    body, admin refresh cookie). Every failure is one generic 401.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AdminLoginRateThrottle]

    def post(self, request):
        data = AdminCodeVerifySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            user = admin_otp.verify_code(data.validated_data["email"], data.validated_data["code"], request)
        except admin_auth.AdminLoginFailed:
            raise AdminCodeRefused() from None
        access, refresh = issue_tokens(user)  # realm "admin", derived from the role
        log_action(user, "auth.admin_login", user, request=request, extra={"method": "one_time_password"})
        response = Response({"access_token": access, "must_change_password": False, "user": admin_summary(user)})
        set_refresh_cookie(response, refresh, Realm.ADMIN)
        return _no_store(response)


def _email_change_state(user) -> dict:
    row = admin_email_change.pending(user)
    if row is None:
        return {"pending": None}
    return {"pending": {
        "newEmail": row.new_email,
        "confirmed": row.confirmed_at is not None,
        "effectiveAt": row.effective_at.isoformat() if row.effective_at else None,
    }}


class AdminEmailChangeView(AdminAPIView):
    """GET (state) and POST (start) /api/v1/admin/account/email-change/ -- the signed-in admin's own sign-in e-mail."""

    permission_classes = ANY_ADMIN
    throttle_classes = [AdminLoginRateThrottle]

    def get(self, request):
        return _no_store(Response(_email_change_state(request.user)))

    def post(self, request):
        data = EmailChangeStartSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        admin_email_change.start(request.user, data.validated_data["new_email"], request)
        return _no_store(Response(_email_change_state(request.user), status=status.HTTP_201_CREATED))


class AdminEmailChangeConfirmView(AdminAPIView):
    """POST /api/v1/admin/account/email-change/confirm/   { "code" } -- the code that went to the NEW address."""

    permission_classes = ANY_ADMIN
    throttle_classes = [AdminLoginRateThrottle]

    def post(self, request):
        data = EmailChangeConfirmSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        admin_email_change.confirm(request.user, data.validated_data["code"], request)
        return _no_store(Response(_email_change_state(request.user)))


class AdminEmailChangeCancelView(AdminAPIView):
    """POST /api/v1/admin/account/email-change/cancel/ -- the signed-in admin stops their own change."""

    permission_classes = ANY_ADMIN

    def post(self, request):
        admin_email_change.cancel(request.user, request)
        return _no_store(Response(_email_change_state(request.user)))


class AdminEmailChangeCancelLinkView(APIView):
    """POST /api/v1/auth/admin/email-change/cancel/   { "token" } -- the "this was not me" link from the old address.

    No login (the person may have no session). The token is 256 random bits and only its hash is stored, so it
    cannot be guessed; the endpoint is throttled per IP.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AdminLoginRateThrottle]

    def post(self, request):
        data = EmailChangeCancelLinkSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        cancelled = admin_email_change.cancel_with_token(data.validated_data["token"], request)
        return _no_store(Response({"cancelled": cancelled}))


class AdminRefreshView(RefreshView):
    """POST /api/v1/auth/admin/refresh/ -- same rotation as members, but the ADMIN cookie and realm."""

    realm = Realm.ADMIN


class AdminLogoutView(LogoutView):
    """POST /api/v1/auth/admin/logout/ -- blacklists the admin refresh token, clears the admin cookie."""

    realm = Realm.ADMIN


class AdminChangePasswordView(AdminAPIView):
    """POST /api/v1/auth/admin/change-password/   { "currentPassword", "newPassword" }

    The only endpoint (with me / logout / refresh) an admin on a TEMPORARY password can reach. A wrong
    current password counts toward the lockout. Success clears the temporary flag, revokes every older
    session and starts a fresh one.
    """

    permission_classes = ANY_ADMIN
    allow_pending_password_change = True
    throttle_classes = [AdminLoginRateThrottle]

    def post(self, request):
        if not settings.ADMIN_PASSWORD_LOGIN_ENABLED:  # there is no password to change
            raise NotFound()
        user = request.user
        data = ChangePasswordSerializer(data=request.data, context={"user": user})
        data.is_valid(raise_exception=True)
        try:
            changed = admin_auth.change_password(
                user, data.validated_data["current_password"], data.validated_data["new_password"], request
            )
        except admin_auth.AccountLocked:
            response = Response({"error": AccountTemporarilyLocked.default_detail}, status=status.HTTP_403_FORBIDDEN)
            clear_refresh_cookie(response, Realm.ADMIN)
            return _no_store(response)
        if not changed:
            raise ValidationError({"current_password": ["The current password is incorrect."]})

        access, refresh = issue_tokens(user)
        response = Response({"access_token": access, "must_change_password": False, "user": admin_summary(user)})
        set_refresh_cookie(response, refresh, Realm.ADMIN)
        return _no_store(response)


# --------------------------------------------------------------------------- Task 1.7: local admins (main admin only)
class LocalAdminListCreateView(AdminAPIView):
    """GET (paginated list, removed accounts hidden) and POST (appoint) /api/v1/admin/local-admins/"""

    permission_classes = [IsMainAdmin]

    def get(self, request):
        queryset = local_admins.visible_local_admins()
        team = request.query_params.get("team")
        if team:
            if team not in Team.values:
                raise ValidationError({"team": ["Unknown team."]})
            queryset = queryset.filter(team=team)
        paginator = StandardPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(LocalAdminSerializer(page, many=True).data)

    def post(self, request):
        data = LocalAdminCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user, password = local_admins.create_local_admin(request.user, request=request, **data.validated_data)
        body = LocalAdminSerializer(user).data
        if password:  # only while password sign-in is on; admins normally sign in with e-mailed one-time passwords
            body["temporary_password"] = password  # the ONLY time it is ever shown; only its hash is stored
        return _no_store(Response(body, status=status.HTTP_201_CREATED))


class LocalAdminDetailView(AdminAPIView):
    """DELETE /api/v1/admin/local-admins/<id>/ -- soft removal (account and records are kept)."""

    permission_classes = [IsMainAdmin]

    def delete(self, request, pk):
        local_admins.remove_local_admin(request.user, pk, request=request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class _LocalAdminAction(AdminAPIView):
    permission_classes = [IsMainAdmin]
    action = None  # one of the functions in apps.accounts.local_admins

    def post(self, request, pk):
        user = self.action(request.user, pk, request=request)
        return Response(LocalAdminSerializer(user).data)


class LocalAdminDisableView(_LocalAdminAction):
    action = staticmethod(local_admins.disable_local_admin)


class LocalAdminEnableView(_LocalAdminAction):
    action = staticmethod(local_admins.enable_local_admin)


class LocalAdminUnlockView(_LocalAdminAction):
    action = staticmethod(local_admins.unlock_local_admin)


# --------------------------------------------------------------------------- Task 1.8: members directory (main admin only)
class MemberDirectoryView(AdminAPIView):
    """GET /api/v1/admin/members/?q=&semester=&type=&leader=&status=&page=&pageSize=

    Indexed prefix search, no COUNT (see apps/accounts/directory.py). Returns
    {"results": [...], "page", "pageSize", "hasNext"}.
    """

    permission_classes = [IsMainAdmin]

    def get(self, request):
        query = DirectoryQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data
        queryset = directory.directory_queryset(
            q=params.get("q", ""),
            semester=params.get("semester"),
            member_type=params.get("type", ""),
            leader=None if "leader" not in params else params["leader"] == "true",
            active=None if "status" not in params else params["status"] == "active",
        )
        rows, meta = NoCountPagination().paginate(queryset, request)
        return _no_store(Response({"results": DirectoryMemberSerializer(rows, many=True).data, **meta}))


class MemberDirectoryDetailView(AdminAPIView):
    """PATCH /api/v1/admin/members/<id>/   { "isLeader": true|false } -- promote / demote a leader.

    A leader is an ATTRIBUTE of a member, not a role: nothing about permissions changes.
    """

    permission_classes = [IsMainAdmin]

    def patch(self, request, pk):
        data = MemberLeaderSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        profile = directory.set_leader(request.user, pk, data.validated_data["is_leader"], request=request)
        return Response(DirectoryMemberSerializer(profile).data)


class _MemberActiveAction(AdminAPIView):
    permission_classes = [IsMainAdmin]
    active = None

    def post(self, request, pk):
        profile = directory.set_member_active(request.user, pk, self.active, request=request)
        return Response(DirectoryMemberSerializer(profile).data)


class MemberDisableView(_MemberActiveAction):
    active = False


class MemberEnableView(_MemberActiveAction):
    active = True
