from django.conf import settings
from django.core.files.storage import default_storage, storages


def proof_storage():
    return storages["private"] if "private" in settings.STORAGES else default_storage
