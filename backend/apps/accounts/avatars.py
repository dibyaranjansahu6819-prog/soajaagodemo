"""Task 1.3 — avatar validation and normalisation. Pure Python + Pillow (no Django imports).

The upload is judged by its CONTENT, never by the file extension or the Content-Type header,
both of which the client controls:

  1. size limit, checked on the bytes actually received
  2. Pillow must open it and report a real JPEG, PNG or WebP
  3. Pillow's integrity check, then a pixel-count limit (decompression-bomb guard)
  4. the image is decoded and RE-ENCODED as a fresh JPEG: this drops EXIF/GPS data (privacy),
     and any payload hidden after the image data or in metadata never reaches storage

The caller stores the returned bytes under a random name (models.avatar_upload_path).
"""
import io

from PIL import Image, ImageOps, UnidentifiedImageError

DEFAULT_MAX_BYTES = 5 * 1024 * 1024  # documented limit: 5 MB (settings.AVATAR_MAX_UPLOAD_BYTES)
ALLOWED_FORMATS = frozenset({"JPEG", "PNG", "WEBP"})
MAX_PIXELS = 25_000_000  # e.g. 5000 x 5000; larger images are refused before they are decoded
OUTPUT_SIZE = (512, 512)  # avatars are stored at most this big
JPEG_QUALITY = 85


class AvatarError(Exception):
    """The upload is not acceptable. The message is safe to show to the user."""


def normalise_avatar(data: bytes, max_bytes: int = DEFAULT_MAX_BYTES) -> bytes:
    """Validate `data` and return the sanitised JPEG bytes to store, or raise AvatarError."""
    if not data:
        raise AvatarError("The uploaded file is empty.")
    if len(data) > max_bytes:
        raise AvatarError(f"The image is too large. The limit is {max_bytes // (1024 * 1024)} MB.")

    invalid = AvatarError("Upload a valid JPG, PNG or WebP image.")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in ALLOWED_FORMATS:
                raise invalid
            width, height = probe.size
            if width < 1 or height < 1 or width * height > MAX_PIXELS:
                raise AvatarError("The image dimensions are too large.")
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
    except AvatarError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, Image.DecompressionBombWarning, OSError,
            SyntaxError, ValueError, EOFError, MemoryError):
        raise invalid from None
