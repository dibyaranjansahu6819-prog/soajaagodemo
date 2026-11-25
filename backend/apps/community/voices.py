"""Jaago Voices posts, replies, votes, saves and drafts (task 3.8). Mirrors src/pages/CommunityPage.tsx
and src/data/communityData.ts.

Scale notes: every card number (score, replies, views) is a running counter, so showing the feed never
counts child rows. "Trending" is ranked from a small pool of recent posts and cached for a minute.
"""
import re
from datetime import timedelta

from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.db.models import F, Q
from django.utils import timezone

from apps.accounts.models import Role
from apps.accounts.profiles import avatar_url
from apps.impact.badges import badge_for
from apps.impact.hooks import audit

from . import access as A
from .models import Draft, Post, PostVote, Reply, ReplyLike, SavedPost

MEMBER_LABEL = {"student": "Student", "local": "Local resident", "volunteer": "Volunteer"}
EMPTY_BODY = "No details yet — reply to help shape this idea."  # what the composer shows when the details box is empty
MAX_REPLY_DEPTH = 8       # a reply to a reply to a reply ... stops here
MAX_REPLIES_SHOWN = 300   # one thread never sends more than this
MAX_DRAFTS = 20
TREND_POOL_DAYS, TREND_POOL_SIZE = 30, 3000
TREND_CACHE_SECONDS = 60
VIEW_WINDOW = 3600        # one view per reader per post per hour

# What a browser reads as the start of a tag: "<" straight away followed by a letter, "/", "!" or "?".
# So "a < b" and "5 < 6" are fine, but "<b>", "</div>" and "<!--" are not.
TAG = re.compile(r"<[a-zA-Z/!?]")


class VoicesError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


def plain_text(value: str, multiline=False) -> str:
    """Posts are plain text. No HTML tags and no control characters (a lone < or > is fine)."""
    if TAG.search(value):
        raise VoicesError("Use plain text only. HTML is not allowed.")
    allowed = "\n\t" if multiline else ""
    if any(ord(ch) < 32 and ch not in allowed for ch in value):
        raise VoicesError("That text has characters that are not allowed.")
    return value


# ----------------------------------------------------------------------------- JSON

def _badge(m, now) -> str:
    return "Admin" if m.user.role == Role.MAIN_ADMIN else badge_for(m.semester, m.joined_at, now)["name"]


def _who(m, now) -> dict:
    return {"author": m.name, "avatar": avatar_url(m), "org": m.college or MEMBER_LABEL.get(m.member_type, "Member"), "badge": _badge(m, now)}


def _hours_ago(created, now) -> float:
    return round(max(0.0, (now - created).total_seconds() / 3600), 1)


def post_json(p, now=None) -> dict:
    """A card in the feed (the frontend's `Discussion`). Expects `p.author.user` to be loaded."""
    now = now or timezone.now()
    return {
        "id": p.id, "kind": p.kind, "theme": p.theme, "title": p.title, "excerpt": p.body, **_who(p.author, now),
        "upvotes": p.score, "replies": p.replies_count, "views": p.views, "shares": p.shares,
        "hoursAgo": _hours_ago(p.created_at, now), "createdAt": p.created_at.isoformat(), "resolved": p.resolved,
    }


def reply_json(r, now=None) -> dict:
    now = now or timezone.now()
    return {"id": r.id, "parentId": r.parent_id, "text": r.body, **_who(r.author, now), "likes": r.likes,
            "hoursAgo": _hours_ago(r.created_at, now), "createdAt": r.created_at.isoformat(), "children": []}


def posts_by_id(ids):
    """Visible posts in the order of `ids`."""
    found = Post.objects.filter(pk__in=ids, hidden=False).select_related("author__user").in_bulk()
    return [found[i] for i in ids if i in found]


# ----------------------------------------------------------------------------- reading

def visible_posts(theme="", kind="", q=""):
    qs = Post.objects.filter(hidden=False)
    if theme:
        qs = qs.filter(theme=theme)
    if kind:
        qs = qs.filter(kind=kind)
    q = (q or "").strip()[:60]
    if q:
        qs = qs.filter(Q(title__icontains=q) | Q(body__icontains=q) | Q(author__name__icontains=q))
    return qs


def trending_ids(theme="", kind="", q="") -> list:
    """Post ids, best first, ranked like the frontend: upvotes / (hours since posted + 2) ** 0.6.
    Ranked from the last 30 days' posts (at most 3000), and cached for a minute when there is no search."""
    key = f"voices:trend:{theme}:{kind}"
    if not q:
        cached = cache.get(key)
        if cached is not None:
            return cached
    now = timezone.now()
    pool = (visible_posts(theme, kind, q).filter(created_at__gte=now - timedelta(days=TREND_POOL_DAYS))
            .order_by("-created_at").values_list("id", "score", "created_at")[:TREND_POOL_SIZE])
    ranked = sorted(pool, key=lambda r: -(r[1] / ((now - r[2]).total_seconds() / 3600 + 2) ** 0.6))
    ids = [r[0] for r in ranked]
    if not q:
        cache.set(key, ids, TREND_CACHE_SECONDS)
    return ids


SORTS = {"trending", "latest", "popular", "viewed"}
ORDER = {"latest": ("-created_at", "-id"), "popular": ("-score", "-created_at", "-id"), "viewed": ("-views", "-created_at", "-id")}


def replies_tree(post) -> list:
    """The thread as nested replies. A hidden reply takes its answers down with it."""
    now = timezone.now()
    rows = list(post.replies.filter(hidden=False).select_related("author__user")[:MAX_REPLIES_SHOWN])
    nodes = {r.id: reply_json(r, now) for r in rows}
    roots = []
    for r in rows:  # oldest first, so a parent always comes before its answers
        if r.parent_id is None:
            roots.append(nodes[r.id])
        elif r.parent_id in nodes:
            nodes[r.parent_id]["children"].append(nodes[r.id])
    return roots


def highlights(now=None) -> dict:
    """The landing page's Community Spotlight (top 3 of the week) and Idea of the Week."""
    now = now or timezone.now()
    week = visible_posts().filter(created_at__gte=now - timedelta(days=7)).select_related("author__user")
    top = list(week.order_by("-score", "-created_at")[:3])
    idea = week.filter(kind=Post.Kind.IDEA_PITCH).order_by("-score", "-created_at").first()
    return {"spotlight": [post_json(p, now) for p in top], "ideaOfWeek": post_json(idea, now) if idea else None}


def register_view(post, who: str) -> bool:
    """Counts a view, once per reader per post per hour, so a refresh loop cannot inflate it."""
    if not cache.add(f"voices:view:{post.pk}:{who}", 1, VIEW_WINDOW):
        return False
    Post.objects.filter(pk=post.pk).update(views=F("views") + 1)
    return True


# ----------------------------------------------------------------------------- writing

def create_post(user, member, kind, theme, title, excerpt, draft_id=None) -> Post:
    """Publishes a post. The member must be trusted, under today's limit, and not repeating themselves."""
    title = plain_text(title.strip())
    excerpt = plain_text(excerpt.strip(), multiline=True)
    if len(title) < 3:
        raise VoicesError("Give the post a title of at least 3 characters.")
    access = A.evaluate(user, member)
    A.require(access, "post")
    day_ago = timezone.now() - timedelta(days=1)
    if Post.objects.filter(author=member, created_at__gte=day_ago, title__iexact=title).exists():
        raise VoicesError("You already posted this today.", 409)
    with transaction.atomic():
        A.take_slot(member, "posts", access["limits"]["posts"])
        post = Post.objects.create(author=member, kind=kind, theme=theme, title=title, body=excerpt or EMPTY_BODY, score=1)
        PostVote.objects.create(post=post, member=member, value=1)  # the author's own up vote, so a new post shows 1
        if draft_id:
            Draft.objects.filter(pk=draft_id, member=member).delete()
        audit(user, "voices.post", f"post={post.pk}")
    return post


def create_reply(user, member, post, text, parent_id=None) -> Reply:
    text = plain_text(text.strip(), multiline=True)
    if not text:
        raise VoicesError("Write a reply first.")
    if post.hidden:
        raise VoicesError("Post not found.", 404)
    parent = None
    if parent_id is not None:
        parent = Reply.objects.filter(pk=parent_id, post=post, hidden=False).first()
        if parent is None:
            raise VoicesError("The reply you are answering was not found.", 404)
        if parent.depth + 1 > MAX_REPLY_DEPTH:
            raise VoicesError(f"Replies can only go {MAX_REPLY_DEPTH} levels deep.")
    access = A.evaluate(user, member)
    A.require(access, "reply")
    with transaction.atomic():
        A.take_slot(member, "replies", access["limits"]["replies"])
        reply = Reply.objects.create(post=post, parent=parent, depth=(parent.depth + 1) if parent else 0, author=member, body=text)
        Post.objects.filter(pk=post.pk).update(replies_count=F("replies_count") + 1)
        audit(user, "voices.reply", f"reply={reply.pk} post={post.pk}")
    return reply


def set_vote(member, post, value: int) -> int:
    """Sets the member's vote on a post to +1, -1 or 0 (none). Safe to repeat. Returns the post's new score."""
    if post.hidden:
        raise VoicesError("Post not found.", 404)
    for _ in range(2):  # a double tap can race on the first vote; the second pass sees the winner's row
        try:
            with transaction.atomic():
                row = PostVote.objects.select_for_update().filter(post=post, member=member).first()
                old = row.value if row else 0
                if value == old:
                    break
                if value == 0:
                    row.delete()
                elif row:
                    PostVote.objects.filter(pk=row.pk).update(value=value)
                else:
                    PostVote.objects.create(post=post, member=member, value=value)
                Post.objects.filter(pk=post.pk).update(score=F("score") + (value - old))
            break
        except IntegrityError:
            continue
    return Post.objects.values_list("score", flat=True).get(pk=post.pk)


def set_like(member, reply, liked: bool) -> int:
    """Likes or unlikes a reply. Safe to repeat. Returns the reply's new like count."""
    if reply.hidden or reply.post.hidden:
        raise VoicesError("Reply not found.", 404)
    for _ in range(2):
        try:
            with transaction.atomic():
                row = ReplyLike.objects.select_for_update().filter(reply=reply, member=member).first()
                if liked and row is None:
                    ReplyLike.objects.create(reply=reply, member=member)
                    Reply.objects.filter(pk=reply.pk).update(likes=F("likes") + 1)
                elif not liked and row is not None:
                    row.delete()
                    Reply.objects.filter(pk=reply.pk).update(likes=F("likes") - 1)
            break
        except IntegrityError:
            continue
    return Reply.objects.values_list("likes", flat=True).get(pk=reply.pk)


def set_saved(member, post, saved: bool) -> None:
    if post.hidden:
        raise VoicesError("Post not found.", 404)
    if saved:
        SavedPost.objects.get_or_create(member=member, post=post)
    else:
        SavedPost.objects.filter(member=member, post=post).delete()


def create_draft(member, kind, theme, title, excerpt) -> Draft:
    title = plain_text(title.strip())
    if not title:
        raise VoicesError("Give the draft a title.")
    if Draft.objects.filter(member=member).count() >= MAX_DRAFTS:
        raise VoicesError(f"You can keep at most {MAX_DRAFTS} drafts.", 409)
    return Draft.objects.create(member=member, kind=kind, theme=theme, title=title, body=plain_text(excerpt.strip(), multiline=True))


# ----------------------------------------------------------------------------- people, new posts, pulse

def people_directory(q="") -> "QuerySet":
    """The People Directory: members who may post in Voices (trusted, agreed to the disclaimer, not muted).
    Names, photos, college and badge only. Never JAAGO IDs, contact details or registration numbers."""
    from apps.accounts import disclaimer as D
    from apps.accounts.models import TrustRecord

    from . import trust as T
    from .models import Mute
    from .rules import MIN_OFFLINE_ACTIVITIES

    qs = (T.with_offline(TrustRecord.objects.filter(member__user__is_active=True)).filter(revoked=False)
          .filter(Q(vouched_by__role=Role.MAIN_ADMIN) | Q(offline__gte=MIN_OFFLINE_ACTIVITIES))
          .filter(member__disclaimer_acceptances__version=D.current_version())
          # an explicit subquery: excluding through the join would also drop members who have no mute rows at all
          .exclude(member_id__in=Mute.objects.filter(lifted_at__isnull=True).values("member_id")))
    q = (q or "").strip()[:60]
    if q:
        qs = qs.filter(Q(member__name__icontains=q) | Q(member__college__icontains=q))
    return qs.select_related("member__user").order_by("member__name", "member_id")


def person_json(t, now=None) -> dict:
    m = t.member
    return {"id": m.pk, "name": m.name, "avatar": avatar_url(m), "org": m.college or MEMBER_LABEL.get(m.member_type, "Member"), "badge": _badge(m, now or timezone.now())}


NEW_POSTS_SHOWN = 20     # the pill carries up to this many posts, newest first
NEW_POSTS_COUNTED = 100  # and counts up to this many ("100+")


def new_posts_since(after_id, theme="", kind="") -> dict:
    """What arrived while the reader was reading: posts newer than `after_id` (the newest post they have)."""
    now = timezone.now()
    qs = visible_posts(theme, kind).filter(pk__gt=after_id)
    counted = len(qs.values_list("pk", flat=True)[:NEW_POSTS_COUNTED + 1])
    posts = list(qs.select_related("author__user").order_by("-pk")[:NEW_POSTS_SHOWN])
    return {"count": min(counted, NEW_POSTS_COUNTED), "more": counted > NEW_POSTS_COUNTED, "posts": [post_json(p, now) for p in posts]}


PULSE_RECENT = 6


def pulse() -> dict:
    """Real numbers for the Voices pulse strip: members writing today, posts and replies today, and who did what lately."""
    from django.db.models import Count, Sum
    from django.db.models.functions import Coalesce

    from .models import DailyUsage

    now = timezone.now()
    today = DailyUsage.objects.filter(day=timezone.localdate()).aggregate(
        writers=Count("id", filter=Q(posts__gt=0) | Q(replies__gt=0)), posts=Coalesce(Sum("posts"), 0), replies=Coalesce(Sum("replies"), 0))
    events = [{"verb": "posted", "who": p.author.name, "avatar": avatar_url(p.author), "title": p.title, "at": p.created_at}
              for p in Post.objects.filter(hidden=False).select_related("author")[:PULSE_RECENT]]
    events += [{"verb": "replied to", "who": r.author.name, "avatar": avatar_url(r.author), "title": r.post.title, "at": r.created_at}
               for r in Reply.objects.filter(hidden=False, post__hidden=False).select_related("author", "post").order_by("-created_at", "-id")[:PULSE_RECENT]]
    events.sort(key=lambda e: e["at"], reverse=True)
    return {"writingToday": today["writers"], "postsToday": today["posts"], "repliesToday": today["replies"],
            "recent": [{**e, "at": e["at"].isoformat(), "hoursAgo": _hours_ago(e["at"], now)} for e in events[:PULSE_RECENT]]}
