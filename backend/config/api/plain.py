"""A base view that keeps its JSON exactly as written, with no key renaming.

The project default (config.api.renderers / parsers) converts keys between camelCase and snake_case. Person 3's
and Person 2's views were written with camelCase names everywhere (serializer fields, hand-built dictionaries) and
carry free-form documents (the Learn tab's progress, About/Why copy) whose keys must not be touched, so they use this
base. Person 1's views keep the default. Moving everyone to one convention is a decision for the project owner.
"""
from rest_framework.parsers import JSONParser
from rest_framework.renderers import JSONRenderer
from rest_framework.views import APIView


class PlainAPIView(APIView):
    parser_classes = [JSONParser]
    renderer_classes = [JSONRenderer]
