# SOA JAAGO backend image (Python 3.12). Runs gunicorn as a non-root user.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Dependencies first so this layer is cached until requirements.lock changes. The lockfile pins every direct and
# transitive package to an exact version with SHA-256 hashes (pip refuses anything that does not match).
# pip itself is upgraded here, in the BUILD environment only (older versions have known advisories: 26.2 or newer is
# needed); it is not an application requirement and is not in requirements.txt or requirements.lock.
COPY requirements.lock .
RUN python -m pip install --upgrade "pip>=26.2" \
    && pip install --require-hashes -r requirements.lock

RUN useradd --create-home --uid 10001 app \
    && mkdir -p /app/media \
    && chown -R app:app /app

COPY --chown=app:app . .
RUN chmod +x docker-entrypoint.sh

USER app
EXPOSE 8000

# Production servers set DJANGO_SETTINGS_MODULE=config.settings_prod (wsgi.py's default).
# The entrypoint runs migrations (and ensures the main admin exists) on every start, for hosts
# that give no shell to run them by hand (for example Render's free plan).
CMD ["./docker-entrypoint.sh"]
