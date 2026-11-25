"""Jaago Voices endpoints (task 3.8). Reading is public; everything else needs a signed-in member."""
from django.utils import timezone
from django.utils.cache import patch_cache_control
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.pagination import LimitOffsetPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, ScopedRateThrottle, UserRateThrottle
from config.api.plain import PlainAPIView as APIView

from . import access as A
from . import voices as V
from .models import Draft, Post, PostVote, Reply, ReplyLike, Report, SavedPost
from .permissions import IsVoicesMember


class FeedPage(LimitOffsetPagination):
    default_limit = 20
    max_limit = 50


def fail(e):
    """A VoicesError or AccessDenied as the standard {"error": ...} answer."""
    return Response({"error": e.message}, status=e.status)


def public(response, seconds=15):
    patch_cache_control(response, public=True, max_age=seconds)
    return response


# ============================================================================ public reading

class PublicView(APIView):
    """Nothing here depends on who asks, so no session lookup per visitor and it can be cached for seconds."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle]


class FeedView(PublicView):
    """GET community/posts/?sort=trending|latest|popular|viewed&theme=Education&kind=Question&q=text&limit=&offset="""

    def get(self, request):
        p = request.query_params
        sort, theme, kind = p.get("sort", "trending"), p.get("theme", ""), p.get("kind", "")
        theme = "" if theme == "all" else theme
        if sort not in V.SORTS:
            return Response({"error": "sort must be trending, latest, popular or viewed."}, status=400)
        if theme and theme not in Post.Theme.values:
            return Response({"error": "Unknown theme."}, status=400)
        if kind and kind not in Post.Kind.values:
            return Response({"error": "Unknown kind."}, status=400)
        paginator = FeedPage()
        q = p.get("q", "")
        if sort == "trending":
            ids = paginator.paginate_queryset(V.trending_ids(theme, kind, q), request)
            items = V.posts_by_id(ids)
        else:
            qs = V.visible_posts(theme, kind, q).select_related("author__user").order_by(*V.ORDER[sort])
            items = paginator.paginate_queryset(qs, request)
        return public(paginator.get_paginated_response([V.post_json(x) for x in items]))


class HighlightsView(PublicView):
    """GET community/highlights/ -> the landing page's Community Spotlight and the Idea of the Week"""

    def get(self, request):
        return public(Response(V.highlights()), 60)


class PostDetailView(PublicView):
    def get(self, request, pk):
        post = Post.objects.filter(pk=pk, hidden=False).select_related("author__user").first()
        if post is None:
            return Response({"error": "Post not found."}, status=404)
        return public(Response(V.post_json(post)))


class PostViewCountView(PublicView):
    """POST community/posts/<id>/view/ : count a view (once per reader per hour)."""

    def post(self, request, pk):
        post = Post.objects.filter(pk=pk, hidden=False).first()
        if post is None:
            return Response({"error": "Post not found."}, status=404)
        who = f"u{request.user.pk}" if request.user.is_authenticated else f"ip{request.META.get('REMOTE_ADDR', '?')}"
        return Response({"counted": V.register_view(post, who)})


class ThreadView(PublicView):
    """GET community/posts/<id>/replies/ -> the thread, nested like the frontend's Reply type"""

    def get(self, request, pk):
        post = Post.objects.filter(pk=pk, hidden=False).first()
        if post is None:
            return Response({"error": "Post not found."}, status=404)
        return public(Response({"replies": V.replies_tree(post), "total": post.replies_count}))


# ============================================================================ the signed-in member

class MemberView(APIView):
    permission_classes = [IsVoicesMember]
    throttle_classes = [UserRateThrottle]

    @property
    def me(self):
        return self.request.user.member_profile


class MemberWriteView(MemberView):
    throttle_classes = [UserRateThrottle, ScopedRateThrottle]
    throttle_scope = "member-write"


class AccessView(APIView):
    """GET community/access/ : what this person may do in Voices, and which steps are left. Visitors get `visitor`."""

    permission_classes = [AllowAny]
    throttle_classes = [UserRateThrottle]

    def get(self, request):
        u = request.user
        if not IsVoicesMember().has_permission(request, self):
            return Response(A.visitor_access())
        return Response(A.evaluate(u, u.member_profile))


class PostIn(serializers.Serializer):
    kind = serializers.ChoiceField(choices=Post.Kind.values)
    theme = serializers.ChoiceField(choices=Post.Theme.values)
    title = serializers.CharField(max_length=120)
    excerpt = serializers.CharField(max_length=600, allow_blank=True, default="")
    draftId = serializers.IntegerField(required=False, min_value=1)


class ReplyIn(serializers.Serializer):
    text = serializers.CharField(max_length=400)
    parentId = serializers.IntegerField(required=False, min_value=1)


@api_view(["GET", "POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def posts_entry(request):
    """community/posts/ : GET is the public feed, POST publishes (a signed-in, trusted member)."""
    return (CreatePostView if request.method == "POST" else FeedView).as_view()(request._request)


@api_view(["GET", "POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def replies_entry(request, pk):
    """community/posts/<id>/replies/ : GET is the public thread, POST replies."""
    return (CreateReplyView if request.method == "POST" else ThreadView).as_view()(request._request, pk=pk)


class CreatePostView(MemberWriteView):
    """POST community/posts/ {"kind": "Idea Pitch", "theme": "Education", "title": "...", "excerpt": "...", "draftId": 3}"""

    def post(self, request):
        s = PostIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            post = V.create_post(request.user, self.me, d["kind"], d["theme"], d["title"], d["excerpt"], d.get("draftId"))
        except (V.VoicesError, A.AccessDenied) as e:
            return fail(e)
        post = Post.objects.select_related("author__user").get(pk=post.pk)
        return Response({"post": V.post_json(post), "access": A.evaluate(request.user, self.me)}, status=201)


class CreateReplyView(MemberWriteView):
    """POST community/posts/<id>/replies/ {"text": "...", "parentId": 12}"""

    def post(self, request, pk):
        s = ReplyIn(data=request.data)
        s.is_valid(raise_exception=True)
        post = Post.objects.filter(pk=pk).first()
        if post is None:
            return Response({"error": "Post not found."}, status=404)
        try:
            reply = V.create_reply(request.user, self.me, post, s.validated_data["text"], s.validated_data.get("parentId"))
        except (V.VoicesError, A.AccessDenied) as e:
            return fail(e)
        reply = Reply.objects.select_related("author__user").get(pk=reply.pk)
        return Response({"reply": V.reply_json(reply), "access": A.evaluate(request.user, self.me)}, status=201)


class VoteIn(serializers.Serializer):
    value = serializers.ChoiceField(choices=[-1, 0, 1])


class VoteView(MemberWriteView):
    """POST community/posts/<id>/vote/ {"value": 1} (1 up, -1 down, 0 to take it back). Any signed-in member."""

    def post(self, request, pk):
        s = VoteIn(data=request.data)
        s.is_valid(raise_exception=True)
        post = Post.objects.filter(pk=pk).first()
        if post is None:
            return Response({"error": "Post not found."}, status=404)
        try:
            score = V.set_vote(self.me, post, s.validated_data["value"])
        except V.VoicesError as e:
            return fail(e)
        return Response({"upvotes": score, "myVote": s.validated_data["value"]})


class LikeIn(serializers.Serializer):
    liked = serializers.BooleanField()


class LikeView(MemberWriteView):
    """POST community/replies/<id>/like/ {"liked": true}"""

    def post(self, request, pk):
        s = LikeIn(data=request.data)
        s.is_valid(raise_exception=True)
        reply = Reply.objects.select_related("post").filter(pk=pk).first()
        if reply is None:
            return Response({"error": "Reply not found."}, status=404)
        try:
            likes = V.set_like(self.me, reply, s.validated_data["liked"])
        except V.VoicesError as e:
            return fail(e)
        return Response({"likes": likes, "liked": s.validated_data["liked"]})


class SaveIn(serializers.Serializer):
    saved = serializers.BooleanField()


class SaveView(MemberWriteView):
    """POST community/posts/<id>/save/ {"saved": true}"""

    def post(self, request, pk):
        s = SaveIn(data=request.data)
        s.is_valid(raise_exception=True)
        post = Post.objects.filter(pk=pk).first()
        if post is None:
            return Response({"error": "Post not found."}, status=404)
        try:
            V.set_saved(self.me, post, s.validated_data["saved"])
        except V.VoicesError as e:
            return fail(e)
        return Response({"saved": s.validated_data["saved"]})


class SavedListView(MemberView):
    """GET community/saved/ : my saved posts, newest saved first"""

    def get(self, request):
        qs = SavedPost.objects.filter(member=self.me, post__hidden=False).select_related("post__author__user").order_by("-created_at", "-id")
        paginator = FeedPage()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response([V.post_json(s.post) for s in page])


class DraftIn(serializers.Serializer):
    kind = serializers.ChoiceField(choices=Post.Kind.values)
    theme = serializers.ChoiceField(choices=Post.Theme.values)
    title = serializers.CharField(max_length=120)
    excerpt = serializers.CharField(max_length=600, allow_blank=True, default="")


def draft_json(d) -> dict:
    return {"id": d.id, "kind": d.kind, "theme": d.theme, "title": d.title, "excerpt": d.body, "createdAt": d.created_at.isoformat()}


class DraftsView(MemberWriteView):
    """GET community/drafts/ : "My Drafts".  POST community/drafts/ : save one instead of publishing."""

    def get(self, request):
        return Response({"drafts": [draft_json(d) for d in Draft.objects.filter(member=self.me)[:V.MAX_DRAFTS]]})

    def post(self, request):
        s = DraftIn(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            draft = V.create_draft(self.me, d["kind"], d["theme"], d["title"], d["excerpt"])
        except V.VoicesError as e:
            return fail(e)
        return Response(draft_json(draft), status=201)


class DraftDeleteView(MemberWriteView):
    def delete(self, request, pk):
        deleted, _ = Draft.objects.filter(pk=pk, member=self.me).delete()
        return Response(status=204) if deleted else Response({"error": "Draft not found."}, status=404)


class MyStateView(MemberView):
    """GET community/me/state/ : what to highlight on the feed for this member (my votes, likes, saved posts)."""

    def get(self, request):
        me = self.me
        votes = PostVote.objects.filter(member=me).order_by("-id").values_list("post_id", "value")[:500]
        return Response({
            "votes": {str(pid): v for pid, v in votes},
            "likes": list(ReplyLike.objects.filter(member=me).order_by("-id").values_list("reply_id", flat=True)[:500]),
            "saved": list(SavedPost.objects.filter(member=me).order_by("-id").values_list("post_id", flat=True)[:500]),
            "drafts": Draft.objects.filter(member=me).count(),
            # "You already reported this": the items I reported, as "post:12" or "reply:5"
            "reported": [f"post:{p}" if p else f"reply:{r}" for p, r in
                         Report.objects.filter(reporter=me).order_by("-id").values_list("post_id", "reply_id")[:500]],
        })


# ============================================================================ people, new posts, pulse

class PeopleView(MemberView):
    """GET community/people/?q=&limit=&offset= : the People Directory (signed-in members only)."""

    def get(self, request):
        paginator = FeedPage()
        page = paginator.paginate_queryset(V.people_directory(request.query_params.get("q", "")), request)
        now = timezone.now()
        return paginator.get_paginated_response([V.person_json(t, now) for t in page])


class NewPostsView(PublicView):
    """GET community/posts/new/?after=<newest post id you have>&theme=&kind= : the "N new posts" pill.
    Poll it every 20 seconds or so; it is cheap and the same for everybody."""

    def get(self, request):
        p = request.query_params
        after, theme, kind = p.get("after", ""), p.get("theme", ""), p.get("kind", "")
        theme = "" if theme == "all" else theme
        if not (after.isascii() and after.isdigit()):
            return Response({"error": "after must be the id of the newest post you have (0 if none)."}, status=400)
        if theme and theme not in Post.Theme.values:
            return Response({"error": "Unknown theme."}, status=400)
        if kind and kind not in Post.Kind.values:
            return Response({"error": "Unknown kind."}, status=400)
        return public(Response(V.new_posts_since(int(after), theme, kind)), 10)


class PulseView(PublicView):
    """GET community/pulse/ : real numbers and recent activity for the Voices pulse strip."""

    def get(self, request):
        return public(Response(V.pulse()), 30)
