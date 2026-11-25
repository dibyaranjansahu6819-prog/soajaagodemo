"""Task 1.11 — a member's own notifications. Every query is filtered by the signed-in member.

  GET  member/notifications/             newest first; ?unread=true; count-free pages (<= 100); + unreadCount
  POST member/notifications/<id>/read/   mark one read (idempotent); someone else's or unknown id -> 404
  POST member/notifications/read-all/    mark all of the caller's unread notifications read

Clients cannot create notifications or change their text: no endpoint reads a body, and notifications
are created only by server code through services.notify().
"""
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOnboardedMember
from apps.accounts.views import _no_store
from config.api.pagination import NoCountPagination

from .models import Notification
from .throttles import NotificationReadThrottle, NotificationWriteThrottle


class NotificationSerializer(serializers.Serializer):
    """Read-only. Exactly these fields; the member and read_at are not exposed."""

    id = serializers.IntegerField(read_only=True)
    title = serializers.CharField(read_only=True)
    body = serializers.CharField(read_only=True)
    read = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(read_only=True)

    def get_read(self, notification):
        return notification.read_at is not None


class ListQuerySerializer(serializers.Serializer):
    unread = serializers.ChoiceField(choices=["true"], required=False)


def _own(request):
    return Notification.objects.filter(member__user_id=request.user.pk)


class NotificationListView(APIView):
    permission_classes = [IsOnboardedMember]
    throttle_classes = [NotificationReadThrottle]

    def get(self, request):
        query = ListQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        queryset = _own(request).order_by("-id")
        if "unread" in query.validated_data:
            queryset = queryset.filter(read_at__isnull=True)
        rows, meta = NoCountPagination().paginate(queryset, request)
        return _no_store(Response({
            "results": NotificationSerializer(rows, many=True).data,
            **meta,
            "unread_count": _own(request).filter(read_at__isnull=True).count(),  # this member's rows only
        }))


class NotificationReadView(APIView):
    permission_classes = [IsOnboardedMember]
    throttle_classes = [NotificationWriteThrottle]

    def post(self, request, pk):
        notification = _own(request).filter(pk=pk).first()
        if notification is None:  # not yours and not there look the same
            raise NotFound("Notification not found.")
        if notification.read_at is None:
            # Conditional update: a second, simultaneous request cannot overwrite the first read time.
            Notification.objects.filter(pk=notification.pk, read_at__isnull=True).update(read_at=timezone.now())
            notification.refresh_from_db(fields=["read_at"])
        return _no_store(Response({"id": notification.pk, "read": True, "read_at": notification.read_at}))


class NotificationReadAllView(APIView):
    permission_classes = [IsOnboardedMember]
    throttle_classes = [NotificationWriteThrottle]

    def post(self, request):
        updated = _own(request).filter(read_at__isnull=True).update(read_at=timezone.now())
        return _no_store(Response({"updated": updated}))
