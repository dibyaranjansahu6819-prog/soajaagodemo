from django.conf import settings
from django.core.files.storage import default_storage, storages


def proof_storage():
    return storages["private"] if "private" in settings.STORAGES else default_storage


def available_file_url(field):
    """Legacy files may refer to storage that was never migrated."""
    if not field:
        return None
    try:
        return field.url
    except ValueError:
        return None
