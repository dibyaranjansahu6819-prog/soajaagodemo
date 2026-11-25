from rest_framework import serializers

from . import cert_deps
from .models import Certificate


class RequestSerializer(serializers.Serializer):
    badgeLevel = serializers.IntegerField(min_value=1, max_value=8)


class CertificateSerializer(serializers.ModelSerializer):
    """Everything is read-only: a client can never set the code, status or badge level."""
    id = serializers.CharField(read_only=True)
    badgeLevel = serializers.IntegerField(source="badge_level", read_only=True)
    badgeName = serializers.SerializerMethodField()
    holderName = serializers.CharField(source="holder_name", read_only=True)
    requestedAt = serializers.DateTimeField(source="requested_at", read_only=True)
    issuedAt = serializers.DateTimeField(source="issued_at", read_only=True)

    class Meta:
        model = Certificate
        fields = ["id", "badgeLevel", "badgeName", "holderName", "code", "status", "requestedAt", "issuedAt"]
        read_only_fields = fields

    def get_badgeName(self, obj):
        return cert_deps.badge_name_for(obj.badge_level)


class AdminCertificateSerializer(CertificateSerializer):
    memberId = serializers.IntegerField(source="member_id", read_only=True)

    class Meta(CertificateSerializer.Meta):
        fields = CertificateSerializer.Meta.fields + ["memberId"]
        read_only_fields = fields
