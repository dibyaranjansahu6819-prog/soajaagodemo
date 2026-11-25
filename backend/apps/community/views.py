from django.db.models import Prefetch
from django.utils.cache import patch_cache_control
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.profiles import IsMemberWithProfile
from apps.accounts.permissions import IsMainAdmin

from .models import Poll, PollOption, PollVote
from .services import PollError, TONES, cast_vote, create_poll, end_poll, poll_json, with_live_first

OPTIONS = Prefetch("options", queryset=PollOption.objects.order_by("position", "id"))


class PollPage(LimitOffsetPagination):
    default_limit = 20
    max_limit = 50


def plain_text(value):
    """Polls are shown as plain text. No markup, no control characters."""
    if "<" in value or ">" in value or any(ord(ch) < 32 for ch in value):
        raise serializers.ValidationError("Use plain text only.")
    return value


class PollsView(APIView):
    """GET community/polls/: every poll with its results, live ones first. Public (visitors see results too).

    The same answer for everybody, so it carries no one's vote and can be cached for a few seconds."""

    authentication_classes = []  # nothing here depends on who asks, so no session lookup per visitor
    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle]

    def get(self, request):
        paginator = PollPage()
        page = paginator.paginate_queryset(with_live_first(Poll.objects.prefetch_related(OPTIONS)), request)
        response = paginator.get_paginated_response([poll_json(p) for p in page])
        patch_cache_control(response, public=True, max_age=15)
        return response


class MyVotesView(APIView):
    """GET community/polls/my-votes/ -> {"votes": {"<pollId>": <optionId>}}. The blinking "live poll waiting"
    alert is: some LIVE poll whose id is not in here."""

    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle]

    def get(self, request):
        rows = PollVote.objects.filter(member=request.user.member_profile).order_by("-id")[:200]
        return Response({"votes": {str(poll_id): option_id for poll_id, option_id in rows.values_list("poll_id", "option_id")}})


class VoteIn(serializers.Serializer):
    optionId = serializers.IntegerField(min_value=1)


class VoteView(APIView):
    """POST community/polls/<id>/vote/ {"optionId": 5}. Any signed-in member; one vote per poll, no changing it."""

    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"

    def post(self, request, pk):
        s = VoteIn(data=request.data)
        s.is_valid(raise_exception=True)
        poll = Poll.objects.filter(pk=pk).first()
        if poll is None:
            return Response({"error": "Poll not found."}, status=404)
        try:
            option = cast_vote(request.user.member_profile, poll, s.validated_data["optionId"])
        except PollError as e:
            return Response({"error": e.message}, status=e.status)
        fresh = Poll.objects.prefetch_related(OPTIONS).get(pk=pk)  # real counts, not +1 on the client
        return Response({"poll": poll_json(fresh), "myVote": option.id}, status=201)


class OptionIn(serializers.Serializer):
    label = serializers.CharField(max_length=60, trim_whitespace=True, validators=[plain_text])
    emoji = serializers.CharField(max_length=8, required=False, allow_blank=True, validators=[plain_text])
    tone = serializers.ChoiceField(choices=TONES, required=False)


class PollCreateIn(serializers.Serializer):
    question = serializers.CharField(min_length=5, max_length=200, trim_whitespace=True, validators=[plain_text])
    options = OptionIn(many=True, min_length=2, max_length=6, allow_empty=False)
    endsAt = serializers.DateTimeField(required=False, allow_null=True, default=None)


class AdminPollsView(APIView):
    """POST admin/polls/ {"question": "...", "options": [{"label": "Plantation Drive", "emoji": "🌱"}, ...], "endsAt": "..."}"""

    permission_classes = [IsMainAdmin]

    def post(self, request):
        s = PollCreateIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            poll = create_poll(request.user, d["question"], d["options"], d["endsAt"])
        except PollError as e:
            return Response({"error": e.message}, status=e.status)
        return Response(poll_json(Poll.objects.prefetch_related(OPTIONS).get(pk=poll.pk)), status=201)


class AdminPollEndView(APIView):
    """POST admin/polls/<id>/end/: end a poll now. Results stay visible."""

    permission_classes = [IsMainAdmin]

    def post(self, request, pk):
        poll = Poll.objects.prefetch_related(OPTIONS).filter(pk=pk).first()
        if poll is None:
            return Response({"error": "Poll not found."}, status=404)
        if not end_poll(request.user, poll):
            return Response({"error": "This poll has already ended."}, status=409)
        return Response(poll_json(Poll.objects.prefetch_related(OPTIONS).get(pk=pk)))
