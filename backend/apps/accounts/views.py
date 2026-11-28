"""Task 1.3 (profile) and Task 1.4 (Google login) endpoints. Every view names its permission."""
import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.audit.services import log_action

from . import captcha, google, services
from .api_errors import (
    AlreadyOnboarded,
    InvalidGoogleToken,
    LoginRefused,
    RegNoAlreadyRegistered,
    ServiceUnavailable,
)
from .models import MemberProfile, Role
from .permissions import IsAttendanceAdmin, IsEventAdmin, IsMainAdmin, IsMember
from .serializers import (
    AvatarUploadSerializer,
    GoogleLoginSerializer,
    MemberProfileSerializer,
    MemberProfileUpdateSerializer,
    OnboardingSerializer,
)
from .csrf import enforce_csrf
from .sessions import (
    Realm,
    SessionInvalid,
    clear_refresh_cookie,
    cookie_name,
    issue_tokens,
    revoke_refresh_token,
    rotate_refresh_token,
    set_refresh_cookie,
)
from .throttles import AvatarUploadRateThrottle, GoogleLoginRateThrottle, OnboardingRateThrottle, SessionRateThrottle

logger = logging.getLogger(__name__)


# --------------------------------------------------------------------------- Task 1.4
class GoogleLoginView(APIView):
    """POST /api/v1/auth/google/   { "idToken": "...", "captchaToken": "..." }

    Order (work plan v3 section 5): captcha first, then the Google token, then the account.
    Name, e-mail and role are never read from the request body.
    """

    authentication_classes = []  # this IS the login: a stale Authorization header must not matter
    permission_classes = [AllowAny]  # explicit: the only public endpoint on Day 2
    throttle_classes = [GoogleLoginRateThrottle]

    def post(self, request):
        data = GoogleLoginSerializer(data=request.data)
        data.is_valid(raise_exception=True)

        try:
            captcha.verify_captcha(data.validated_data["captcha_token"], request)
        except captcha.CaptchaFailed:
            return Response({"error": "Captcha verification failed."}, status=status.HTTP_400_BAD_REQUEST)
        except captcha.CaptchaUnavailable:
            raise ServiceUnavailable("Captcha verification is unavailable. Please try again shortly.") from None

        try:
            claims = google.verify_google_id_token(data.validated_data["id_token"])
        except google.GoogleTokenInvalid:
            logger.info("Google sign-in rejected: token not valid.")  # never log the token itself
            raise InvalidGoogleToken() from None
        except google.GoogleUnavailable:
            raise ServiceUnavailable("Google sign-in is temporarily unavailable. Please try again shortly.") from None
        except google.GoogleNotConfigured:
            logger.error("GOOGLE_CLIENT_ID is not configured; Google sign-in is disabled.")
            raise ServiceUnavailable("Google sign-in is not available right now.") from None

        try:
            with transaction.atomic():
                user, created = services.sign_in_with_google(claims)
        except LoginRefused as exc:
            log_action(None, "auth.google_login_refused", request=request, extra={"reason": str(exc.detail)})
            raise

        access, refresh = issue_tokens(user)
        log_action(user, "auth.google_signup" if created else "auth.google_login", user, request=request)

        profile = MemberProfile.objects.filter(user=user).only("name").first()
        if profile is not None:
            from apps.community.dev_unlock import safely  # local testing helper: a no-op unless DEBUG and DEV_AUTO_UNLOCK_VOICES

            safely(MemberProfile.objects.get(pk=profile.pk))
        identity_name = getattr(getattr(user, "google_identity", None), "name", "")
        response = Response(
            {
                "access_token": access,  # the refresh token is in the HttpOnly cookie, not here
                "needs_onboarding": profile is None,
                "user": {
                    "id": user.pk,
                    "email": user.email,
                    "name": profile.name if profile else identity_name,
                    "role": user.role,
                },
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
        set_refresh_cookie(response, refresh)
        response["Cache-Control"] = "no-store"
        return response


# --------------------------------------------------------------------------- Task 1.6
class MemberOnboardingView(APIView):
    """POST /api/v1/member/onboarding/ -- the signed-in member creates their OWN profile, once.

    Order: input shape (400, no captcha spent) -> already onboarded (409) -> captcha (400 / 503)
    -> create. The captcha comes before the regNo uniqueness check so the 409 cannot be used by a
    bot to probe which registration numbers exist. Members only; role, team, status, jaagoId and
    joinedAt are never read from the request.
    """

    permission_classes = [IsMember]
    throttle_classes = [OnboardingRateThrottle]

    def post(self, request):
        serializer = OnboardingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if MemberProfile.objects.filter(user=request.user).exists():
            raise AlreadyOnboarded()

        try:
            captcha.verify_captcha(data["captcha_token"], request)
        except captcha.CaptchaFailed:
            return Response({"error": "Captcha verification failed."}, status=status.HTTP_400_BAD_REQUEST)
        except captcha.CaptchaUnavailable:
            raise ServiceUnavailable("Captcha verification is unavailable. Please try again shortly.") from None

        try:
            profile = services.create_member_profile(
                request.user,
                member_type=data["type"],
                name=data["name"],
                age=data["age"],
                profession=data["profession"],
                mobile=data["mobile"],
                college=data["college"],
                branch=data["branch"],
                semester=data["semester"],
                reg_no=data["reg_no"],
            )
        except DjangoValidationError as exc:
            errors = getattr(exc, "error_dict", {})
            if "user" in errors:  # lost a race with this member's own second request
                raise AlreadyOnboarded() from None
            if any(e.code == "unique" for e in errors.get("reg_no", [])):
                raise RegNoAlreadyRegistered() from None
            raise DRFValidationError(exc.message_dict if errors else exc.messages) from None
        except IntegrityError:
            if MemberProfile.objects.filter(user=request.user).exists():
                raise AlreadyOnboarded() from None
            raise RegNoAlreadyRegistered() from None  # the unique index caught a simultaneous duplicate

        log_action(request.user, "member.onboarding", profile, request=request)
        from apps.community.dev_unlock import safely  # local testing helper: a no-op unless DEBUG and DEV_AUTO_UNLOCK_VOICES

        safely(profile)
        return _no_store(
            Response(MemberProfileSerializer(profile, context={"request": request}).data, status=status.HTTP_201_CREATED)
        )


# --------------------------------------------------------------------------- Task 1.5
def _no_store(response):
    response["Cache-Control"] = "no-store"
    return response


class CsrfTokenView(APIView):
    """GET /api/v1/auth/csrf/ -- hands the frontend the CSRF token for refresh / logout.

    Also sets the (HttpOnly) csrf cookie the token is checked against. Carries no secret login data.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [SessionRateThrottle]

    def get(self, request):
        return _no_store(Response({"csrf_token": get_token(request)}))


class RefreshView(APIView):
    """POST /api/v1/auth/refresh/ -- new access token from the refresh COOKIE (CSRF-protected).

    The refresh token is single-use: it is blacklisted and a new one is set in the cookie.
    Any problem answers one generic 401 and clears the cookie.
    """

    authentication_classes = []  # the credential here is the cookie, not a bearer token
    permission_classes = [AllowAny]
    throttle_classes = [SessionRateThrottle]
    realm = Realm.MEMBER  # the admin refresh endpoint (Task 1.7) subclasses this with Realm.ADMIN

    def post(self, request):
        enforce_csrf(request)
        try:
            user, access, refresh = rotate_refresh_token(request.COOKIES.get(cookie_name(self.realm)), self.realm)
        except SessionInvalid:
            response = Response({"error": "Your session has expired. Please sign in again."}, status=status.HTTP_401_UNAUTHORIZED)
            clear_refresh_cookie(response, self.realm)
            return _no_store(response)
        response = Response({"access_token": access, "user": {"id": user.pk, "email": user.email, "role": user.role}})
        set_refresh_cookie(response, refresh, self.realm)
        return _no_store(response)


class LogoutView(APIView):
    """POST /api/v1/auth/logout/ -- blacklists the refresh token and clears the cookie (CSRF-protected).

    Always succeeds (204): logging out twice, or with an expired cookie, is not an error. The access
    token is short-lived (15 min) and cannot be revoked; the frontend drops it from memory.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [SessionRateThrottle]
    realm = Realm.MEMBER

    def post(self, request):
        enforce_csrf(request)
        user = revoke_refresh_token(request.COOKIES.get(cookie_name(self.realm)), self.realm)
        if user is not None:
            log_action(user, "auth.logout", user, request=request)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(response, self.realm)
        return _no_store(response)


class MeView(APIView):
    """GET /api/v1/auth/me/ -- who is signed in, for any role. Only ever the caller's own data."""

    permission_classes = [IsMember | IsMainAdmin | IsAttendanceAdmin | IsEventAdmin]
    allow_pending_password_change = True  # an admin on a temporary password must still see who they are

    def get(self, request):
        user = request.user
        profile = MemberProfile.objects.filter(user=user).only("name", "jaago_id").first()
        identity_name = getattr(getattr(user, "google_identity", None), "name", "")
        admin_profile = getattr(user, "admin_profile", None)
        return _no_store(
            Response(
                {
                    "id": user.pk,
                    "email": user.email,
                    "name": profile.name if profile else (admin_profile.name if admin_profile else identity_name),
                    "must_change_password": user.must_change_password,
                    "role": user.role,
                    "team": user.team,
                    "needs_onboarding": user.role == Role.MEMBER and profile is None,
                    "jaago_id": profile.jaago_id if profile else None,  # the caller's own ID only
                }
            )
        )


# --------------------------------------------------------------------------- Task 1.3
def _own_profile_or_404(user) -> MemberProfile:
    profile = MemberProfile.objects.select_related("user").filter(user=user).first()
    if profile is None:
        raise NotFound("Your profile does not exist yet. Please complete onboarding first.")
    return profile


class MemberProfileView(APIView):
    """GET / PATCH /api/v1/member/profile/ -- the signed-in member's OWN profile.

    There is no id in the URL, so there is nothing to tamper with: the profile is always the
    caller's own (no IDOR).
    """

    permission_classes = [IsMember]

    def get(self, request):
        profile = _own_profile_or_404(request.user)
        return Response(MemberProfileSerializer(profile, context={"request": request}).data)

    def patch(self, request):
        profile = _own_profile_or_404(request.user)
        serializer = MemberProfileUpdateSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        old_reg_no = profile.reg_no
        new_reg_no = serializer.validated_data.get("reg_no", old_reg_no)
        if new_reg_no == old_reg_no:
            serializer.save()  # the usual case: nothing but the plain save
        else:  # the identifier used for attendance and trust changed: save and leave a trail together
            try:
                with transaction.atomic():
                    serializer.save()
                    log_action(
                        request.user, "member.reg_no_changed", profile, request=request,
                        extra={"from": old_reg_no, "to": new_reg_no},
                    )
            except IntegrityError:
                raise RegNoAlreadyRegistered() from None  # the unique index caught a simultaneous duplicate
        return Response(MemberProfileSerializer(profile, context={"request": request}).data)


class MemberProfileDetailView(APIView):
    """GET /api/v1/members/<id>/profile/ -- a profile by id: the owner or the MAIN admin only.

    Another member, an attendance admin or an events admin gets 403 for any id, whether or not it
    exists, so ids cannot be probed.
    """

    permission_classes = [IsMember | IsMainAdmin]

    def get(self, request, pk):
        if request.user.role == Role.MEMBER:
            own = MemberProfile.objects.filter(user=request.user).values_list("pk", flat=True).first()
            if own != pk:
                raise PermissionDenied()
        profile = MemberProfile.objects.select_related("user").filter(pk=pk).first()
        if profile is None:
            raise NotFound("Member not found.")
        if not services.can_view_private_profile(request.user, profile):
            raise PermissionDenied()
        return Response(MemberProfileSerializer(profile, context={"request": request}).data)


class MemberAvatarView(APIView):
    """PUT /api/v1/member/profile/avatar/ (multipart, field "avatar") and DELETE the same URL."""

    permission_classes = [IsMember]
    parser_classes = [MultiPartParser]
    throttle_classes = [UserRateThrottle, AvatarUploadRateThrottle]

    def put(self, request):
        profile = _own_profile_or_404(request.user)
        serializer = AvatarUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.set_avatar(profile, serializer.validated_data["avatar"])
        return Response(MemberProfileSerializer(profile, context={"request": request}).data)

    def delete(self, request):
        profile = _own_profile_or_404(request.user)
        services.remove_avatar(profile)
        return Response(MemberProfileSerializer(profile, context={"request": request}).data)
