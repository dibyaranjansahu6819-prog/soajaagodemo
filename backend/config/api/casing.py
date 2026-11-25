"""snake_case <-> camelCase conversion for JSON keys (work plan §2: JSON is camelCase).

Pure Python on purpose: no Django or DRF imports, so it is trivial to test. Only dictionary
KEYS are converted, never values, and non-string keys are left alone.
"""
import re
from typing import Any

_SNAKE_TO_CAMEL = re.compile(r"_([a-z0-9])")
_CAMEL_TO_SNAKE = re.compile(r"([a-z0-9])([A-Z])")


def to_camel(key: str) -> str:
    """jaago_id -> jaagoId  (a leading underscore is kept as-is)."""
    if key.startswith("_"):
        return key
    return _SNAKE_TO_CAMEL.sub(lambda m: m.group(1).upper(), key)


def to_snake(key: str) -> str:
    """idToken -> id_token, jaagoId -> jaago_id."""
    return _CAMEL_TO_SNAKE.sub(r"\1_\2", key).lower()


def _convert(data: Any, fn) -> Any:
    if isinstance(data, dict):
        return {(fn(k) if isinstance(k, str) else k): _convert(v, fn) for k, v in data.items()}
    if isinstance(data, (list, tuple)):
        return [_convert(item, fn) for item in data]
    return data


def camelize(data: Any) -> Any:
    """Recursively convert dict keys to camelCase (used for responses)."""
    return _convert(data, to_camel)


def underscoreize(data: Any) -> Any:
    """Recursively convert dict keys to snake_case (used for request bodies)."""
    return _convert(data, to_snake)
