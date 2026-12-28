# Deployment guide

## Services

Deploy the Django API using `backend/Dockerfile`, a PostgreSQL database, Redis, a Celery worker and two static sites. Use `config.settings_prod` for the API and worker. Run the worker with `celery -A config worker --loglevel=info`. The web container runs migrations and ensures the main admin exists at startup. Coordinate migrations during rolling releases.

## Backend configuration

Set environment variables in the hosting provider's secret manager. Start from `backend/.env.example` and review `config/settings_prod.py` for startup validation.

- Set `SECRET_KEY` and `QR_SECRET_KEY` to distinct random secrets. Set `ALLOWED_HOSTS` to the API hostname and configure `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` with the HTTPS website and admin origins.
- Set `DATABASE_URL` to PostgreSQL and `REDIS_URL` to the shared Redis service. Leave `LOADTEST_DATABASE_URL` empty. Set `CELERY_TASK_ALWAYS_EAGER=false`.
- The default `MEDIA_STORAGE_MODE=database` stores uploads in PostgreSQL and requires no object-storage account or card. Set `MEDIA_PUBLIC_ORIGIN` to the HTTPS API origin if the Render-provided URL is not suitable. Each file is limited to 10 MB. Database storage counts against your database quota, including backups. Monitor usage.
- Optional S3 storage can be enabled with `MEDIA_STORAGE_MODE=s3`. Set `AWS_STORAGE_BUCKET_NAME` to the public media bucket and `AWS_PRIVATE_STORAGE_BUCKET_NAME` to a separate, access-restricted bucket for certificates and pledge proofs. Configure the AWS credentials and any S3-compatible endpoint.
- Set `GOOGLE_CLIENT_ID`, configure the matching OAuth authorized JavaScript origin, and configure the selected CAPTCHA provider and secret. Disable `CAPTCHA_DEV_BYPASS` and `DEV_AUTO_UNLOCK_VOICES`.
- Configure SMTP, `DEFAULT_FROM_EMAIL`, `MAIN_ADMIN_EMAIL` and `ADMIN_PORTAL_URL`. Disable `ADMIN_PASSWORD_LOGIN_ENABLED`. Enable secure refresh cookies. For cross-site deployments, review cookie SameSite settings and browser third-party cookie restrictions.
- Set `BEHIND_PROXY=true` only behind a trusted proxy that overwrites forwarded headers. Configure Sentry if available. Keep secrets out of source control.

## Static sites

In `soa-jaago`, run `npm ci`, then `npm run build` for the public site and publish `out/`. Set `NEXT_PUBLIC_API_URL` to the HTTPS API base ending in `/api/v1`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to the matching client ID, and the appropriate `NEXT_PUBLIC_*_SITE_KEY` for CAPTCHA before building. These values are embedded at build time.

Run `npm run build:admin` with `VITE_API_URL` set to the same API base and the appropriate `VITE_TURNSTILE_SITE_KEY` or `VITE_RECAPTCHA_SITE_KEY`. Publish `dist-admin/` on the admin hostname. Configure SPA navigation to serve `/admin/index.html` for unknown routes while serving `/assets/` normally. Leave `ADMIN_TAILNET_HOST` and `ADMIN_DOOR_KEY` unset for this static deployment.

## Release verification

Run `python manage.py check --deploy` with production settings and environment, `python manage.py migrate --check` after migration, backend tests with `requirements-dev.txt`, and both frontend builds. Run `pip-audit` in the release pipeline. Check `/api/v1/health/`, public pages, Google login, admin email codes, uploads, private downloads and a Celery job on staging. Enable database backups and test restoration before launch.

Existing local SQLite data and media require a deliberate migration to production storage if they must be retained. Changing storage configuration alone does not transfer files. Database storage is intended for small deployments and shares the database's capacity and backup requirements.
