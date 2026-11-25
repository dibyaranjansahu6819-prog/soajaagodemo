"""Task 1.9 serializers. Every field is explicit.

Writable by a client:
  VouchSerializer          jaagoId, regNo, note
  FoundingSeedSerializer   jaagoIds, note (optional)
Never writable: who vouched (always the caller), when, the member's trust state. Unknown keys are ignored.
The registration number is accepted on input only; no response ever contains it.
"""
import re

from rest_framework import serializers

from .models import JAAGO_ID_PATTERN, NOTE_MAX, REG_NO_MAX, REG_NO_PATTERN
from .trust import MAX_SEED_BATCH, normalise_jaago_id, voucher_label


def _jaago_id(value):
    value = normalise_jaago_id(value)
    if not re.match(JAAGO_ID_PATTERN, value):
        raise serializers.ValidationError("Enter a valid JAAGO ID, like JG-2026-0042.")
    return value


class VouchSerializer(serializers.Serializer):
    jaago_id = serializers.CharField(max_length=20)
    reg_no = serializers.CharField(max_length=REG_NO_MAX, trim_whitespace=True)
    note = serializers.CharField(max_length=NOTE_MAX, trim_whitespace=True)

    def validate_jaago_id(self, value):
        return _jaago_id(value)

    def validate_reg_no(self, value):
        value = value.upper()
        if not re.match(REG_NO_PATTERN, value):
            raise serializers.ValidationError("Registration number can use letters and numbers only.")
        return value


class FoundingSeedSerializer(serializers.Serializer):
    jaago_ids = serializers.ListField(
        child=serializers.CharField(max_length=20), min_length=1, max_length=MAX_SEED_BATCH, allow_empty=False
    )
    note = serializers.CharField(max_length=NOTE_MAX, required=False, allow_blank=True, default="")


class TrustRecordSerializer(serializers.Serializer):
    """Read-only row for the main admin: who is trusted, who vouched, why, when."""

    id = serializers.IntegerField(read_only=True)
    member_id = serializers.IntegerField(read_only=True)
    jaago_id = serializers.CharField(source="member.jaago_id", read_only=True)
    name = serializers.CharField(source="member.name", read_only=True)
    vouched_by = serializers.SerializerMethodField()
    note = serializers.CharField(read_only=True)
    at = serializers.DateTimeField(source="created_at", read_only=True)

    def get_vouched_by(self, record):
        voucher = record.vouched_by
        profile = getattr(voucher, "member_profile", None)
        return {
            "type": "main_admin" if voucher.role == "main_admin" else "member",
            "name": voucher_label(voucher),
            "jaagoId": profile.jaago_id if profile else None,
        }
