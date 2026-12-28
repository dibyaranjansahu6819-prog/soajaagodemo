"""Production. HTTPS only, PostgreSQL, Redis, object storage; strict validation at start-up.

Run before every release:  python manage.py check --deploy   and   pip-audit
"""
import warnings

from django.core.exceptions import ImproperlyConfigured

from .settings import *  # noqa: F401,F403
from .settings import (
    ALLOWED_HOSTS,
    CELERY_TASK_ALWAYS_EAGER,
    CORS_ALLOWED_ORIGINS,
    CSRF_TRUSTED_ORIGINS,
    DATABASES,
    REDIS_URL,
    SECRET_KEY,
    STORAGES,
    env,
    env_bool,
    env_required,
)

DEBUG = False

# --------------------------------------------------------------------------- refuse unsafe config
if len(SECRET_KEY) < 50 or SECRET_KEY.lower().startswith("change-me"):
    raise ImproperlyConfigured("SECRET_KEY is too short or still the placeholder. Generate a real one.")

if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
    raise ImproperlyConfigured("ALLOWED_HOSTS must list the real hostnames (no '*').")

if DATABASES["default"]["ENGINE"] == "django.db.backends.sqlite3":
    raise ImproperlyConfigured("Production needs PostgreSQL. Set DATABASE_URL=postgres://...")

if "loadtest" in DATABASES:
    raise ImproperlyConfigured("LOADTEST_DATABASE_URL must not be set in production.")

if not REDIS_URL:
    raise ImproperlyConfigured("Production needs Redis (shared cache and rate-limit counters). Set REDIS_URL.")

if CELERY_TASK_ALWAYS_EAGER:
    raise ImproperlyConfigured("CELERY_TASK_ALWAYS_EAGER must be off in production.")

for _origin in [*CORS_ALLOWED_ORIGINS, *CSRF_TRUSTED_ORIGINS]:
    if not _origin.startswith("https://"):
        raise ImproperlyConfigured(f"Production origins must be https:// (got {_origin!r}).")

_qr_key = env("QR_SECRET_KEY")
if len(_qr_key) < 32 or _qr_key == SECRET_KEY or _qr_key.lower().startswith("change-me") or "dev-only" in _qr_key.lower():
    raise ImproperlyConfigured(
        "QR_SECRET_KEY must be set to its own long random value of 32 or more characters (not SECRET_KEY, not a placeholder)."
    )

_door_key = env("ADMIN_DOOR_KEY")
if _door_key and (len(_door_key) < 32 or _door_key == SECRET_KEY or _door_key.lower().startswith("change-me")):
    raise ImproperlyConfigured(
        "ADMIN_DOOR_KEY must be empty, or its own long random value of 32 or more characters (not SECRET_KEY, not a placeholder)."
    )
# --------------------------------------------------------------------------- HTTPS + cookies
SECURE_SSL_REDIRECT = True
# Load-balancer / container probes call the health endpoint over plain HTTP; do not redirect them.
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]
SECURE_HSTS_SECONDS = 31_536_000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# Only trust X-Forwarded-Proto when a known proxy (Cloudflare / load balancer) sets it.
if env_bool("BEHIND_PROXY", False):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# --------------------------------------------------------------------------- object storage (S3 / Cloudflare R2)
STORAGES = {
    **STORAGES,
    "default": {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": env_required("AWS_STORAGE_BUCKET_NAME"),
            "access_key": env_required("AWS_ACCESS_KEY_ID"),
            "secret_key": env_required("AWS_SECRET_ACCESS_KEY"),
            "endpoint_url": env("AWS_S3_ENDPOINT_URL") or None,  # set for Cloudflare R2 / other S3-compatible hosts
            "region_name": env("AWS_S3_REGION_NAME") or None,
            "custom_domain": env("AWS_S3_CUSTOM_DOMAIN") or None,  # the CDN hostname in front of the bucket
            "default_acl": None,
            "querystring_auth": False,  # public CDN URLs; file names are random (set by the uploading app)
            "file_overwrite": False,
            "object_parameters": {"CacheControl": "public, max-age=31536000"},
        },
    },
}

_private_bucket = env_required("AWS_PRIVATE_STORAGE_BUCKET_NAME")
if _private_bucket == env_required("AWS_STORAGE_BUCKET_NAME"):
    raise ImproperlyConfigured("Private uploads require a separate private storage bucket.")
STORAGES["private"] = {
    "BACKEND": "storages.backends.s3.S3Storage",
    "OPTIONS": {
        "bucket_name": _private_bucket,
        "access_key": env_required("AWS_ACCESS_KEY_ID"),
        "secret_key": env_required("AWS_SECRET_ACCESS_KEY"),
        "endpoint_url": env("AWS_S3_ENDPOINT_URL") or None,
        "region_name": env("AWS_S3_REGION_NAME") or None,
        "custom_domain": None,
        "default_acl": None,
        "querystring_auth": True,
        "querystring_expire": 300,
        "file_overwrite": False,
    },
}

# --------------------------------------------------------------------------- Day 2 guards
if not GOOGLE_CLIENT_ID or GOOGLE_CLIENT_ID.startswith("your-"):
    raise ImproperlyConfigured("GOOGLE_CLIENT_ID is required in production (Google sign-in checks the token audience).")
if CAPTCHA_DEV_BYPASS:
    raise ImproperlyConfigured("CAPTCHA_DEV_BYPASS must never be enabled in production.")
if DEV_AUTO_UNLOCK_VOICES:
    raise ImproperlyConfigured("DEV_AUTO_UNLOCK_VOICES must never be enabled in production.")
if CAPTCHA_PROVIDER.lower() not in ("turnstile", "recaptcha"):
    raise ImproperlyConfigured("CAPTCHA_PROVIDER must be turnstile or recaptcha.")
if not (TURNSTILE_SECRET if CAPTCHA_PROVIDER.lower() == "turnstile" else RECAPTCHA_SECRET):
    raise ImproperlyConfigured("The secret key for CAPTCHA_PROVIDER is required in production (TURNSTILE_SECRET / RECAPTCHA_SECRET).")
if not REFRESH_COOKIE_SECURE:
    raise ImproperlyConfigured("REFRESH_COOKIE_SECURE must be on in production (the refresh cookie is HTTPS only).")
if REFRESH_COOKIE_SAMESITE.lower() not in ("lax", "strict", "none"):
    raise ImproperlyConfigured("REFRESH_COOKIE_SAMESITE must be Lax, Strict or None.")

# Admins sign in with e-mailed one-time passwords, so e-mail must really be sent and password sign-in must be off.
if ADMIN_PASSWORD_LOGIN_ENABLED:
    raise ImproperlyConfigured("ADMIN_PASSWORD_LOGIN_ENABLED must be off in production: admins sign in with e-mailed one-time passwords.")
if not EMAIL_HOST:
    raise ImproperlyConfigured("EMAIL_HOST is required in production: admin one-time passwords are sent by e-mail (see .env.example).")
if "@localhost" in DEFAULT_FROM_EMAIL:
    raise ImproperlyConfigured("DEFAULT_FROM_EMAIL must be a real address on your domain (for example SOA JAAGO <no-reply@yourdomain.org>).")
if not ADMIN_PORTAL_URL.startswith("https://"):
    raise ImproperlyConfigured("ADMIN_PORTAL_URL must be the https:// address of the admin portal (it is used in e-mailed links).")
if EMAIL_USE_TLS and EMAIL_USE_SSL:
    raise ImproperlyConfigured("Set only one of EMAIL_USE_TLS (port 587) and EMAIL_USE_SSL (port 465).")
if not MAIN_ADMIN_EMAIL:
    warnings.warn(
        "MAIN_ADMIN_EMAIL is empty: unless a main admin already exists, nobody can sign in to the admin portal. "
        "Set it, or run `manage.py create_admin`.",
        RuntimeWarning,
        stacklevel=1,
    )

# Work plan v3 §5: "short-lived access token (about 15 minutes)" and "lock after 5 failed attempts".
# A typo in the environment must not silently weaken either. (The refresh lifetime is not fixed by the plan.)
_access_minutes = SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds() / 60
if not 5 <= _access_minutes <= 30:
    raise ImproperlyConfigured(
        f"ACCESS_TOKEN_MINUTES must be about 15 (allowed 5 to 30) in production; got {_access_minutes:g}."
    )
if ADMIN_LOGIN_MAX_FAILURES != 5:
    raise ImproperlyConfigured(
        f"ADMIN_LOGIN_MAX_FAILURES must be 5 in production (work plan v3 §5); got {ADMIN_LOGIN_MAX_FAILURES}."
    )

# --------------------------------------------------------------------------- request and query timing log (plan §4 Visibility)
# One INFO line per request (path only, no query string, no bodies or SQL values); slow ones are WARNING.
LOGGING["loggers"]["jaago.timing"]["level"] = env("REQUEST_TIMING_LOG_LEVEL", "INFO")  # noqa: F405

# --------------------------------------------------------------------------- error tracking (Sentry)
_sentry_dsn = env("SENTRY_DSN")
if not _sentry_dsn:
    # Work plan v3 §4 (Visibility) lists Sentry. Not fatal, but never silent.
    warnings.warn(
        "SENTRY_DSN is empty: production errors will NOT be reported to Sentry (work plan v3 §4). "
        "Set SENTRY_DSN before launch.",
        RuntimeWarning,
        stacklevel=1,
    )
if _sentry_dsn:
    import sentry_sdk

    from .sentry import init_options  # no request bodies or local variables; camelCase secrets scrubbed

    sentry_sdk.init(**init_options(
        _sentry_dsn,
        env("SENTRY_ENVIRONMENT", "production"),
        env("SENTRY_RELEASE") or None,
        float(env("SENTRY_TRACES_SAMPLE_RATE", "0.0")),
    ))
