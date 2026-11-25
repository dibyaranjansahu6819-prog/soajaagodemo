"""Task 1.2 — the audit trail. Every admin action is recorded: who, what, when, from which IP
(work plan v3 §5). Write rows only through apps.audit.services.log_action().

Rows are append-only: they cannot be edited or deleted through the ORM.
"""
from django.conf import settings
from django.db import models
from django.utils import timezone


class AuditLogImmutableError(Exception):
    """Raised when code tries to change or delete an audit row."""


class AuditLogQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise AuditLogImmutableError("Audit log rows cannot be updated.")

    def delete(self):
        raise AuditLogImmutableError("Audit log rows cannot be deleted.")


class AuditLog(models.Model):
    # SET_NULL + a stored email: the history survives even if the account is later removed.
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    actor_email = models.EmailField(blank=True)
    action = models.CharField(max_length=100)  # e.g. "poster.approve"
    target = models.CharField(max_length=255, blank=True)  # e.g. "posters.posterrequest:42"
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    extra = models.JSONField(default=dict, blank=True)  # e.g. {"voucherContacted": true}; secrets are scrubbed
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    objects = AuditLogQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["created_at"]),
            models.Index(fields=["actor", "-created_at"]),
            models.Index(fields=["action", "-created_at"]),
            models.Index(fields=["target", "-created_at"]),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise AuditLogImmutableError("Audit log rows cannot be edited.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise AuditLogImmutableError("Audit log rows cannot be deleted.")

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.actor_email or 'system'} {self.action} {self.target}"
