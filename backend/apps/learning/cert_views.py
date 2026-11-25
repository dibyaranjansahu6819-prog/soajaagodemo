"""
Certificates API (task 2.8).

Member (IsMember, own certificates only): POST certificates/request/, GET certificates/,
  GET certificates/<id>/, GET certificates/<id>/download/ (authenticated; the file is never public).
Public: GET public/certificates/verify/<code>/ (no login, strict per-IP throttle).
Main admin (IsMainAdmin): GET admin/certificates/, POST admin/certificates/<id>/revoke|reissue/.
Errors are {"error": "message"}; the public verify answers {"valid": false} for every bad code.
"""
import hashlib
import re

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import exceptions, status
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle
from rest_framework.views import APIView

from . import cert_deps
from .cert_serializers import AdminCertificateSerializer, CertificateSerializer, RequestSerializer
from .models import CODE_ALPHABET, CODE_LENGTH, Certificate
from .serializers import clean_text
from .views import MAX_ROWS, Pagination, Secured, learning_exception_handler

Status = Certificate.Status
CODE_RE = re.compile(rf"^[{CODE_ALPHABET}]{{{CODE_LENGTH}}}$")
UNAVAILABLE = {"error": "Certificates are not available yet. Please try again later."}


class CertificateThrottle(UserRateThrottle):
    scope = "certificates"
    rate = "60/min"


class RequestThrottle(UserRateThrottle):
    scope = "certificate_request"
    rate = "5/min"


class VerifyThrottle(SimpleRateThrottle):
    """Strict, per IP, so codes can't be guessed."""
    scope = "certificate_verify"
    rate = "20/min"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def start_job(certificate):
    """Queue the PDF job. Never waits for the PDF. On a queue failure the row becomes FAILED
    (so a retry is allowed) and False is returned."""
    try:
        cert_deps.enqueue(certificate.pk)
        return True
    except Exception:  # noqa: BLE001 - broker down etc.
        Certificate.objects.filter(pk=certificate.pk).update(status=Status.FAILED)
        return False


# ---------------------------------------------------------------- member


class MemberView(Secured, APIView):
    permission_classes = [cert_deps.IsMember]
    throttle_classes = [CertificateThrottle]
    parser_classes = [JSONParser]

    def mine(self):
        return Certificate.objects.filter(member=self.request.user)


class RequestView(MemberView):
    throttle_classes = [CertificateThrottle, RequestThrottle]

    def post(self, request):
        form = RequestSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        level, user = form.validated_data["badgeLevel"], request.user
        cert = self.mine().filter(badge_level=level).first()

        if cert is not None and cert.status != Status.FAILED:  # repeat request: idempotent
            return Response(CertificateSerializer(cert).data)

        if cert is None:  # the badge is checked against server data, never the client
            try:
                reached = cert_deps.current_badge_level(user)
            except cert_deps.NotReady:
                return Response(UNAVAILABLE, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            if reached < level:
                return Response({"error": "You have not reached this badge yet."}, status=status.HTTP_403_FORBIDDEN)
            try:
                with transaction.atomic():
                    cert = Certificate.objects.create(
                        member=user, badge_level=level, holder_name=clean_text(cert_deps.display_name_for(user))[:120])
                    cert_deps.log_action(user, "certificate.request", f"certificate:{cert.pk}")
            except IntegrityError:  # two requests at once: the other one won
                return Response(CertificateSerializer(self.mine().get(badge_level=level)).data)
        else:  # FAILED earlier: safe retry
            if not cert_deps.celery_ready():
                return Response(UNAVAILABLE, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            Certificate.objects.filter(pk=cert.pk, status=Status.FAILED).update(status=Status.REQUESTED)
            cert.refresh_from_db()
            cert_deps.log_action(user, "certificate.retry", f"certificate:{cert.pk}")

        cert_deps.tell(user, "Certificate requested")
        if not start_job(cert):
            return Response({"error": "Could not start certificate generation. Please try again."},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        cert.refresh_from_db()
        return Response(CertificateSerializer(cert).data, status=status.HTTP_202_ACCEPTED)


class CertificateList(MemberView):
    def get(self, request):
        paginator = Pagination()
        page = paginator.paginate_queryset(self.mine(), request, view=self)
        return paginator.get_paginated_response(CertificateSerializer(page, many=True).data)


class CertificateDetail(MemberView):
    def get(self, request, pk):
        return Response(CertificateSerializer(get_object_or_404(self.mine(), pk=pk)).data)


class CertificateDownload(MemberView):
    def get(self, request, pk):
        cert = get_object_or_404(self.mine(), pk=pk)
        if cert.status != Status.ISSUED or not cert.pdf:
            return Response({"error": "This certificate is not available for download."}, status=status.HTTP_409_CONFLICT)
        response = FileResponse(cert.pdf.open("rb"), as_attachment=True, content_type="application/pdf",
                                filename=f"JAAGO-certificate-{cert.badge_level}.pdf")
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


# ---------------------------------------------------------------- public verify


class VerifyView(APIView):
    """Anyone with a code can check it. Only the name, badge and issue date are returned, and
    every failure (unknown, malformed, empty, revoked, not issued) has the same answer."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [VerifyThrottle]
    renderer_classes = [JSONRenderer]

    def get_exception_handler(self):
        return learning_exception_handler

    @staticmethod
    def lookup(code):
        code = code.strip().upper()
        if not CODE_RE.match(code):
            return None  # malformed: no database work at all
        miss_key = "cert:miss:" + hashlib.sha1(code.encode()).hexdigest()
        if cache.get(miss_key):
            return None
        row = Certificate.objects.filter(code=code).values("status", "holder_name", "badge_level", "issued_at").first()
        if row is None:
            cache.set(miss_key, 1, 60)  # unknown codes are remembered briefly; revoked ones are not
            return None
        return row if row["status"] == Status.ISSUED else None

    def get(self, request, code=""):
        row = self.lookup(code)
        if row is None:
            response = Response({"valid": False}, status=status.HTTP_404_NOT_FOUND)
        else:
            response = Response({
                "valid": True,
                "name": row["holder_name"],
                "badge": cert_deps.badge_name_for(row["badge_level"]),
                "issuedAt": row["issued_at"].date().isoformat() if row["issued_at"] else None,
            })
        response["Cache-Control"] = "public, max-age=60"
        response["X-Content-Type-Options"] = "nosniff"
        return response


# ---------------------------------------------------------------- main admin


class AdminView(Secured, APIView):
    permission_classes = [cert_deps.IsMainAdmin]
    throttle_classes = [CertificateThrottle]


class AdminList(AdminView):
    def get(self, request):
        queryset = Certificate.objects.all()
        wanted = request.query_params.get("status")
        if wanted:
            if wanted.upper() not in Status.values:
                raise exceptions.ValidationError("status must be REQUESTED, ISSUED, FAILED or REVOKED.")
            queryset = queryset.filter(status=wanted.upper())
        paginator = Pagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        return paginator.get_paginated_response(AdminCertificateSerializer(page, many=True).data)


class AdminRevoke(AdminView):
    def post(self, request, pk):
        with transaction.atomic():
            cert = get_object_or_404(Certificate.objects.select_for_update(), pk=pk)
            if cert.status == Status.REVOKED:
                return Response({"error": "This certificate is already revoked."}, status=status.HTTP_409_CONFLICT)
            cert.status = Status.REVOKED
            cert.save(update_fields=["status"])
            cert_deps.log_action(request.user, "certificate.revoke", f"certificate:{cert.pk}")
        return Response(AdminCertificateSerializer(cert).data)


class AdminReissue(AdminView):
    """Builds a fresh PDF for the same code (also lifts a revoke)."""

    def post(self, request, pk):
        if not cert_deps.celery_ready():
            return Response(UNAVAILABLE, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        with transaction.atomic():
            cert = get_object_or_404(Certificate.objects.select_for_update(), pk=pk)
            if cert.status == Status.REQUESTED:
                return Response({"error": "This certificate is already being generated."}, status=status.HTTP_409_CONFLICT)
            cert.status = Status.REQUESTED
            cert.save(update_fields=["status"])
            cert_deps.log_action(request.user, "certificate.reissue", f"certificate:{cert.pk}")
        if not start_job(cert):
            return Response({"error": "Could not start certificate generation. Please try again."},
                            status=status.HTTP_503_SERVICE_UNAVAILABLE)
        cert.refresh_from_db()
        return Response(AdminCertificateSerializer(cert).data, status=status.HTTP_202_ACCEPTED)
