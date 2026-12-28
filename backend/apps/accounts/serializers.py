"""Task 1.3 / 1.4 serializers. Every field is listed explicitly (no `__all__`, ever).

Who can write what:
  GoogleLoginSerializer          idToken, captchaToken  -- nothing else is read from the client
  OnboardingSerializer           type, name, age, profession, mobile, college, branch, semester, regNo, captchaToken
  MemberProfileUpdateSerializer  name, age, profession, regNo, semester, mobile, college, branch, area, skills
  AvatarUploadSerializer         avatar (an image file; validated by its content)
  MemberProfileSerializer        READ ONLY (the private view: owner and admins)
Never writable by a client: user, jaagoId, joinedAt, role, team, isActive. (regNo is changeable only through
MemberProfileUpdateSerializer: letters and digits, unique, and the change is audited.)
Unknown keys in a request body are ignored, not applied.
"""
import re

from django.conf import settings
from rest_framework import serializers

from .api_errors import RegNoAlreadyRegistered
from .avatars import AvatarError, normalise_avatar
from .models import (
    AGE_MAX,
    AGE_MIN,
    MOBILE_PATTERN,
    REG_NO_MAX,
    REG_NO_PATTERN,
    SKILL_MAX_LENGTH,
    SKILLS_MAX_ITEMS,
    MemberProfile,
    MemberType,
)
from .services import normalise_mobile

_MOBILE_RE = re.compile(MOBILE_PATTERN)
_REG_NO_RE = re.compile(REG_NO_PATTERN)


class GoogleLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField(max_length=4096, trim_whitespace=True)
    captcha_token = serializers.CharField(max_length=4096, required=False, allow_blank=True, default="")


class OnboardingSerializer(serializers.Serializer):
    """Task 1.6: POST member/onboarding/. The ONLY fields a client may send; anything else
    (role, team, status, jaagoId, joinedAt, email, ...) is ignored, never applied.

    Rules: type student|local|volunteer; name 2-120 chars; age 13-100; profession required;
    mobile 10-15 digits (spaces/dashes allowed); semester 1-8; regNo exactly 10 ASCII digits
    (uniqueness is enforced when the profile is created); students must give college and branch.
    """

    type = serializers.ChoiceField(choices=MemberType.choices)
    name = serializers.CharField(max_length=120, trim_whitespace=True)
    age = serializers.IntegerField(min_value=AGE_MIN, max_value=AGE_MAX)
    profession = serializers.CharField(max_length=100, trim_whitespace=True)
    mobile = serializers.CharField(max_length=32)  # normalised below, then pattern-checked
    college = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    branch = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    semester = serializers.IntegerField(min_value=1, max_value=8)
    reg_no = serializers.CharField(max_length=REG_NO_MAX, trim_whitespace=True)
    captcha_token = serializers.CharField(max_length=4096, required=False, allow_blank=True, default="")

    def validate_name(self, value):
        if len(value) < 2:
            raise serializers.ValidationError("Enter your full name.")
        return value

    def validate_mobile(self, value):
        value = normalise_mobile(value)
        if not _MOBILE_RE.match(value):
            raise serializers.ValidationError("Enter a valid mobile number (10 to 15 digits).")
        return value

    def validate_reg_no(self, value):
        value = value.upper()  # stored in upper case, so 22bce001 and 22BCE001 are the same number
        if not _REG_NO_RE.match(value):
            raise serializers.ValidationError("Registration number can use letters and numbers only.")
        return value

    def validate(self, attrs):
        if attrs["type"] == MemberType.STUDENT:
            for field in ("college", "branch"):
                if not attrs[field].strip():
                    raise serializers.ValidationError({field: ["This field is required for students."]})
        return attrs


class MemberProfileSerializer(serializers.ModelSerializer):
    """The full profile including regNo and mobile. Only ever returned to the owner or the main admin
    (see views.py / services.can_view_private_profile). Read only."""

    email = serializers.EmailField(source="user.email", read_only=True)
    avatar = serializers.SerializerMethodField()
    type = serializers.CharField(source="member_type", read_only=True)

    class Meta:
        model = MemberProfile
        fields = [
            "id", "jaago_id", "name", "email", "semester", "joined_at",
            "reg_no", "mobile", "avatar", "college", "branch", "area", "skills",
            "type", "age", "profession",
        ]
        read_only_fields = fields

    def get_avatar(self, profile):
        from config.storage import available_file_url

        url = available_file_url(profile.avatar)
        if not url:
            return None
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url


class MemberProfileUpdateSerializer(serializers.ModelSerializer):
    name = serializers.CharField(max_length=120)
    age = serializers.IntegerField(min_value=AGE_MIN, max_value=AGE_MAX)
    profession = serializers.CharField(max_length=100, trim_whitespace=True)
    reg_no = serializers.CharField(max_length=REG_NO_MAX, trim_whitespace=True)
    mobile = serializers.CharField(max_length=32)  # normalised below, then pattern-checked
    college = serializers.CharField(max_length=150, allow_blank=True)
    branch = serializers.CharField(max_length=100, allow_blank=True)
    area = serializers.CharField(max_length=100, allow_blank=True)
    skills = serializers.ListField(
        child=serializers.CharField(max_length=SKILL_MAX_LENGTH, allow_blank=False),
        max_length=SKILLS_MAX_ITEMS,
        allow_empty=True,
    )

    class Meta:
        model = MemberProfile
        fields = ["name", "age", "profession", "reg_no", "semester", "mobile", "college", "branch", "area", "skills"]
        # semester: 1-8 comes from the model's validators.

    def validate_mobile(self, value):
        value = normalise_mobile(value)
        if not _MOBILE_RE.match(value):
            raise serializers.ValidationError("Enter a valid mobile number (10 to 15 digits).")
        return value

    def validate_reg_no(self, value):
        value = value.upper()  # same rule as onboarding: stored in upper case, letters and digits only
        if not _REG_NO_RE.match(value):
            raise serializers.ValidationError("Registration number can use letters and numbers only.")
        if MemberProfile.objects.filter(reg_no=value).exclude(pk=self.instance.pk).exists():
            raise RegNoAlreadyRegistered()  # 409, the same answer onboarding gives
        return value

    def validate_skills(self, value):
        seen, cleaned = set(), []
        for item in value:
            item = item.strip()
            if not item:
                raise serializers.ValidationError("Each skill must be non-empty text.")
            if item.lower() not in seen:
                seen.add(item.lower())
                cleaned.append(item)
        return cleaned


class AvatarUploadSerializer(serializers.Serializer):
    avatar = serializers.FileField(max_length=255, allow_empty_file=True)  # emptiness is judged below

    def validate_avatar(self, upload):
        limit = settings.AVATAR_MAX_UPLOAD_BYTES
        if upload.size is not None and upload.size > limit:
            raise serializers.ValidationError(f"The image is too large. The limit is {limit // (1024 * 1024)} MB.")
        upload.seek(0)
        data = upload.read(limit + 1)  # never read more than the limit
        try:
            return normalise_avatar(data, limit)  # real-content check; returns sanitised JPEG bytes
        except AvatarError as exc:
            raise serializers.ValidationError(str(exc)) from None
