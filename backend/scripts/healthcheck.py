"""Container health probe: exits 0 when GET /api/v1/health/ answers 200.

Used by docker-compose.yml. It sends the first ALLOWED_HOSTS entry as the Host header so the
probe passes Django's host check, and it talks plain HTTP to localhost (the health path is
exempt from the HTTPS redirect in settings_prod.py).
"""
import os
import sys
import urllib.error
import urllib.request

port = os.environ.get("PORT", "8000")
hosts = [h.strip() for h in os.environ.get("ALLOWED_HOSTS", "localhost").split(",") if h.strip()]
request = urllib.request.Request(
    f"http://127.0.0.1:{port}/api/v1/health/",
    headers={"Host": hosts[0] if hosts else "localhost"},
)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # a redirect means the HTTPS exemption is broken: report unhealthy


try:
    opener = urllib.request.build_opener(_NoRedirect)
    with opener.open(request, timeout=3) as response:
        sys.exit(0 if response.status == 200 else 1)
except (urllib.error.URLError, OSError):
    sys.exit(1)