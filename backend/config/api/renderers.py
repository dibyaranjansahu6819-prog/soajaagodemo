from rest_framework.renderers import JSONRenderer

from .casing import camelize


class CamelCaseJSONRenderer(JSONRenderer):
    """Serialises responses with camelCase keys so they match the React types."""

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return super().render(camelize(data), accepted_media_type, renderer_context)
