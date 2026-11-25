"""Local development. SQLite (or the Docker Postgres stack), DEBUG on, local media files.

No cloud storage, Redis or production credentials are needed: without REDIS_URL the cache is
in-memory and Celery tasks run immediately.
"""
from django.core.exceptions import ImproperlyConfigured

from .settings import *  # noqa: F401,F403
from .settings import ALLOWED_HOSTS, CORS_ALLOWED_ORIGINS, CSRF_TRUSTED_ORIGINS

# manage.py and the Celery app default to this module, so a server that forgets
# DJANGO_SETTINGS_MODULE=config.settings_prod would otherwise run with DEBUG on. A real hostname or a
# non-local https origin in the environment means "this is not a laptop": refuse to start.
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0", "testserver"}


def _is_local_host(host: str) -> bool:
    host = host.lower()
    return host in _LOCAL_HOSTS or host.endswith(".localhost")


def _is_local_origin(origin: str) -> bool:
    host = origin.split("://", 1)[-1].split("/", 1)[0]
    host = host.rsplit(":", 1)[0] if not host.startswith("[") else host.split("]")[0] + "]"
    return _is_local_host(host)


_non_local = [h for h in ALLOWED_HOSTS if not _is_local_host(h)]
_non_local += [o for o in [*CORS_ALLOWED_ORIGINS, *CSRF_TRUSTED_ORIGINS] if not _is_local_origin(o)]
if _non_local:
    raise ImproperlyConfigured(
        "Development settings (DEBUG on) refuse to run with real hostnames or origins "
        f"({_non_local[0]!r}). Set DJANGO_SETTINGS_MODULE=config.settings_prod on servers, "
        "including Celery workers and management commands."
    )

DEBUG = True

# Plain http://localhost cannot carry Secure cookies in every browser. Production keeps True.
REFRESH_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
