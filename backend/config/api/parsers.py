from rest_framework.parsers import JSONParser

from .casing import underscoreize


class CamelCaseJSONParser(JSONParser):
    """Reads camelCase request bodies and hands serializers snake_case keys.

    Multipart bodies (poster upload) are parsed by DRF's MultiPartParser and are NOT converted:
    send those form fields in snake_case.
    """

    def parse(self, stream, media_type=None, parser_context=None):
        return underscoreize(super().parse(stream, media_type, parser_context))
