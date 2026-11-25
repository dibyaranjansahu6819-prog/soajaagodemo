"""Health / readiness endpoint (Task 1.1). Needs Django:  python manage.py test config"""
from unittest import mock

from django.test import TestCase
from rest_framework.test import APIClient


class HealthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_ok_when_database_and_cache_work_and_no_login_needed(self):
        res = self.client.get("/api/v1/health/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "ok"})
        self.assertEqual(res["Cache-Control"], "no-store")

    def test_unavailable_when_database_is_down(self):
        with mock.patch("config.views._database_ok", return_value=False):
            res = self.client.get("/api/v1/health/")
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json(), {"status": "unavailable"})

    def test_unavailable_when_redis_is_down_and_error_text_never_leaks(self):
        boom = Exception("redis://:supersecret@internal-host:6379 refused")
        with mock.patch("config.views.cache") as fake_cache:
            fake_cache.set.side_effect = boom
            res = self.client.get("/api/v1/health/")
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json(), {"status": "unavailable"})
        self.assertNotIn(b"supersecret", res.content)
        self.assertNotIn(b"internal-host", res.content)

    def test_database_error_text_never_leaks(self):
        with mock.patch("config.views.connections") as connections:
            connections.__getitem__.return_value.cursor.side_effect = Exception("password=hunter2 host=db.internal")
            res = self.client.get("/api/v1/health/")
        self.assertEqual(res.status_code, 503)
        self.assertNotIn(b"hunter2", res.content)
