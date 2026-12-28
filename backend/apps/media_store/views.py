import mimetypes

from django.core import signing
from django.http import FileResponse, Http404
from django.views.decorators.http import require_safe

from .storage import DatabaseStorage, NAME_RE, PRIVATE_TTL, SIGNING_SALT

# Avoid serving active user content as executable pages on the API origin.
INLINE_TYPES = {
    "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf",
    "video/mp4", "video/webm", "audio/mpeg",
}


def serve_file(name, private):
    if not NAME_RE.fullmatch(name):
        raise Http404
    try:
        file = DatabaseStorage(private=private).open(name)
    except FileNotFoundError:
        raise Http404 from None
    content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
    inline = content_type in INLINE_TYPES
    response = FileResponse(file, content_type=content_type if inline else "application/octet-stream",
                           as_attachment=not inline, filename=name)
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    response["Cache-Control"] = "private, no-store" if private else "public, max-age=3600"
    return response


@require_safe
def public_file(request, name):
    return serve_file(name, False)


@require_safe
def private_file(request, token):
    try:
        name = signing.loads(token, salt=SIGNING_SALT, max_age=PRIVATE_TTL)
    except signing.BadSignature:
        raise Http404 from None
    if not isinstance(name, str):
        raise Http404
    return serve_file(name, True)
