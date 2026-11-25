"""
Learning content API (task 2.7).

Member reads, /api/v1/learning/ (IsMember, cached 60 s, same content for everyone):
  skill-bites/ manuals/ paths/ (+ <id>/), today/
Admin CRUD, /api/v1/admin/learning/ (IsMainAdmin or IsEventAdmin): quiz-questions, riddles, skill-bites,
  manuals, paths (+ paths/<id>/reorder/). Every write is audited and clears the matching cache.

Default-deny: anonymous -> 401, any other role -> 403. Errors are {"error": "message"}.
Correct answers ARE sent to members: the frontend marks quiz, riddle and skill-bite checks
itself. Scoring and progress are Person 3's (3.4, 3.12) and are not built here.
"""
from django.core.cache import cache
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import exceptions, status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import JSONParser
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle
from rest_framework.views import APIView, exception_handler

from . import serializers as ser
from .cache_utils import TTL, invalidate, make_key
from .deps import IsEventAdmin, IsMainAdmin, IsMember, log_action
from .models import FieldManual, LearningPath, QuizQuestion, Riddle, SkillBite

MAX_ROWS = 100
QUIZ_PER_DAY = 5
BANK_LIMIT = 1000  # most rows read when choosing today's pick


def _first_message(data, prefix=""):
    if isinstance(data, dict):
        for key, value in data.items():
            return _first_message(value, "" if key in ("detail", "non_field_errors") else str(key))
        return "Request failed."
    if isinstance(data, list):
        return _first_message(data[0], prefix) if data else "Request failed."
    return f"{prefix}: {data}" if prefix else str(data)


def learning_exception_handler(exc, context):
    """{"error": "message"} for every error; status codes and headers are kept."""
    response = exception_handler(exc, context)
    if response is not None:
        response.data = {"error": _first_message(response.data)}
    return response


class LearningThrottle(UserRateThrottle):
    scope = "learning"
    rate = "120/min"


class DeniedThrottle(SimpleRateThrottle):
    """Counts refused attempts per IP so the endpoints can't be probed."""
    scope = "learning_denied"
    rate = "30/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class Pagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "pageSize"
    max_page_size = MAX_ROWS


class Secured:
    throttle_classes = [LearningThrottle]
    renderer_classes = [JSONRenderer]
    parser_classes = [JSONParser]  # camelCase bodies are read as written; the project default would rewrite the keys

    def get_exception_handler(self):
        return learning_exception_handler

    def permission_denied(self, request, message=None, code=None):
        throttle = DeniedThrottle()
        if not throttle.allow_request(request, self):
            raise exceptions.Throttled(wait=throttle.wait())
        super().permission_denied(request, message=message, code=code)


# ---------------------------------------------------------------- member reads (cached)


class MemberRead(Secured, APIView):
    permission_classes = [IsMember]
    group = ""  # cache group, cleared by the matching admin writes

    def key_parts(self, request, kwargs):
        return ()

    def build(self, request, **kwargs):
        raise NotImplementedError

    def get(self, request, **kwargs):
        # Auth and permission checks have already run; the body is identical for every member.
        key = make_key(self.group, self.__class__.__name__, request.get_host(), *self.key_parts(request, kwargs))
        data = cache.get(key)
        if data is None:
            data = self.build(request, **kwargs)
            cache.set(key, data, TTL)
        return Response(data)


class MemberList(MemberRead):
    model = None
    serializer_class = None

    def key_parts(self, request, kwargs):
        return (request.query_params.get("page", "")[:10], request.query_params.get("pageSize", "")[:10])

    def build(self, request, **kwargs):
        paginator = Pagination()
        page = paginator.paginate_queryset(self.queryset(), request, view=self)
        return paginator.get_paginated_response(self.serializer_class(page, many=True).data).data

    def queryset(self):
        return self.model.objects.filter(is_active=True)


class MemberDetail(MemberList):
    def key_parts(self, request, kwargs):
        return (kwargs["pk"],)

    def build(self, request, pk):
        return self.serializer_class(get_object_or_404(self.queryset(), pk=pk)).data


class SkillBiteList(MemberList):
    group, model, serializer_class = "bites", SkillBite, ser.SkillBiteMemberSerializer


class SkillBiteDetail(MemberDetail):
    group, model, serializer_class = "bites", SkillBite, ser.SkillBiteMemberSerializer


class ManualList(MemberList):
    group, model, serializer_class = "manuals", FieldManual, ser.FieldManualMemberSerializer


class ManualDetail(MemberDetail):
    group, model, serializer_class = "manuals", FieldManual, ser.FieldManualMemberSerializer


class PathList(MemberList):
    group, model, serializer_class = "paths", LearningPath, ser.LearningPathMemberSerializer

    def queryset(self):
        return super().queryset().prefetch_related("items")


class PathDetail(MemberDetail):
    group, model, serializer_class = "paths", LearningPath, ser.LearningPathMemberSerializer

    def queryset(self):
        return super().queryset().prefetch_related("items")


class TodayView(MemberRead):
    """Today's quiz (5 questions) and riddle. The same for every member on the same calendar
    day in the project's time zone, and deterministic: the active bank, in display order, is
    walked by the date, so nothing is random per request."""
    group = "today"

    def key_parts(self, request, kwargs):
        return (timezone.localdate().isoformat(),)

    def build(self, request):
        day = timezone.localdate()
        n = day.toordinal()
        bank = list(QuizQuestion.objects.filter(is_active=True)[:BANK_LIMIT])
        if len(bank) > QUIZ_PER_DAY:
            start = (n * QUIZ_PER_DAY) % len(bank)
            bank = [bank[(start + i) % len(bank)] for i in range(QUIZ_PER_DAY)]
        riddles = list(Riddle.objects.filter(is_active=True)[:BANK_LIMIT])
        return {
            "date": day.isoformat(),
            "quiz": ser.QuizMemberSerializer(bank, many=True).data,
            "riddle": ser.RiddleMemberSerializer(riddles[n % len(riddles)]).data if riddles else None,
        }


# ---------------------------------------------------------------- admin CRUD


class AdminCRUD(Secured, viewsets.ModelViewSet):
    # the main admin and the event team (local admin, team "events") edit Learn & Act content; every write is audited
    permission_classes = [IsMainAdmin | IsEventAdmin]
    pagination_class = Pagination
    audit_name = ""
    cache_group = ""

    # Every write runs in one transaction with its audit row and clears the matching cache.
    def perform_create(self, serializer):
        with transaction.atomic():
            obj = serializer.save()
            log_action(self.request.user, f"{self.audit_name}.create", f"{self.audit_name}:{obj.pk}")
            invalidate(self.cache_group)

    def perform_update(self, serializer):
        with transaction.atomic():
            obj = serializer.save()
            log_action(self.request.user, f"{self.audit_name}.update", f"{self.audit_name}:{obj.pk}")
            invalidate(self.cache_group)

    def perform_destroy(self, instance):
        with transaction.atomic():
            pk = instance.pk
            instance.delete()
            log_action(self.request.user, f"{self.audit_name}.delete", f"{self.audit_name}:{pk}")
            invalidate(self.cache_group)


class QuizViewSet(AdminCRUD):
    queryset = QuizQuestion.objects.all()
    serializer_class = ser.QuizAdminSerializer
    audit_name, cache_group = "quiz", "today"


class RiddleViewSet(AdminCRUD):
    queryset = Riddle.objects.all()
    serializer_class = ser.RiddleAdminSerializer
    audit_name, cache_group = "riddle", "today"


class SkillBiteViewSet(AdminCRUD):
    queryset = SkillBite.objects.all()
    serializer_class = ser.SkillBiteAdminSerializer
    audit_name, cache_group = "skill_bite", "bites"


class ManualViewSet(AdminCRUD):
    queryset = FieldManual.objects.all()
    serializer_class = ser.FieldManualAdminSerializer
    audit_name, cache_group = "manual", "manuals"


class PathViewSet(AdminCRUD):
    queryset = LearningPath.objects.prefetch_related("items")
    serializer_class = ser.LearningPathAdminSerializer
    audit_name, cache_group = "path", "paths"

    @action(detail=True, methods=["post"])
    def reorder(self, request, pk=None):
        """Body: {"lessons": [lesson ids in the new order]} - must list every lesson once."""
        form = ser.ReorderSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        wanted = form.validated_data["lessons"]
        with transaction.atomic():
            path = get_object_or_404(LearningPath.objects.select_for_update(), pk=pk)
            rows = {row.pk: row for row in path.items.all()}
            if sorted(wanted) != sorted(rows):
                raise exceptions.ValidationError("lessons must list every lesson of this path exactly once.")
            for position, lesson_id in enumerate(wanted):
                row = rows[lesson_id]
                row.order = position
                row.save(update_fields=["order"])
            log_action(request.user, "path.reorder", f"path:{path.pk}")
            invalidate("paths")
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data, status=status.HTTP_200_OK)
