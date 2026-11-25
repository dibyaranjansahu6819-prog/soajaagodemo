"""JSON shapes for the member dashboard (camelCase, matching src/member/memberImpact.ts)."""
from decimal import Decimal

from rest_framework import serializers

from .models import Contribution, Donation, Pillar

# Mirrors DROP_POINTS in the frontend. Person 2 may move these into admin-managed content later.
DROP_POINTS = [
    "SOA ITER campus — JAAGO desk",
    "Khandagiri community centre",
    "Request a pick-up (Bhubaneswar)",
]

CATEGORY_LABEL = {
    "books": "Books", "clothes": "Clothes", "stationery": "Stationery",
    "toys": "Toys", "plants": "Plants", "other": "Other useful items",
}

SOURCE_LABEL = {
    Contribution.Source.QR_SCAN: "Local admin · QR scan",
    Contribution.Source.MANUAL: "Local admin · desk",
    Contribution.Source.DESK: "Donation desk",
    Contribution.Source.PLEDGE: "Pledge proof",
    Contribution.Source.ADMIN: "JAAGO admin",
    Contribution.Source.SELF_REPORT: "Coordinator",
}


def contribution_json(c: Contribution) -> dict:
    """One row of the contribution timeline (the frontend's `Contribution` type)."""
    out = {
        "id": c.id, "type": c.kind, "title": c.title, "date": c.occurred_on.isoformat(),
        "hours": float(c.hours), "status": c.status.lower(), "pillar": c.pillar or None,
    }
    if c.status == Contribution.Status.VERIFIED:
        out["verifiedBy"] = SOURCE_LABEL.get(c.source, "Coordinator")
    return out


class LogHoursIn(serializers.Serializer):
    """Hours a member did outside a scanned event. Always starts PENDING."""

    title = serializers.CharField(max_length=200, trim_whitespace=True)
    kind = serializers.ChoiceField(choices=[Contribution.Kind.MISSION, Contribution.Kind.SKILL], default="mission")
    pillar = serializers.ChoiceField(choices=Pillar.values, required=False, allow_blank=True, default="")
    hours = serializers.DecimalField(max_digits=3, decimal_places=1, min_value=Decimal("0.5"), max_value=Decimal("24"))
    date = serializers.DateField()

    def validate_date(self, value):
        from datetime import date, timedelta

        if value > date.today():
            raise serializers.ValidationError("Date cannot be in the future.")
        if value < date.today() - timedelta(days=365):
            raise serializers.ValidationError("Date is more than a year old.")
        return value


class DonationIn(serializers.Serializer):
    category = serializers.ChoiceField(choices=Donation.Category.values)
    quantity = serializers.IntegerField(min_value=1, max_value=500)
    dropPoint = serializers.ChoiceField(choices=DROP_POINTS)
    description = serializers.CharField(max_length=80, required=False, allow_blank=True, trim_whitespace=True, default="")
