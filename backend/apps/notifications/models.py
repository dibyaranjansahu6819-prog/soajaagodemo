"""Task 1.11 — member notifications (work plan v3 §6): a title and a body shown to one member as a toast.

Generic messages: there is no notification "type". Rows are created only through
apps.notifications.services.notify(); members can list their own and mark them read.
"""
from django.db import models
from django.utils import timezone

TITLE_MAX = 120
BODY_MAX = 500


class Notification(models.Model):
    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=TITLE_MAX)
    body = models.CharField(max_length=BODY_MAX)
    created_at = models.DateTimeField(default=timezone.now, editable=False)  # set by the server
    read_at = models.DateTimeField(null=True, blank=True)  # null = unread

    class Meta:
        indexes = [
            # A member's newest-first list: WHERE member = ? ORDER BY id DESC.
            models.Index(fields=["member", "-id"], name="notif_member_newest_idx"),
            # The unread filter and the unread count: WHERE member = ? AND read_at IS NULL ORDER BY id DESC.
            models.Index(fields=["member", "read_at", "-id"], name="notif_member_unread_idx"),
        ]

    def __str__(self):
        return f"notification:{self.pk} for {self.member_id}"
