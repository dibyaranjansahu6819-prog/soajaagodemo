#!/bin/sh
# Runs on every container start before the server: applies migrations and makes sure the
# main admin (MAIN_ADMIN_EMAIL) exists, then hands off to gunicorn. Needed on hosts (like
# Render's free plan) that give no shell to run these by hand.
set -e

python manage.py migrate --noinput
python manage.py ensure_main_admin

exec gunicorn config.wsgi:application -c gunicorn.conf.py
