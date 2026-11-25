"""Task 1.10 — disclaimer endpoints (members only, own record only).

  GET  member/disclaimer/   {currentVersion, accepted, acceptedAt}
  POST member/disclaimer/   {version, guidelines, privacyPolicy, recordsKept}
                            201 {version, acceptedAt} the first time; 200 with the ORIGINAL acceptedAt on a repeat

Needs a signed-in member who has finished onboarding (403 otherwise).
"""
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import disclaimer
from .permissions import IsOnboardedMember
from .throttles import DisclaimerRateThrottle
from .views import _no_store


class StrictTrueField(serializers.Field):
    """Accepts only the JSON value `true`. Not "true", 1, "yes", false, null or a missing key."""

    default_error_messages = {"not_true": "This box must be ticked (true)."}

    def to_internal_value(self, data):
        if data is not True:
            self.fail("not_true")
        return True

    def to_representation(self, value):
        return bool(value)


class StrictVersionField(serializers.Field):
    """A real whole number of 1 or more (not a string, a float or a boolean)."""

    default_error_messages = {"not_version": "Version must be a whole number of 1 or more."}

    def to_internal_value(self, data):
        if type(data) is not int or data < 1:
            self.fail("not_version")
        return data

    def to_representation(self, value):
        return value


class DisclaimerAcceptSerializer(serializers.Serializer):
    """Only these four keys are read. acceptedAt, member, id and anything else a client sends is ignored."""

    version = StrictVersionField()
    guidelines = StrictTrueField()
    privacy_policy = StrictTrueField()
    records_kept = StrictTrueField()


def _acceptance_body(acceptance):
    return {"version": acceptance.version, "accepted_at": acceptance.accepted_at}


class DisclaimerView(APIView):
    permission_classes = [IsOnboardedMember]

    def get_throttles(self):
        # Only the write is throttled (per member); reading your own status is cheap.
        return [DisclaimerRateThrottle()] if self.request.method == "POST" else []

    def get(self, request):
        acceptance = disclaimer.current_acceptance(request.user.member_profile)
        return _no_store(Response({
            "current_version": disclaimer.current_version(),
            "accepted": acceptance is not None,
            "accepted_at": acceptance.accepted_at if acceptance else None,
        }))

    def post(self, request):
        data = DisclaimerAcceptSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        acceptance, created = disclaimer.accept(
            request.user.member_profile, data.validated_data["version"], request=request
        )
        return _no_store(Response(
            _acceptance_body(acceptance), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        ))
