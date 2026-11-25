"""Explicit fields only, camelCase JSON, text sanitised, everything validated here."""
import re

from django.utils.html import strip_tags
from rest_framework import serializers

from .models import FieldManual, LearningPath, LearningPathItem, QuizQuestion, Riddle, SkillBite

CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
HEX_COLOUR = re.compile(r"^#[0-9a-fA-F]{6}$")
SAFE_URL = re.compile(r"^(/[^\s]*|https?://[^\s]+)$")  # site path or http(s) URL; no javascript: / data:
MAX_ORDER = 100000


def clean_text(value):
    """Plain text only: tags stripped, control characters removed, whitespace tidied."""
    return re.sub(r"\s+", " ", strip_tags(CONTROL_CHARS.sub("", str(value)))).strip()


class Clean(serializers.CharField):
    def to_internal_value(self, data):
        return clean_text(super().to_internal_value(data))

    def run_validation(self, data=serializers.empty):
        value = super().run_validation(data)
        if value == "" and not self.allow_blank:
            raise serializers.ValidationError("This field may not be blank.")
        return value


def clean_list(min_length, max_length, item_max, **kwargs):
    return serializers.ListField(child=Clean(max_length=item_max), min_length=min_length,
                                 max_length=max_length, **kwargs)


def check_options(options, answer, label="answer"):
    if len({o.lower() for o in options}) != len(options):
        raise serializers.ValidationError("Options must be different from each other.")
    if answer >= len(options):
        raise serializers.ValidationError(f"{label} must be the position of one of the options.")


def _admin_common(model_fields):
    return ["id", *model_fields, "isActive", "order"]


class AdminBase(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    isActive = serializers.BooleanField(source="is_active", required=False)
    order = serializers.IntegerField(min_value=0, max_value=MAX_ORDER, required=False)


# ---------------------------------------------------------------- quiz


class QuizAdminSerializer(AdminBase):
    q = Clean(max_length=300)
    options = clean_list(2, 6, 120)
    answer = serializers.IntegerField(min_value=0, max_value=5)
    why = Clean(max_length=500, required=False, allow_blank=True)

    class Meta:
        model = QuizQuestion
        fields = _admin_common(["q", "options", "answer", "why"])

    def validate(self, attrs):
        inst = self.instance
        options = attrs.get("options", inst.options if inst else [])
        answer = attrs.get("answer", inst.answer if inst else 0)
        check_options(options, answer)
        return attrs


class QuizMemberSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = QuizQuestion
        fields = ["id", "q", "options", "answer", "why"]
        read_only_fields = fields


# ---------------------------------------------------------------- riddle


class RiddleAdminSerializer(AdminBase):
    q = Clean(max_length=300)
    answers = serializers.ListField(child=serializers.CharField(max_length=60), min_length=1, max_length=10)
    hint = Clean(max_length=200, required=False, allow_blank=True)
    reveal = Clean(max_length=300, required=False, allow_blank=True)

    class Meta:
        model = Riddle
        fields = _admin_common(["q", "answers", "hint", "reveal"])

    def validate_answers(self, value):
        # Same normalisation the app applies to a guess: lower-case letters and single spaces.
        cleaned = []
        for item in value:
            item = re.sub(r"\s+", " ", re.sub(r"[^a-z\s]", "", clean_text(item).lower())).strip()
            if item and item not in cleaned:
                cleaned.append(item)
        if not cleaned:
            raise serializers.ValidationError("Give at least one accepted answer (letters only).")
        return cleaned


class RiddleMemberSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)

    class Meta:
        model = Riddle
        fields = ["id", "q", "answers", "hint", "reveal"]
        read_only_fields = fields


# ---------------------------------------------------------------- skill bite


class SkillBiteAdminSerializer(AdminBase):
    title = Clean(max_length=120)
    minutes = serializers.IntegerField(min_value=1, max_value=60, required=False)
    pillar = Clean(max_length=60)
    points = clean_list(1, 8, 200)
    checkQuestion = Clean(source="check_question", max_length=200, required=False, allow_blank=True)
    checkOptions = clean_list(0, 6, 120, source="check_options", required=False)
    checkAnswer = serializers.IntegerField(source="check_answer", min_value=0, max_value=5, required=False)

    class Meta:
        model = SkillBite
        fields = _admin_common(["title", "minutes", "pillar", "points", "checkQuestion", "checkOptions", "checkAnswer"])

    def validate(self, attrs):
        inst = self.instance
        get = lambda key, default: attrs.get(key, getattr(inst, key) if inst else default)  # noqa: E731
        question, options, answer = get("check_question", ""), get("check_options", []), get("check_answer", 0)
        if question or options:  # the check is optional, but if present it must be complete
            if not question or len(options) < 2:
                raise serializers.ValidationError("A check needs a question and 2 to 6 options.")
            check_options(options, answer, "checkAnswer")
        return attrs


class SkillBiteMemberSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    check = serializers.SerializerMethodField()

    class Meta:
        model = SkillBite
        fields = ["id", "title", "minutes", "pillar", "points", "check"]
        read_only_fields = fields

    def get_check(self, obj):
        if not obj.check_question:
            return None
        return {"q": obj.check_question, "options": obj.check_options, "answer": obj.check_answer}


# ---------------------------------------------------------------- field manual


class SectionSerializer(serializers.Serializer):
    heading = Clean(max_length=120)
    points = clean_list(1, 10, 300)


class FieldManualAdminSerializer(AdminBase):
    vol = Clean(max_length=30, required=False, allow_blank=True)
    title = Clean(max_length=160)
    spine = serializers.RegexField(HEX_COLOUR, required=False)
    lightSpine = serializers.BooleanField(source="light_spine", required=False)
    cover = serializers.RegexField(SAFE_URL, max_length=500, required=False, allow_blank=True,
                                   error_messages={"invalid": "Use a site path like /images/x.webp or an http(s) URL."})
    pillar = Clean(max_length=60)
    minutes = serializers.IntegerField(min_value=1, max_value=120, required=False)
    sections = serializers.ListField(child=SectionSerializer(), min_length=1, max_length=10)

    class Meta:
        model = FieldManual
        fields = _admin_common(["vol", "title", "spine", "lightSpine", "cover", "pillar", "minutes", "sections"])


class FieldManualMemberSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    lightSpine = serializers.BooleanField(source="light_spine", read_only=True)

    class Meta:
        model = FieldManual
        fields = ["id", "vol", "title", "spine", "lightSpine", "cover", "pillar", "minutes", "sections"]
        read_only_fields = fields


# ---------------------------------------------------------------- learning path


class LessonsField(serializers.Field):
    """Read: [{id, title}] in order. Write: a list of lesson titles."""

    def to_representation(self, items):
        return [{"id": str(i.pk), "title": i.title} for i in items.all()]

    def to_internal_value(self, data):
        if not isinstance(data, list) or not 1 <= len(data) <= 30:
            raise serializers.ValidationError("Give 1 to 30 lessons.")
        return [Clean(max_length=200).run_validation(item) for item in data]


class LearningPathAdminSerializer(AdminBase):
    title = Clean(max_length=160)
    cause = Clean(max_length=60)
    color = serializers.RegexField(HEX_COLOUR, required=False)
    lessons = LessonsField(source="items")

    class Meta:
        model = LearningPath
        fields = _admin_common(["title", "cause", "color", "lessons"])

    def create(self, validated_data):
        titles = validated_data.pop("items")
        path = super().create(validated_data)
        self._set_lessons(path, titles)
        return path

    def update(self, instance, validated_data):
        titles = validated_data.pop("items", None)
        path = super().update(instance, validated_data)
        if titles is not None:
            self._set_lessons(path, titles)
        return path

    @staticmethod
    def _set_lessons(path, titles):
        """Keeps existing lesson rows (and their ids) by position; adds or removes the rest."""
        existing = list(path.items.all())
        for position, title in enumerate(titles):
            if position < len(existing):
                row = existing[position]
                row.title, row.order = title, position
                row.save(update_fields=["title", "order"])
            else:
                LearningPathItem.objects.create(path=path, title=title, order=position)
        for row in existing[len(titles):]:
            row.delete()


class ReorderSerializer(serializers.Serializer):
    lessons = serializers.ListField(child=serializers.IntegerField(), min_length=1, max_length=30)


class LearningPathMemberSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    lessons = LessonsField(source="items", read_only=True)

    class Meta:
        model = LearningPath
        fields = ["id", "title", "cause", "color", "lessons"]
        read_only_fields = fields
