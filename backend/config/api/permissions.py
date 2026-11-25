from rest_framework.permissions import BasePermission


class DenyAll(BasePermission):
    """Project-wide default permission: refuse everyone.

    Every view must declare its own permission_classes (work plan §4: default-deny). A view
    that forgets returns 403/401 instead of silently being public.
    """

    message = "You do not have permission to perform this action."

    def has_permission(self, request, view):
        return False

    def has_object_permission(self, request, view, obj):
        return False
