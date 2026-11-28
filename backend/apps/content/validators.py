"""Shared validation helpers for the admin API (task 2.3)."""
import datetime as dt
import re
from urllib.parse import parse_qs, urlparse

from django.utils.html import strip_tags
from rest_framework import serializers

CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
YOUTUBE_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
YOUTUBE_HOSTS = {
    "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
    "youtube-nocookie.com", "www.youtube-nocookie.com",
}
SHORT_HOST = "youtu.be"
YOUTUBE_PATH_PREFIXES = ("embed", "shorts", "live")
MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}  # the real format, read from the file itself (not its name)
MAX_IMAGE_PIXELS = 25_000_000  # e.g. 5000 x 5000: a small file can still unpack to a huge picture


def clean_text(value, multiline=False):
    """Plain text only: tags are stripped, control characters removed, whitespace tidied.
    Public pages show these fields, so no markup may be stored."""
    value = CONTROL_CHARS.sub("", str(value))
    value = strip_tags(value)
    if multiline:
        value = "\n".join(line.rstrip() for line in value.replace("\r\n", "\n").replace("\r", "\n").split("\n"))
        return re.sub(r"\n{3,}", "\n\n", value).strip()
    return re.sub(r"\s+", " ", value).strip()


def parse_youtube_id(raw):
    """Video id from a watch, youtu.be, embed, shorts or live URL, or a bare 11-char id.
    Returns None for any other host, scheme or shape."""
    s = (raw or "").strip()
    if not s or len(s) > 300:
        return None
    if YOUTUBE_ID.match(s):
        return s
    if "://" not in s:
        s = "https://" + s.lstrip("/")
    try:
        u = urlparse(s)
        port = u.port
    except ValueError:
        return None
    if u.scheme not in ("http", "https") or u.username or u.password or port not in (None, 80, 443):
        return None
    host = (u.hostname or "").lower()
    parts = [p for p in u.path.split("/") if p]
    candidate = None
    if host == SHORT_HOST:
        candidate = parts[0] if len(parts) == 1 else None
    elif host in YOUTUBE_HOSTS:
        if u.path.rstrip("/") == "/watch":
            vals = parse_qs(u.query).get("v", [])
            candidate = vals[0] if len(vals) == 1 else None
        elif len(parts) == 2 and parts[0] in YOUTUBE_PATH_PREFIXES:
            candidate = parts[1]
    return candidate if candidate and YOUTUBE_ID.match(candidate) else None


def validate_media_url(value):
    """An image/link reference: a site path ('/images/x.jpg') or an http(s) URL.
    Rejects javascript:, data:, protocol-relative '//' and anything with spaces."""
    v = (value or "").strip()
    if not v:
        return ""
    if any(c.isspace() for c in v) or CONTROL_CHARS.search(v):
        raise serializers.ValidationError("Must not contain spaces or control characters.")
    if v.startswith("/") and not v.startswith("//") and "\\" not in v:
        return v
    u = urlparse(v)
    if u.scheme in ("http", "https") and u.hostname and not u.username and not u.password:
        return v
    raise serializers.ValidationError("Enter a site path starting with '/' or an http(s) URL.")


def parse_display_date(value):
    """ISO 'YYYY-MM-DD' or the frontend's '15 Nov 2027'."""
    if isinstance(value, dt.date):
        return value
    s = str(value).strip()
    try:
        return dt.date.fromisoformat(s)
    except ValueError:
        pass
    m = re.fullmatch(r"(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})", s)
    if m and m.group(2)[:3].lower() in MONTHS:
        try:
            return dt.date(int(m.group(3)), MONTHS[m.group(2)[:3].lower()], int(m.group(1)))
        except ValueError:
            pass
    raise serializers.ValidationError("Enter a valid date (YYYY-MM-DD or e.g. 15 Nov 2027).")


def validate_image_file(f):
    if f.size > MAX_IMAGE_BYTES:
        raise serializers.ValidationError("Image must be 5 MB or smaller.")
    # DRF's ImageField has already opened the file with Pillow (so it is a real image) and kept it on `f.image`.
    image = getattr(f, "image", None)
    if image is not None:
        if image.format not in ALLOWED_IMAGE_FORMATS:
            raise serializers.ValidationError("Use a JPEG, PNG, WebP or GIF image.")
        width, height = image.size
        if width * height > MAX_IMAGE_PIXELS:
            raise serializers.ValidationError("That image is too large in pixels. Use one up to about 5000 x 5000.")
    return f
