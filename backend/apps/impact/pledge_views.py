"""Pledge challenge and skill offer endpoints (task 3.11). Members only; every query is scoped to the member."""
from rest_framework import serializers
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.profiles import IsMemberWithProfile

from . import catalog
from .models import PledgeEntry, SkillOffer
from .pledges import PledgeError, make_offer, offer_json, pledge_json, send_proof, take_pledge


def fail(e: PledgeError):
    return Response({"error": e.message}, status=e.status)


class MemberView(APIView):
    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle]

    @property
    def me(self):
        return self.request.user.member_profile


class MemberWriteView(MemberView):
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"


class ChallengesView(MemberView):
    """GET member/challenges/ : the pledge challenges on offer (Person 2 will manage them as content)."""

    def get(self, request):
        return Response({"challenges": catalog.all_challenges()})


class SkillRequestsView(MemberView):
    """GET member/skill-requests/ : what organisations are asking for (Person 2 will manage them as content)."""

    def get(self, request):
        return Response({"requests": catalog.all_skill_requests()})


class TakeIn(serializers.Serializer):
    challengeId = serializers.CharField(max_length=20)


class PledgesView(MemberWriteView):
    """GET member/pledges/ : my pledges.  POST member/pledges/ {"challengeId": "ch1"} : take one."""

    def get(self, request):
        rows = PledgeEntry.objects.filter(member=self.me).select_related("contribution")[:50]
        return Response({"pledges": [pledge_json(e) for e in rows]})

    def post(self, request):
        s = TakeIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            entry = take_pledge(self.me, s.validated_data["challengeId"])
        except PledgeError as e:
            return fail(e)
        return Response(pledge_json(PledgeEntry.objects.select_related("contribution").get(pk=entry.pk)), status=201)


class ProofIn(serializers.Serializer):
    proof = serializers.CharField(max_length=600, trim_whitespace=False)  # the service checks the length after trimming
    photo = serializers.FileField(max_length=255)


class PledgeProofView(MemberWriteView):
    """POST member/pledges/<id>/proof/ (multipart: "proof" text + "photo" file) : send proof before the
    deadline; a coordinator verifies it."""

    parser_classes = [MultiPartParser]

    def post(self, request, pk):
        s = ProofIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            entry = send_proof(self.me, pk, s.validated_data["proof"], s.validated_data["photo"].read())
        except PledgeError as e:
            return fail(e)
        return Response(pledge_json(entry))


class OfferIn(serializers.Serializer):
    requestId = serializers.CharField(max_length=20)


class SkillOffersView(MemberWriteView):
    """GET member/skill-offers/ : my offers.  POST member/skill-offers/ {"requestId": "sk1"} : "Offer sent"."""

    def get(self, request):
        rows = SkillOffer.objects.filter(member=self.me).select_related("contribution")[:50]
        return Response({"offers": [offer_json(o) for o in rows]})

    def post(self, request):
        s = OfferIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            offer = make_offer(self.me, s.validated_data["requestId"])
        except PledgeError as e:
            return fail(e)
        return Response(offer_json(SkillOffer.objects.select_related("contribution").get(pk=offer.pk)), status=201)
