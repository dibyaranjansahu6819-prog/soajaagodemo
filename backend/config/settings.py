"""Common settings for every environment. settings_dev.py and settings_prod.py extend this file.

Rules (work plan v3 §3-§5): secrets only come from environment variables, DRF is default-deny,
the CORS allow-list is explicit, and nothing here ever logs tokens or passwords.
"""
import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

# backend/
BASE_DIR = Path(__file__).resolve().parent.parent

# Load backend/.env if it exists. Real environment variables always win (override=False).
load_dotenv(BASE_DIR / ".env", override=False)


# --------------------------------------------------------------------------- env helpers
def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def env_required(name: str) -> str:
    value = env(name)
    if not value:
        raise ImproperlyConfigured(
            f"Environment variable {name} is required. Copy .env.example to .env and fill it in."
        )
    return value


def env_bool(name: str, default: bool = False) -> bool:
    value = env(name)
    if not value:
        return default
    return value.lower() in {"1", "true", "yes", "on"}


def env_int(name: str, default: int) -> int:
    value = env(name)
    if not value:
        return default
    try:
        return int(value)
    except ValueError as exc:
        raise ImproperlyConfigured(f"Environment variable {name} must be an integer.") from exc


def env_list(name: str, default: str = "") -> list[str]:
    return [item.strip() for item in env(name, default).split(",") if item.strip()]


def database_from_url(url: str) -> dict:
    """Parse a DATABASE_URL (sqlite:/// or postgres://) without an extra dependency."""
    parsed = urlparse(url)
    scheme = parsed.scheme.lower()
    if scheme == "sqlite":
        path = parsed.path[1:]  # sqlite:///db.sqlite3 -> "db.sqlite3"; sqlite:////abs/x.db -> "/abs/x.db"
        if not path:
            raise ImproperlyConfigured("DATABASE_URL for sqlite needs a file path, e.g. sqlite:///db.sqlite3")
        name = path if os.path.isabs(path) else str(BASE_DIR / path)
        return {"ENGINE": "django.db.backends.sqlite3", "NAME": name}
    if scheme in {"postgres", "postgresql"}:
        options = {key: values[-1] for key, values in parse_qs(parsed.query).items()}  # e.g. sslmode=require
        return {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": unquote(parsed.path[1:]),
            "USER": unquote(parsed.username or ""),
            "PASSWORD": unquote(parsed.password or ""),
            "HOST": parsed.hostname or "",
            "PORT": str(parsed.port or ""),
            "CONN_MAX_AGE": 60,
            "CONN_HEALTH_CHECKS": True,
            "OPTIONS": options,
        }
    raise ImproperlyConfigured("DATABASE_URL must start with sqlite:/// or postgres://")


# --------------------------------------------------------------------------- core
SECRET_KEY = env_required("SECRET_KEY")
DEBUG = False  # settings_dev.py switches it on; production can never run with DEBUG on
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    # Third party
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",  # server-side refresh-token invalidation (logout)
    "corsheaders",
    # Project apps (work plan v3 §3). Each owner fills in their own app.
    "apps.accounts",       # Person 1
    "apps.notifications",  # Person 1
    "apps.audit",          # Person 1
    "apps.content",        # Person 2
    "apps.posters",        # Person 2
    "apps.registrations",  # Person 2
    "apps.learning",       # Person 2
    "apps.attendance",     # Person 3
    "apps.impact",         # Person 3
    "apps.community",      # Person 3
    "apps.media_store",
]
# NOTE: django.contrib.admin / sessions / messages are intentionally NOT installed. The admin
# portal is the React app; there is no Django admin site or cookie-session login to attack.

AUTH_USER_MODEL = "accounts.User"  # set before the first migration (Task 1.2)

MIDDLEWARE = [
    "config.middleware.RequestTimingMiddleware",  # first, so it times everything (request + query timing log, plan §4)
    "apps.content.middleware.PublicNoVaryCookieMiddleware", 
    # Person 2: keeps /api/v1/public/ cacheable by a CDN; sees responses last
    "apps.accounts.doorkey.AdminDoorKeyMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",  # must sit above CommonMiddleware
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",  # cookie endpoints (refresh/logout) are CSRF-protected
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
# Every API URL is written with its trailing slash. Never redirect a missing slash: it would turn a
# POST into a GET and, with the /api/ catch-all route, redirect unknown URLs instead of a clean 404.
APPEND_SLASH = False
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = []  # JSON API only; no HTML templates

# --------------------------------------------------------------------------- database
# PostgreSQL in production, SQLite only on a laptop.
#
# PgBouncer (transaction pooling): set DATABASE_URL to the PgBouncer address and
# DB_USE_PGBOUNCER=true. Server-side cursors and server-side prepared statements do not survive
# transaction pooling, so both are switched off.
#
# Migrations should talk to PostgreSQL directly (session features, long statements): set
# DATABASE_DIRECT_URL and run `python manage.py migrate --database=direct`.
DB_USE_PGBOUNCER = env_bool("DB_USE_PGBOUNCER", False)


def apply_pgbouncer(db: dict) -> dict:
    """Return a copy of a PostgreSQL config that is safe behind PgBouncer transaction pooling."""
    if db.get("ENGINE") != "django.db.backends.postgresql":
        return db
    return {
        **db,
        "DISABLE_SERVER_SIDE_CURSORS": True,
        "OPTIONS": {**db.get("OPTIONS", {}), "prepare_threshold": None},  # no server-side prepared statements
    }


DATABASES = {"default": database_from_url(env("DATABASE_URL", "sqlite:///db.sqlite3"))}
if DB_USE_PGBOUNCER:
    DATABASES["default"] = apply_pgbouncer(DATABASES["default"])

if env("DATABASE_DIRECT_URL"):
    DATABASES["direct"] = database_from_url(env("DATABASE_DIRECT_URL"))
    DATABASES["direct"]["TEST"] = {"MIRROR": "default"}  # the test runner must not build a second test DB

# Task 1.12: a DEDICATED PostgreSQL database for the load test (never the default one). Only the
# `seed_loadtest_members` command uses this alias, and it refuses anything that is not clearly a load-test database.
if env("LOADTEST_DATABASE_URL"):
    DATABASES["loadtest"] = database_from_url(env("LOADTEST_DATABASE_URL"))
    DATABASES["loadtest"]["TEST"] = {"MIRROR": "default"}  # the test runner must not build a second test DB

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = False
USE_TZ = True

# --------------------------------------------------------------------------- cache + rate-limit counters
# Redis is shared by every app server, so throttle counters and cached public pages are
# consistent. Without REDIS_URL (laptop only) a per-process memory cache is used instead;
# settings_prod.py refuses to start without Redis.
REDIS_URL = env("REDIS_URL")
if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
            "KEY_PREFIX": "soajaago",
            "OPTIONS": {"socket_connect_timeout": 2, "socket_timeout": 2},  # an outage must not hang requests
        }
    }
else:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

# --------------------------------------------------------------------------- files (posters, avatars)
# Development writes to backend/media. settings_prod.py switches the default storage to
# S3-compatible object storage (S3 or Cloudflare R2): uploads never touch the app server's disk.
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(env("MEDIA_ROOT")) if env("MEDIA_ROOT") else BASE_DIR / "media"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
DATA_UPLOAD_MAX_MEMORY_SIZE = 1_048_576  # 1 MB for non-file request bodies (Voices posts etc.)

# --------------------------------------------------------------------------- Celery (background work)
# Configuration only. Each app owner adds their own tasks (certificates, emails, moderation...).
CELERY_BROKER_URL = env("CELERY_BROKER_URL") or REDIS_URL or "memory://"
# With no broker configured (laptop), tasks run immediately inside the request. Never in production.
CELERY_TASK_ALWAYS_EAGER = env_bool("CELERY_TASK_ALWAYS_EAGER", default=not (env("CELERY_BROKER_URL") or REDIS_URL))
CELERY_TASK_SERIALIZER = "json"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_IGNORE_RESULT = True
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_TIME_LIMIT = 300
CELERY_TIMEZONE = "UTC"
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True

# --------------------------------------------------------------------------- passwords
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",  # needs argon2-cffi
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",  # fallback / verifies older hashes
]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 10},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --------------------------------------------------------------------------- Django REST framework
REST_FRAMEWORK = {
    # Authentication: bearer access token. The cookie-based refresh flow arrives in Task 1.5.
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.accounts.authentication.AccessTokenAuthentication"],
    # DEFAULT-DENY: a view that forgets permission_classes refuses everyone.
    "DEFAULT_PERMISSION_CLASSES": ["config.api.permissions.DenyAll"],
    # JSON only (no browsable API). Bodies and responses use camelCase to match the frontend.
    "DEFAULT_RENDERER_CLASSES": ["config.api.renderers.CamelCaseJSONRenderer"],
    "DEFAULT_PARSER_CLASSES": [
        "config.api.parsers.CamelCaseJSONParser",
        "rest_framework.parsers.MultiPartParser",  # poster upload
    ],
    # Errors always look like { "error": "message" }
    "EXCEPTION_HANDLER": "config.api.exceptions.api_exception_handler",
    # Every list endpoint is paginated, 100 rows at most (work plan v3 §3).
    "DEFAULT_PAGINATION_CLASS": "config.api.pagination.StandardPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    # PLACEHOLDER rates. Real per-endpoint throttles (auth, public forms, scan, the ~40/min
    # event sign-up burst per IP) are tuned in Task 1.12.
    "DEFAULT_THROTTLE_RATES": {
        "anon": "120/min",
        "user": "240/min",
        # Day 2 scopes (Task 1.12 tunes all of these after the load test)
        "auth_google": env("THROTTLE_AUTH_GOOGLE", "40/min"),  # Google sign-in, per client IP
        "avatar_upload": env("THROTTLE_AVATAR_UPLOAD", "20/hour"),  # per member
        # Day 3 scopes (Task 1.12 tunes them)
        "auth_session": env("THROTTLE_AUTH_SESSION", "600/min"),  # csrf / refresh / logout, per client IP
        "onboarding": env("THROTTLE_ONBOARDING", "10/hour"),  # POST member/onboarding/, per member
        "auth_admin": env("THROTTLE_AUTH_ADMIN", "10/min"),  # admin login / change-password, per client IP
        "vouch": env("THROTTLE_VOUCH", "20/hour"),  # POST member/vouch/, per member
        "disclaimer": env("THROTTLE_DISCLAIMER", "20/hour"),  # POST member/disclaimer/, per member
        "notifications_read": env("THROTTLE_NOTIFICATIONS_READ", "120/min"),  # GET member/notifications/ (polling), per member
        "notifications_write": env("THROTTLE_NOTIFICATIONS_WRITE", "30/min"),  # mark one / all read, per member
        # Person 3 scopes (attendance and member writes). Tuned with the rest in Task 1.12.
        "scan": env("THROTTLE_SCAN", "120/min"),  # attendance scan, per admin
        "qr": env("THROTTLE_QR", "30/min"),  # member fetches their rotating code
        "manual": env("THROTTLE_MANUAL", "20/min"),  # hand check-in (dead phone), per admin
        "member-write": env("THROTTLE_MEMBER_WRITE", "60/min"),  # every other member write (hours, donations, votes, posts ...)
    },
    # How many trusted proxies sit in front of the app. 0 = use the socket address. Setting this
    # wrongly lets clients spoof their IP (and dodge throttles) with X-Forwarded-For. The audit
    # log reads the same value, so both always agree on who the client is.
    "NUM_PROXIES": env_int("NUM_PROXIES", 0),
    "TEST_REQUEST_DEFAULT_FORMAT": "json",
}

# --------------------------------------------------------------------------- JWT (simplejwt)
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env_int("ACCESS_TOKEN_MINUTES", 15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env_int("REFRESH_TOKEN_DAYS", 7)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,  # old refresh tokens die when rotated; logout blacklists too
    "UPDATE_LAST_LOGIN": False,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "ISSUER": "soajaago-api",
    # Member / admin separation: every token carries a `realm` claim, checked by
    # apps.accounts.authentication (Task 1.5); each realm has its own refresh cookie (below).
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# --------------------------------------------------------------------------- CORS / CSRF
# Explicit allow-list only. Cookies are sent cross-origin, so wildcards are never acceptable.
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS")
CORS_ALLOW_CREDENTIALS = True
CORS_URLS_REGEX = r"^/api/.*$"
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
CSRF_COOKIE_SAMESITE = "Lax"

# --------------------------------------------------------------------------- hardening defaults
X_FRAME_OPTIONS = "DENY"
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"

# --------------------------------------------------------------------------- integrations (all from env)
# Google sign-in refuses to run while this is empty (the token's audience could not be checked).
GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID")
CAPTCHA_PROVIDER = env("CAPTCHA_PROVIDER", "turnstile")  # turnstile | recaptcha
TURNSTILE_SECRET = env("TURNSTILE_SECRET")
RECAPTCHA_SECRET = env("RECAPTCHA_SECRET")
# Local development may skip the captcha ONLY when this is on AND DEBUG is on (apps/accounts/captcha.py).
# With DEBUG off it is ignored; production refuses to start with it switched on.
CAPTCHA_DEV_BYPASS = env_bool("CAPTCHA_DEV_BYPASS", False)

# Local testing only: give each member who signs in the two QR-verified activities and a trusted vouch, so Jaago Voices can be
# tried at once (apps/community/dev_unlock.py). Works only with DEBUG on; production refuses to start with it switched on.
DEV_AUTO_UNLOCK_VOICES = env_bool("DEV_AUTO_UNLOCK_VOICES", False)
CAPTCHA_VERIFY_TIMEOUT_SECONDS = env_int("CAPTCHA_VERIFY_TIMEOUT_SECONDS", 5)  # a slow provider => 503, never "allow"

# --------------------------------------------------------------------------- member profile / avatars (Task 1.3)
# Maximum avatar upload. Documented limit: 5 MB (the work plan's upload limit). The reverse proxy
# should also cap request bodies (client_max_body_size) so oversized uploads never reach Django.
AVATAR_MAX_UPLOAD_BYTES = env_int("AVATAR_MAX_UPLOAD_BYTES", 5 * 1024 * 1024)

# --------------------------------------------------------------------------- refresh-token cookie (Task 1.4; endpoints in 1.5)
# The refresh token only ever travels in this HttpOnly cookie. It is never in a response body and
# never in localStorage. The cookie is limited to the auth endpoints.
REFRESH_COOKIE_NAME = env("REFRESH_COOKIE_NAME", "jaago_refresh")
REFRESH_COOKIE_PATH = env("REFRESH_COOKIE_PATH", "/api/v1/auth/")
REFRESH_COOKIE_DOMAIN = env("REFRESH_COOKIE_DOMAIN") or None
REFRESH_COOKIE_SAMESITE = env("REFRESH_COOKIE_SAMESITE", "Lax")  # Lax | Strict | None
REFRESH_COOKIE_SECURE = env_bool("REFRESH_COOKIE_SECURE", True)  # settings_dev turns it off for plain http
# The admin portal has its own refresh cookie (name and path), so the two sites never share one (Task 1.5/1.7).
ADMIN_REFRESH_COOKIE_NAME = env("ADMIN_REFRESH_COOKIE_NAME", "jaago_admin_refresh")
ADMIN_REFRESH_COOKIE_PATH = env("ADMIN_REFRESH_COOKIE_PATH", "/api/v1/auth/admin/")  # covers admin login, refresh, logout, change-password

# Admin login lockout (Task 1.7): this many consecutive failures lock the ACCOUNT (by e-mail) for this long.
# A success resets the counter; the main admin can unlock a local admin early.
ADMIN_LOGIN_MAX_FAILURES = env_int("ADMIN_LOGIN_MAX_FAILURES", 5)
ADMIN_LOCKOUT_MINUTES = env_int("ADMIN_LOCKOUT_MINUTES", 15)
ADMIN_DOOR_KEY = env("ADMIN_DOOR_KEY")   # empty = off; set only when the admin site runs through a shared secret door (deploy notes)
# Admin sign-in by an e-mailed one-time password (apps/accounts/admin_otp.py). Admins have NO fixed password:
# every sign-in e-mails a random password that works once and expires. The old e-mail + password sign-in is
# kept in the code but switched off; settings_prod refuses to start with it on.
ADMIN_PASSWORD_LOGIN_ENABLED = env_bool("ADMIN_PASSWORD_LOGIN_ENABLED", False)
# The first main admin. Created automatically (no password) the first time that e-mail asks for a sign-in,
# but only while no active main admin exists. Changing it later has no effect on an existing main admin.
MAIN_ADMIN_EMAIL = env("MAIN_ADMIN_EMAIL").strip().lower()
MAIN_ADMIN_NAME = env("MAIN_ADMIN_NAME", "Main admin")
ADMIN_CODE_MINUTES = env_int("ADMIN_CODE_MINUTES", 10)  # a one-time password lives this long
ADMIN_PRINT_LOGIN_CODES = env_bool("ADMIN_PRINT_LOGIN_CODES", False)  # local debugging only; gated by DEBUG below
ADMIN_CODE_MAX_TRIES = env_int("ADMIN_CODE_MAX_TRIES", 5)  # wrong guesses before that password is cancelled
ADMIN_CODE_REQUESTS_PER_HOUR = env_int("ADMIN_CODE_REQUESTS_PER_HOUR", 5)  # per account: stops flooding an inbox
ADMIN_EMAIL_CHANGE_HOURS = env_int("ADMIN_EMAIL_CHANGE_HOURS", 24)  # waiting time before a new sign-in e-mail takes over
ADMIN_PORTAL_URL = env("ADMIN_PORTAL_URL", "http://localhost:5174").rstrip("/")  # used in the "this was not me" link

# E-mail (sign-in passwords and change notices). With EMAIL_HOST empty the messages are printed in the server's
# terminal instead of being sent, which is what you want on a laptop.
EMAIL_HOST = env("EMAIL_HOST")
EMAIL_PORT = env_int("EMAIL_PORT", 587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
EMAIL_USE_SSL = env_bool("EMAIL_USE_SSL", False)  # use this (and EMAIL_USE_TLS=false) for port 465
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "SOA JAAGO <no-reply@localhost>")
EMAIL_BACKEND = (
    "django.core.mail.backends.smtp.EmailBackend" if EMAIL_HOST else "django.core.mail.backends.console.EmailBackend"
)

# Task 1.10: the version of the disclaimer members must accept (a positive whole number). Raise it when the
# disclaimer text changes: members then have to accept again. The wording itself is not stored in the backend.
DISCLAIMER_CURRENT_VERSION = env_int("DISCLAIMER_CURRENT_VERSION", 1)

# Person 3: master key the members' rotating 15-second attendance codes are derived from (apps/attendance/totp.py).
# Falls back to SECRET_KEY on a laptop; settings_prod refuses to start unless it is set to its own value.
QR_SECRET_KEY = env("QR_SECRET_KEY") or SECRET_KEY

# CSRF cookie for the cookie endpoints (refresh / logout). HttpOnly is fine: the token is handed to the
# frontend in the body of GET auth/csrf/, and sent back in the X-CSRFToken header (apps/accounts/csrf.py).
CSRF_COOKIE_NAME = "jaago_csrf"
CSRF_COOKIE_HTTPONLY = True
CSRF_COOKIE_PATH = "/api/"
CSRF_COOKIE_SECURE = REFRESH_COOKIE_SECURE
CSRF_COOKIE_SAMESITE = REFRESH_COOKIE_SAMESITE

# --------------------------------------------------------------------------- logging
# Console only. Never log request bodies, Authorization headers, cookies or passwords.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {
        "django.security": {"handlers": ["console"], "level": "WARNING", "propagate": False},
        # Request and query timing (config/middleware.py). Slow ones are WARNING; the per-request line is INFO and is
        # switched on by settings_prod (set REQUEST_TIMING_LOG_LEVEL=INFO elsewhere), so tests and laptops stay quiet.
        "jaago.timing": {"handlers": ["console"], "level": env("REQUEST_TIMING_LOG_LEVEL", "WARNING"), "propagate": False},
    },
}
REQUEST_SLOW_MS = env_int("REQUEST_SLOW_MS", 300)  # plan: reads under 300 ms (95th percentile)
SLOW_QUERY_MS = env_int("SLOW_QUERY_MS", 100)
