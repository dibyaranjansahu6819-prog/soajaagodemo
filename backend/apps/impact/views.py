"""Member APIs (task 3.3). Members only; every query is scoped to the signed-in member."""
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import serializers
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from apps.accounts.profiles import IsMemberWithProfile

from .badges import entry_semester, event_goal, member_badge
from .game_board import GAMES, RUNS, board_for, complete_game, games_done
from .models import Contribution, Donation, Pillar
from .serializers import CATEGORY_LABEL, DonationIn, LogHoursIn, contribution_json
from .services import record_activity, too_many_pending

K, ST = Contribution.Kind, Contribution.Status


class Page(LimitOffsetPagination):
    default_limit = 20
    max_limit = 100


class MemberView(APIView):
    permission_classes = [IsMemberWithProfile]
    throttle_classes = [UserRateThrottle]

    @property
    def me(self):
        return self.request.user.member_profile


class MemberWriteView(MemberView):
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"


class ImpactView(MemberView):
    """GET member/impact/: everything the Home and My Impact tabs show, in three queries."""

    def get(self, request):
        me = self.me
        rows = me.contributions
        verified = Q(status=ST.VERIFIED)
        s = rows.aggregate(
            hours=Coalesce(Sum("hours", filter=verified), Value(0), output_field=DecimalField()),
            missions=Count("id", filter=verified & Q(kind__in=[K.MISSION, K.EVENT])),
            donations=Count("id", filter=verified & Q(kind=K.DONATION)),
            skills=Count("id", filter=verified & Q(kind=K.SKILL)),
            pending=Count("id", filter=Q(status=ST.PENDING)),
        )
        # the mandala: verified activities per pillar, 0 where none; no pillar counts as Self-Refinement
        pillars = {p: 0 for p in Pillar.values}
        for r in rows.filter(verified).values("pillar").annotate(n=Count("id")):
            pillars[r["pillar"] or Pillar.SELF] += r["n"]
        badge = member_badge(me)
        goal = event_goal(badge["semester"], s["missions"])
        return Response({
            "jaagoId": me.jaago_id,
            "badge": {**badge, "entrySemester": entry_semester(me.semester)},
            "goal": goal,
            "stats": {
                "hours": float(s["hours"]), "missions": s["missions"], "donations": s["donations"],
                "skills": s["skills"], "pending": s["pending"],
            },
            "pillarCounts": pillars,
            "recent": [contribution_json(c) for c in rows.all()[:10]],
        })


class ContributionsView(MemberView):
    """GET member/contributions/?status=verified|pending|rejected&limit=&offset= : the timeline."""

    def get(self, request):
        qs = self.me.contributions.all()
        status = request.query_params.get("status", "").upper()
        if status in ST.values:
            qs = qs.filter(status=status)
        paginator = Page()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response([contribution_json(c) for c in page])


class LogHoursView(MemberWriteView):
    def post(self, request):
        s = LogHoursIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if too_many_pending(self.me):
            return Response({"error": "You have too many items waiting for verification."}, status=429)
        c = record_activity(
            self.me, d["kind"], title=d["title"], pillar=d["pillar"], hours=d["hours"],
            occurred_on=d["date"],  # source=self, status=PENDING: only an admin can verify it
        )
        return Response(contribution_json(c), status=201)


class GameCompleteIn(serializers.Serializer):
    game = serializers.ChoiceField(choices=GAMES)


class GameCompleteView(MemberWriteView):
    """POST game-complete/ {"game": "quiz"}: 201 the first time today, 200 with counted=false after."""

    def post(self, request):
        s = GameCompleteIn(data=request.data)
        s.is_valid(raise_exception=True)
        result = complete_game(self.me, s.validated_data["game"])
        result["todayGames"] = games_done(self.me)
        return Response(result, status=201 if result["counted"] else 200)


class GameBoardView(MemberView):
    """GET game-board/?run=this-week|last-week"""

    def get(self, request):
        run = request.query_params.get("run", "this-week")
        if run not in RUNS:
            return Response({"error": "run must be this-week or last-week."}, status=400)
        return Response(board_for(self.me, run))


class DonationsView(MemberWriteView):
    def get(self, request):
        qs = Donation.objects.filter(contribution__member=self.me).select_related("contribution").order_by("-id")
        paginator = Page()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response([
            {"id": d.id, "category": d.category, "quantity": d.quantity, "description": d.description,
             "dropPoint": d.drop_point, "status": d.contribution.status.lower(),
             "date": d.contribution.occurred_on.isoformat()}
            for d in page
        ])

    @transaction.atomic
    def post(self, request):
        s = DonationIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if too_many_pending(self.me):
            return Response({"error": "You have too many items waiting for verification."}, status=429)
        title = f"{d['quantity']} × {CATEGORY_LABEL[d['category']]}" + (f" — {d['description']}" if d["description"] else "")
        c = record_activity(self.me, K.DONATION, title=title, source=Contribution.Source.DESK)  # PENDING until the desk checks it
        Donation.objects.create(
            contribution=c, category=d["category"], quantity=d["quantity"],
            description=d["description"], drop_point=d["dropPoint"],
        )
        return Response(contribution_json(c), status=201)
