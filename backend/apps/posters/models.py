from django.conf import settings
from django.db import models


class PosterRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING"
        APPROVED = "APPROVED"
        REJECTED = "REJECTED"

    image = models.ImageField(upload_to="posters/")
    headline = models.CharField(max_length=120)
    description = models.CharField(max_length=160, blank=True, default="")
    date = models.DateField(null=True, blank=True)
    time = models.TimeField(null=True, blank=True)
    venue = models.CharField(max_length=200, blank=True, default="")
    contact = models.CharField(max_length=50, blank=True, default="")
    button_label = models.CharField(max_length=30, default="Register")
    # Optional custom registration questions ([{label, type, required, choices?}, ...]).
    # Empty list = plain one-click registration, unchanged. Copied onto the Event on approval.
    reg_fields = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="poster_requests")
    created_at = models.DateTimeField(auto_now_add=True)
    # Filled by the approve / reject action (task 2.5).
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    reject_reason = models.CharField(max_length=300, blank=True, default="")
    # The Event this poster created when approved (the Event model itself is not changed).
    event = models.OneToOneField("content.Event", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["created_by", "status"]),
            models.Index(fields=["created_at"]),
        ]

    def __str__(self):
        return f"{self.headline} ({self.status})"
