"""Learning progress endpoint (task 3.12). Members only; each member sees and saves only their own."""
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.profiles import IsMemberWithProfile

from .learning import LearningError, get_progress, save_progress


class SaveIn(serializers.Serializer):
    data = serializers.JSONField()
    version = serializers.JSONField()  # checked in save_progress, so a bad one gets a clear message


class LearningView(APIView):
    """GET member/learning/ -> {"data": {...}, "version": n, "streakLengths": {...}, "todayGames": [...]}
    PUT member/learning/ {"data": {only the keys that changed}, "version": n} -> the same answer after saving.

    On 409 the answer carries the current data and version: merge, then save again."""

    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"

    def get(self, request):
        return Response(get_progress(request.user.member_profile))

    def put(self, request):
        s = SaveIn(data=request.data)
        s.is_valid(raise_exception=True)
        me = request.user.member_profile
        try:
            return Response(save_progress(me, s.validated_data["data"], s.validated_data["version"]))
        except LearningError as e:
            body = {"error": e.message}
            if e.status == 409:
                body["current"] = get_progress(me)
            return Response(body, status=e.status)
