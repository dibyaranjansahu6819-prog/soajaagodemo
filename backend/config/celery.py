"""Celery application. Start a worker with:  celery -A config worker -l info

Configuration only (Task 1.1). Each app owner adds their own tasks in apps/<app>/tasks.py;
Celery finds them automatically.
"""
import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings_dev")

app = Celery("soajaago")
app.config_from_object("django.conf:settings", namespace="CELERY")  # reads the CELERY_* settings
app.autodiscover_tasks()
