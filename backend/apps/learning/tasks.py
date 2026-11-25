"""Background job for certificates (task 2.8). Safe to run twice: it skips finished ones."""
import logging
import uuid

from celery import shared_task
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from . import cert_deps
from .cert_pdf import build_pdf
from .models import Certificate

logger = logging.getLogger(__name__)


@shared_task
def generate_certificate(certificate_id):
    """REQUESTED/FAILED -> ISSUED (PDF saved under a random name) or FAILED. Retry = run again."""
    with transaction.atomic():
        cert = Certificate.objects.select_for_update().select_related("member").filter(pk=certificate_id).first()
        if cert is None or cert.status not in (Certificate.Status.REQUESTED, Certificate.Status.FAILED):
            return "skipped"
        old_file = cert.pdf.name if cert.pdf else ""
        now = timezone.now()
        try:
            data = build_pdf(cert.holder_name, cert_deps.badge_name_for(cert.badge_level), now.date(), cert.code)
            cert.pdf.save(f"{uuid.uuid4().hex}.pdf", ContentFile(data), save=False)
        except Exception as exc:  # noqa: BLE001 - any failure must leave a FAILED row, not a crash
            logger.error("certificate %s failed: %s", cert.pk, type(exc).__name__)  # no personal data
            cert.status = Certificate.Status.FAILED
            cert.save(update_fields=["status"])
            return "failed"
        cert.status, cert.issued_at = Certificate.Status.ISSUED, now
        cert.save(update_fields=["pdf", "status", "issued_at"])
        cert_deps.log_action(cert.member, "certificate.issue", f"certificate:{cert.pk}")
        if old_file and old_file != cert.pdf.name:  # a reissue replaces the earlier file
            cert.pdf.storage.delete(old_file)
    cert_deps.tell(cert.member, "Certificate ready")
    return "issued"
