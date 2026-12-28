"""Static checks of the Docker build files (work plan v3 section 5: secrets only in the environment, run pip-audit before release).

These read the files only: they do NOT build an image (Docker is not required to run the test suite)."""
import re
from pathlib import Path

from django.test import SimpleTestCase

BACKEND = Path(__file__).resolve().parents[2]


def dockerfile() -> str:
    return (BACKEND / "Dockerfile").read_text(encoding="utf-8")


class DockerfileTests(SimpleTestCase):
    def test_python_3_12_base_image_is_kept(self):
        self.assertRegex(dockerfile(), r"(?m)^FROM python:3\.12-slim\s*$")

    def test_dependencies_come_from_the_hashed_lockfile(self):
        text = dockerfile()
        self.assertIn("COPY requirements.lock .", text)
        self.assertRegex(text, r"pip install --require-hashes -r requirements\.lock")
        self.assertNotRegex(text, r"(?m)^\s*(RUN\s+)?pip install -r requirements\.txt")

    def test_pip_is_upgraded_to_26_2_or_newer_before_the_install(self):
        text = dockerfile()
        upgrade = re.search(r'pip install --upgrade "pip>=26\.2"', text)
        install = re.search(r"pip install --require-hashes", text)
        self.assertIsNotNone(upgrade)
        self.assertLess(upgrade.start(), install.start())

    def test_pip_is_not_an_application_requirement(self):
        for name in ("requirements.txt", "requirements.lock"):
            lines = (BACKEND / name).read_text(encoding="utf-8").splitlines()
            self.assertFalse([l for l in lines if re.match(r"(?i)^pip([=<>~! ]|$)", l)], name)

    def test_security_settings_are_preserved(self):
        text = dockerfile()
        self.assertIn("USER app", text)  # gunicorn runs as a non-root user
        self.assertIn("--uid 10001", text)
        self.assertIn("PYTHONDONTWRITEBYTECODE=1", text)
        self.assertIn('CMD ["./docker-entrypoint.sh"]', text)
        entrypoint = (BACKEND / "docker-entrypoint.sh").read_text(encoding="utf-8")
        self.assertIn('exec gunicorn config.wsgi:application -c gunicorn.conf.py', entrypoint)

    def test_no_secrets_are_copied_into_the_image(self):
        self.assertNotRegex(dockerfile(), r"(?i)COPY\s+\S*\.env")
        ignore = (BACKEND / ".dockerignore").read_text(encoding="utf-8").splitlines()
        for needed in (".env", ".env.*", "load_tests/", "backups/", "*.dump", "*.sqlite3", "media/"):
            self.assertIn(needed, ignore)
        self.assertNotIn("requirements.lock", ignore)  # the build needs it

    def test_the_lockfile_exists_and_is_fully_hashed(self):
        lock = (BACKEND / "requirements.lock").read_text(encoding="utf-8")
        pins = re.findall(r"(?m)^[A-Za-z0-9_.\-]+(?:\[[^\]]*\])?==", lock)
        self.assertGreaterEqual(len(pins), 40)
        self.assertGreaterEqual(lock.count("--hash=sha256:"), len(pins))  # every pin has at least one hash
