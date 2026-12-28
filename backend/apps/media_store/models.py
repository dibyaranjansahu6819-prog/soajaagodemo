from django.db import models


class StoredFile(models.Model):
    name = models.CharField(max_length=80, unique=True)
    private = models.BooleanField(default=False)
    data = models.BinaryField()
    created_at = models.DateTimeField(auto_now_add=True)
