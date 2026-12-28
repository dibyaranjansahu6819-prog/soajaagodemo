"""
Learning content (task 2.7). Content only: no member progress, streaks or scoring (Person 3).

Field names follow the frontend: QuizQuestion/Riddle -> memberGames.ts, SkillBite/LearningPath
-> memberImpact.ts, FieldManual -> fieldManuals.ts. `is_active` hides an item from members;
`order` is the display order (lowest first). JSON columns default to an empty list.
"""
from django.db import models


class Item(models.Model):
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["order", "id"]


class QuizQuestion(Item):
    q = models.CharField(max_length=300)
    options = models.JSONField(default=list)  # 2 to 6 strings
    answer = models.PositiveSmallIntegerField(default=0)  # index into options
    why = models.CharField(max_length=500, blank=True, default="")

    class Meta(Item.Meta):
        indexes = [models.Index(fields=["is_active", "order"])]


class Riddle(Item):
    q = models.CharField(max_length=300)
    answers = models.JSONField(default=list)  # accepted answers, lower-case
    hint = models.CharField(max_length=200, blank=True, default="")
    reveal = models.CharField(max_length=300, blank=True, default="")

    class Meta(Item.Meta):
        indexes = [models.Index(fields=["is_active", "order"])]


class SkillBite(Item):
    title = models.CharField(max_length=120)
    minutes = models.PositiveSmallIntegerField(default=3)
    pillar = models.CharField(max_length=60)
    points = models.JSONField(default=list)  # the short steps
    # The one-question check at the end (hard-coded per bite in the frontend today).
    check_question = models.CharField(max_length=200, blank=True, default="")
    check_options = models.JSONField(default=list)
    check_answer = models.PositiveSmallIntegerField(default=0)

    class Meta(Item.Meta):
        indexes = [models.Index(fields=["is_active", "order"]), models.Index(fields=["pillar"])]


class FieldManual(Item):
    vol = models.CharField(max_length=30, blank=True, default="")
    title = models.CharField(max_length=160)
    spine = models.CharField(max_length=7, default="#334155")  # hex colour
    light_spine = models.BooleanField(default=False)
    cover = models.CharField(max_length=500, blank=True, default="")  # image path or URL
    pillar = models.CharField(max_length=60)
    minutes = models.PositiveSmallIntegerField(default=4)
    sections = models.JSONField(default=list)  # [{"heading": str, "points": [str]}]

    class Meta(Item.Meta):
        indexes = [models.Index(fields=["is_active", "order"]), models.Index(fields=["pillar"])]


class LearningPath(Item):
    title = models.CharField(max_length=160)
    cause = models.CharField(max_length=60)
    color = models.CharField(max_length=7, default="#2563eb")

    class Meta(Item.Meta):
        indexes = [models.Index(fields=["is_active", "order"])]


class LearningPathItem(models.Model):
    """One lesson of a path. Its id is stable, so progress can be kept by id (not by position)."""
    path = models.ForeignKey(LearningPath, on_delete=models.CASCADE, related_name="items")
    title = models.CharField(max_length=200)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]
        indexes = [models.Index(fields=["path", "order"])]


# ---------------------------------------------------------------- certificates (task 2.8)

import secrets  # noqa: E402

from django.conf import settings  # noqa: E402
from django.core.files.storage import FileSystemStorage, default_storage  # noqa: E402
from django.core.validators import MaxValueValidator, MinValueValidator  # noqa: E402

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no look-alike characters
CODE_LENGTH = 16


def make_code():
    """Random and unguessable (secrets module), never sequential: 32^16 possibilities."""
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


def private_storage():
    """Object storage if the project has configured it; otherwise a folder that is NOT under
    MEDIA_ROOT and never served by URL. Downloads always go through an authenticated view."""
    from django.core.files.storage import storages
    if "private" in settings.STORAGES:
        return storages["private"]
    if not isinstance(default_storage, FileSystemStorage):
        raise RuntimeError("Private storage must be configured for certificates.")
    root = getattr(settings, "CERTIFICATE_STORAGE_ROOT", settings.BASE_DIR / "private_media")
    return FileSystemStorage(location=root)


class Certificate(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "REQUESTED"
        ISSUED = "ISSUED"
        FAILED = "FAILED"
        REVOKED = "REVOKED"  # set by the main admin; verifies as invalid

    member = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    badge_level = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(8)])
    code = models.CharField(max_length=32, unique=True, default=make_code, editable=False)
    holder_name = models.CharField(max_length=120, blank=True, default="")  # copied from the member when requested
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.REQUESTED)
    pdf = models.FileField(upload_to="certificates/", storage=private_storage, null=True, blank=True)
    requested_at = models.DateTimeField(auto_now_add=True)
    issued_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-requested_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["member", "badge_level"], name="uniq_member_badge")]
        indexes = [models.Index(fields=["member", "status"])]
