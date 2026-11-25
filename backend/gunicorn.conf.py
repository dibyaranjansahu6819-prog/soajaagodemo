"""Gunicorn settings. Stateless workers: run at least two app instances behind the load balancer
so one can restart without downtime (work plan v3 §4)."""
import multiprocessing
import os

bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"

workers = int(os.environ.get("WEB_CONCURRENCY", min(multiprocessing.cpu_count() * 2 + 1, 9)))
threads = int(os.environ.get("GUNICORN_THREADS", "2"))
worker_class = "gthread"

timeout = 30
graceful_timeout = 30
keepalive = 5

# Recycle workers to contain slow memory growth; jitter stops them all restarting at once.
max_requests = 2000
max_requests_jitter = 200

# Which proxy addresses may set X-Forwarded-* headers. Keep it tight: set to your proxy/LB range.
forwarded_allow_ips = os.environ.get("FORWARDED_ALLOW_IPS", "127.0.0.1")

# Logs go to stdout/stderr (collected by Docker). Never log headers, cookies or request bodies.
accesslog = "-"
errorlog = "-"
access_log_format = '%(h)s "%(r)s" %(s)s %(b)s %(L)ss'

# A temp dir in memory keeps heartbeat files off slow container disks.
worker_tmp_dir = "/dev/shm"
