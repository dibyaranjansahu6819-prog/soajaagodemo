"""Pledge proof photo validation and normalisation. Pure Python + Pillow (no Django imports).

Mirrors apps.accounts.avatars.normalise_avatar (same content-based checks: real size limit, Pillow must
recognise a real JPEG/PNG/WebP, a decompression-bomb guard, then a fresh JPEG re-encode so EXIF/GPS data
and anything hidden past the image data never reach storage) but keeps its own copy here: pledge proofs
belong to Person 3's impact app, not Person 1's accounts app, and proof photos are kept larger than a
512x512 avatar so a coordinator can actually see what was done.
"""
import io

from PIL import Image, ImageOps, UnidentifiedImageError

DEFAULT_MAX_BYTES = 8 * 1024 * 1024  # documented limit: 8 MB
ALLOWED_FORMATS = frozenset({"JPEG", "PNG", "WEBP"})
MAX_PIXELS = 25_000_000  # e.g. 5000 x 5000; larger images are refused before they are decoded
OUTPUT_SIZE = (1600, 1600)  # proof photos are stored at most this big (kept within, aspect preserved)
JPEG_QUALITY = 85


class ProofPhotoError(Exception):
    """The upload is not acceptable. The message is safe to show to the user."""


def normalise_proof_photo(data: bytes, max_bytes: int = DEFAULT_MAX_BYTES) -> bytes:
    """Validate `data` and return the sanitised JPEG bytes to store, or raise ProofPhotoError."""
    if not data:
        raise ProofPhotoError("The uploaded photo is empty.")
    if len(data) > max_bytes:
        raise ProofPhotoError(f"The photo is too large. The limit is {max_bytes // (1024 * 1024)} MB.")

    invalid = ProofPhotoError("Upload a valid JPG, PNG or WebP photo.")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in ALLOWED_FORMATS:
                raise invalid
            width, height = probe.size
            if width < 1 or height < 1 or width * height > MAX_PIXELS:
                raise ProofPhotoError("The photo's dimensions are too large.")
            probe.verify()  # integrity check; the object cannot be used afterwards

        with Image.open(io.BytesIO(data)) as image:  # reopen to actually decode
            image.load()
            image = ImageOps.exif_transpose(image)  # honour the camera rotation, then drop EXIF
            if image.mode in ("RGBA", "LA", "P"):
                image = image.convert("RGBA")
                background = Image.new("RGB", image.size, (255, 255, 255))
                background.paste(image, mask=image.getchannel("A"))
                image = background
            else:
                image = image.convert("RGB")
            image.thumbnail(OUTPUT_SIZE)
            out = io.BytesIO()
            image.save(out, format="JPEG", quality=JPEG_QUALITY, optimize=True)  # no exif= -> none written
            return out.getvalue()
    except ProofPhotoError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, Image.DecompressionBombWarning, OSError,
            SyntaxError, ValueError, EOFError, MemoryError):
        raise invalid from None
