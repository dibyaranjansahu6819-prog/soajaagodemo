"""
Keeps the public API cacheable by a CDN (task 2.2).

Django's SessionMiddleware / CsrfViewMiddleware add "Vary: Cookie" to any response whose
request carried a cookie. The public endpoints never read the session (no authentication
classes, AllowAny, GET only) and never set cookies, so their content does not depend on the
Cookie header. Leaving the header in would make a CDN keep one copy per cookie value, so
this middleware removes it for /api/v1/public/ only. Every other path is untouched.

For the same reason it drops any cookie set on a public response. CsrfViewMiddleware
replaces a malformed csrftoken cookie with a new one even for csrf-exempt views, and a
"Cache-Control: public" response carrying Set-Cookie must never reach a shared cache.

It must be first in MIDDLEWARE: a first middleware sees the response last, after the
session and CSRF middleware have added their headers.
"""
PUBLIC_PREFIX = "/api/v1/public/"


class PublicNoVaryCookieMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if not request.path.startswith(PUBLIC_PREFIX):
            return response
        response.cookies.clear()
        if response.has_header("Set-Cookie"):
            del response["Set-Cookie"]
        if response.has_header("Vary"):
            kept = [p.strip() for p in response["Vary"].split(",")
                    if p.strip() and p.strip().lower() != "cookie"]
            if kept:
                response["Vary"] = ", ".join(kept)
            else:
                del response["Vary"]
        return response
