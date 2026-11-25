"""Poster image checks. The real file type is read with Pillow; the file name and the
client's content type are never trusted."""
import uuid
import warnings

from PIL import Image
from rest_framework import serializers

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 25_000_000  # decompression-bomb guard, checked from the header before any decode
ALLOWED = {"JPEG": "jpg", "PNG": "png"}
BAD_TYPE = "Use a JPG or PNG image."


def validate_poster_image(f):
    if f.size > MAX_IMAGE_BYTES:
        raise serializers.ValidationError("Image must be 5 MB or smaller.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            f.seek(0)
            with Image.open(f) as img:
                fmt = img.format
                if fmt not in ALLOWED:
                    raise serializers.ValidationError(BAD_TYPE)
                width, height = img.size
                if width * height > MAX_PIXELS:
                    raise serializers.ValidationError("Image dimensions are too large.")
                img.load()  # full decode catches truncated / corrupt files
    except serializers.ValidationError:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise serializers.ValidationError("Image dimensions are too large.")
    except Exception:  # not an image, or corrupt
        raise serializers.ValidationError(BAD_TYPE)
    f.seek(0)
    f.name = f"{uuid.uuid4().hex}.{ALLOWED[fmt]}"  # random name; the upload's own name is discarded
    return f
