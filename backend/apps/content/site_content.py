"""Editable copy for the About and Why JAAGO pages (aboutContent.ts) and the "Our live impact" card text, stored as one
JSON document per section.

Only the keys below exist: an admin cannot invent new ones. Each document is checked before it is saved:
* the right top-level shape (a list of items, or an object);
* at most MAX_BYTES of JSON, nested at most MAX_DEPTH deep, strings at most MAX_STRING characters;
* plain text only: no HTML tags and no control characters (same rule as everything members and admins type);
* a link may not start with javascript:, data: or vbscript:.
Nothing is stripped silently; a bad document is refused with a message saying where.
"""
import json
import re

from rest_framework import serializers

# key -> the top-level JSON type the frontend expects
KEYS = {
    "about-who-we-are": list,
    "about-origin": dict,
    "about-milestones": list,
    "about-team": list,
    "about-partners": list,
    "about-contact": dict,
    "about-pillar-info": list,
    "why-hero-video": str,
    "why-realities": list,
    "why-principles": list,
    "why-approach": list,
    "why-envision": list,
    "impact-cards": list,  # the text of the four "Our live impact" cards: [{id, tag, title, subtext}]
}
MAX_BYTES = 20_000
MAX_DEPTH = 5
MAX_STRING = 2_000
MAX_ITEMS = 60
HTML_TAG = re.compile(r"<[a-zA-Z/!?]")  # on purpose: "a < b" is allowed
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
BAD_LINK = re.compile(r"^\s*(javascript|data|vbscript)\s*:", re.IGNORECASE)
FIELD_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9_]{0,40}$", re.ASCII)


def _walk(value, path, depth):
    if depth > MAX_DEPTH:
        raise serializers.ValidationError(f"{path}: nested too deeply.")
    if value is None or isinstance(value, (bool, int, float)):
        return
    if isinstance(value, str):
        if len(value) > MAX_STRING:
            raise serializers.ValidationError(f"{path}: text is longer than {MAX_STRING} characters.")
        if HTML_TAG.search(value) or CONTROL.search(value):
            raise serializers.ValidationError(f"{path}: plain text only (no HTML or control characters).")
        if BAD_LINK.match(value):
            raise serializers.ValidationError(f"{path}: that link type is not allowed.")
        return
    if isinstance(value, list):
        if len(value) > MAX_ITEMS:
            raise serializers.ValidationError(f"{path}: at most {MAX_ITEMS} items.")
        for i, v in enumerate(value):
            _walk(v, f"{path}[{i}]", depth + 1)
        return
    if isinstance(value, dict):
        if len(value) > MAX_ITEMS:
            raise serializers.ValidationError(f"{path}: at most {MAX_ITEMS} fields.")
        for k, v in value.items():
            if not isinstance(k, str) or not FIELD_NAME.match(k):
                raise serializers.ValidationError(f"{path}: a field name is not allowed.")
            _walk(v, f"{path}.{k}", depth + 1)
        return
    raise serializers.ValidationError(f"{path}: unsupported value.")


def validate_document(key, data):
    """Raises a DRF ValidationError (a 400 with {"error": ...}) unless `data` is acceptable for `key`."""
    if key not in KEYS:
        raise serializers.ValidationError("Unknown section.")
    expected = KEYS[key]
    if not isinstance(data, expected) or isinstance(data, bool):
        raise serializers.ValidationError(f"This section must be {'a list' if expected is list else 'an object' if expected is dict else 'text'}.")
    if len(json.dumps(data)) > MAX_BYTES:
        raise serializers.ValidationError("That is more content than a section can hold.")
    _walk(data, key, 0)
    return data
