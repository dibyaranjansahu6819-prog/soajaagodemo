import re
import uuid
from pathlib import PurePosixPath

from django.conf import settings
from django.core import signing
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.urls import reverse

NAME_RE = re.compile(r"^[a-f0-9]{32}(?:\.[a-z0-9]{1,8})?$")
SIGNING_SALT = "media-store.private.v1"
PRIVATE_TTL = 300
MAX_FILE_BYTES = 10 * 1024 * 1024


class DatabaseStorage(Storage):
    def __init__(self, private=False):
        self.private = private

    def _open(self, name, mode="rb"):
        from .models import StoredFile

        if mode != "rb":
            raise ValueError("Only binary reads are supported.")
        try:
            row = StoredFile.objects.get(name=name, private=self.private)
        except StoredFile.DoesNotExist:
            raise FileNotFoundError(name) from None
        return ContentFile(bytes(row.data), name=name)

    def _save(self, name, content):
        from .models import StoredFile

        suffix = PurePosixPath(name).suffix.lower()
        if not re.fullmatch(r"\.[a-z0-9]{1,8}", suffix):
            suffix = ""
        name = uuid.uuid4().hex + suffix
        if hasattr(content, "seek"):
            content.seek(0)
        data = content.read(MAX_FILE_BYTES + 1)
        if len(data) > MAX_FILE_BYTES:
            raise ValueError("File exceeds the 10 MB database storage limit.")
        StoredFile.objects.create(name=name, private=self.private, data=data)
        return name

    def exists(self, name):
        from .models import StoredFile

        return StoredFile.objects.filter(name=name, private=self.private).exists()

    def delete(self, name):
        from .models import StoredFile

        StoredFile.objects.filter(name=name, private=self.private).delete()

    def size(self, name):
        with self.open(name) as file:
            return file.size

    def url(self, name):
        if not NAME_RE.fullmatch(name):
            raise ValueError("Invalid stored file name.")
        if self.private:
            token = signing.dumps(name, salt=SIGNING_SALT)
            path = reverse("stored-private-file", args=[token])
        else:
            path = reverse("stored-public-file", args=[name])
        return settings.MEDIA_PUBLIC_ORIGIN.rstrip("/") + path
