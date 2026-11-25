"""Jaago Voices: polls (3.10), Voices-only trust extras (3.13: revocation and voucher flags), posts, reports and moderation.

Who is trusted and who accepted the disclaimer are Person 1's tables (apps/accounts)."""
from django.conf import settings
from django.db import models
from django.db.models import F, Q


class Poll(models.Model):
    question = models.CharField(max_length=200)
    set_by = models.CharField(max_length=40, default="Admin")  # shown as "Set by Admin"
    is_live = models.BooleanField(default=True)                # an admin can end a poll early
    ends_at = models.DateTimeField(null=True, blank=True)      # a poll also ends by itself at this time
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class PollOption(models.Model):
    class Tone(models.TextChoices):  # the four option colours the poll card knows
        GREEN = "green"
        PINK = "pink"
        BLUE = "blue"
        YELLOW = "yellow"

    poll = models.ForeignKey(Poll, on_delete=models.CASCADE, related_name="options")
    label = models.CharField(max_length=60)
    emoji = models.CharField(max_length=8, blank=True)
    tone = models.CharField(max_length=6, choices=Tone.choices, default=Tone.GREEN)
    position = models.PositiveSmallIntegerField(default=0)
    # Kept up to date on every vote, so showing results never counts the vote table.
    votes = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]


class PollVote(models.Model):
    poll = models.ForeignKey(Poll, on_delete=models.CASCADE, related_name="poll_votes")
    option = models.ForeignKey(PollOption, on_delete=models.CASCADE, related_name="+")
    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="poll_votes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # one vote per member per poll, enforced by the database even when two taps race
            models.UniqueConstraint(fields=["poll", "member"], name="uniq_vote_per_poll_member"),
        ]
        indexes = [models.Index(fields=["member"], name="pollvote_member_idx")]  # "my votes"


class TrustRevocation(models.Model):
    """The main admin took a member's Voices access away (they can no longer post, reply or vouch; they can still read,
    report and vote).

    Person 1's trust records are append-only and never change, so revoking is kept here, beside them, and the two are
    read together (trust.py). The record that let the member in stays, so the chain of who vouched for whom stays
    intact. Revoking does NOT cascade to the people this member vouched for.
    """

    member = models.OneToOneField("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voices_revocation")
    revoked_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class VoucherFlag(models.Model):
    """The JAAGO team needs to contact a voucher about someone they let in (a revoked member, a removed post)."""

    class Reason(models.TextChoices):
        REVOKED = "revoked"
        REMOVED_POST = "removed_post"
        MANUAL = "manual"

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voucher_flags_about")
    voucher = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voucher_flags")
    reason = models.CharField(max_length=14, choices=Reason.choices)
    detail = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    contacted_at = models.DateTimeField(null=True, blank=True)
    contacted_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["contacted_at", "created_at"], name="flag_open_idx")]  # the open list


# ============================================================================ Voices posts (task 3.8)

class Post(models.Model):
    """A Jaago Voices discussion. `body` is the frontend's `excerpt`. Only trusted members write them."""

    class Kind(models.TextChoices):  # the four types in the composer
        IDEA_PITCH = "Idea Pitch"
        DISCUSSION = "Discussion"
        QUESTION = "Question"
        STORY = "Story"

    class Theme(models.TextChoices):  # the eight pillars, as the filter chips name them
        ENVIRONMENT = "Environment"
        EDUCATION = "Education"
        HEALTH = "Health"
        VILLAGE = "Village Dev"
        WOMEN = "Women Empowerment"
        DEADDICTION = "De-Addiction"
        SELF = "Self-Refinement"
        CUSTOMS = "Evil Customs"

    author = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voices_posts")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    theme = models.CharField(max_length=20, choices=Theme.choices)
    title = models.CharField(max_length=120)
    body = models.CharField(max_length=600, blank=True)
    # Running counters, bumped on every vote or reply, so a feed never counts child rows.
    score = models.IntegerField(default=0)            # up votes minus down votes ("upvotes" on the card)
    replies_count = models.PositiveIntegerField(default=0)
    views = models.PositiveIntegerField(default=0)
    shares = models.PositiveIntegerField(default=0)
    resolved = models.BooleanField(default=False)
    hidden = models.BooleanField(default=False)       # held back from everyone (task 3.9: report queue)
    hidden_reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(fields=["hidden", "-created_at"], name="post_latest_idx"),
            models.Index(fields=["hidden", "theme", "-created_at"], name="post_theme_idx"),
            models.Index(fields=["hidden", "-score"], name="post_popular_idx"),
            models.Index(fields=["hidden", "-views"], name="post_viewed_idx"),
            models.Index(fields=["author", "-created_at"], name="post_author_idx"),
        ]


class Reply(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="replies")
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="children")
    depth = models.PositiveSmallIntegerField(default=0)
    author = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voices_replies")
    body = models.CharField(max_length=400)
    likes = models.PositiveIntegerField(default=0)
    hidden = models.BooleanField(default=False)
    hidden_reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["post", "created_at"], name="reply_thread_idx")]


class PostVote(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="post_votes")
    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="post_votes")
    value = models.SmallIntegerField()  # +1 up, -1 down

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["post", "member"], name="uniq_post_vote"),
            models.CheckConstraint(condition=Q(value__in=[-1, 1]), name="post_vote_plus_minus_one"),
        ]
        indexes = [models.Index(fields=["member"], name="postvote_member_idx")]


class ReplyLike(models.Model):
    reply = models.ForeignKey(Reply, on_delete=models.CASCADE, related_name="reply_likes")
    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="reply_likes")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["reply", "member"], name="uniq_reply_like")]
        indexes = [models.Index(fields=["member"], name="replylike_member_idx")]


class SavedPost(models.Model):
    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="saved_posts")
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="saves")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "post"], name="uniq_saved_post")]


class Draft(models.Model):
    """A post a member saved to "My Drafts" instead of publishing."""

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voices_drafts")
    kind = models.CharField(max_length=12, choices=Post.Kind.choices)
    theme = models.CharField(max_length=20, choices=Post.Theme.choices)
    title = models.CharField(max_length=120)
    body = models.CharField(max_length=600, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class DailyUsage(models.Model):
    """Posts and replies a member used today (3 and 20, or 10 and 100 for admins). Resets at local midnight
    because each day is its own row. It is bumped in the same transaction as the post or reply."""

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voices_usage")
    day = models.DateField()
    posts = models.PositiveSmallIntegerField(default=0)
    replies = models.PositiveSmallIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["member", "day"], name="uniq_voices_usage_member_day")]


# ============================================================================ reports and moderation (task 3.9)

class Report(models.Model):
    """A member's report of a post or reply, or the AI's flag on it. Rows are never deleted: "Keep" only
    sets `resolved_at`, so a member can still report an item once, ever, and a brigade cannot re-run itself."""

    class Source(models.TextChoices):
        MEMBER = "member"
        AI = "ai"

    # The five reasons in the frontend's report dialog (REPORT_REASONS in communityAccess.ts)
    REASONS = ["Harmful or hateful", "Harassment or bullying", "Misinformation", "Spam or self-promotion", "Personal details shared"]

    reporter = models.ForeignKey("accounts.MemberProfile", null=True, blank=True, on_delete=models.CASCADE, related_name="voices_reports")
    source = models.CharField(max_length=6, choices=Source.choices, default=Source.MEMBER)
    post = models.ForeignKey(Post, null=True, blank=True, on_delete=models.CASCADE, related_name="reports")
    reply = models.ForeignKey(Reply, null=True, blank=True, on_delete=models.CASCADE, related_name="reports")
    reason = models.CharField(max_length=60)
    score = models.FloatField(null=True, blank=True)  # the AI's toxicity estimate, 0 to 1
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["resolved_at", "post"], name="report_open_post_idx"),
                   models.Index(fields=["resolved_at", "reply"], name="report_open_reply_idx"),
                   models.Index(fields=["reporter", "created_at"], name="report_daily_idx")]
        constraints = [
            # exactly one target
            models.CheckConstraint(condition=(Q(post__isnull=False) & Q(reply__isnull=True)) | (Q(post__isnull=True) & Q(reply__isnull=False)),
                                   name="report_one_target"),
            # one report per member per item, ever
            models.UniqueConstraint(fields=["reporter", "post"], condition=Q(reporter__isnull=False, post__isnull=False), name="uniq_report_member_post"),
            models.UniqueConstraint(fields=["reporter", "reply"], condition=Q(reporter__isnull=False, reply__isnull=False), name="uniq_report_member_reply"),
            # the AI flags an item once
            models.UniqueConstraint(fields=["post"], condition=Q(source="ai", post__isnull=False), name="uniq_ai_flag_post"),
            models.UniqueConstraint(fields=["reply"], condition=Q(source="ai", reply__isnull=False), name="uniq_ai_flag_reply"),
        ]


class Mute(models.Model):
    """A member who may no longer post or reply (they can still read, report and vote). Set by "Remove & Mute"
    and lifted by an admin. History is kept: a lifted mute has `lifted_at`."""

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.CASCADE, related_name="voices_mutes")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    lifted_at = models.DateTimeField(null=True, blank=True)
    lifted_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [models.UniqueConstraint(fields=["member"], condition=Q(lifted_at__isnull=True), name="one_active_mute_per_member")]


class ModerationLog(models.Model):
    """What moderation did, and when. Append-only: nothing in the code updates or deletes these rows."""

    class Action(models.TextChoices):
        KEEP = "keep"
        REMOVE = "remove"
        AUTO_HOLD = "auto_hold"   # 3 member reports held the item for review
        AI_HOLD = "ai_hold"       # the AI score held it
        UNMUTE = "unmute"

    action = models.CharField(max_length=10, choices=Action.choices)
    admin = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    target_type = models.CharField(max_length=5, blank=True)  # "post" or "reply"
    target_id = models.PositiveIntegerField(null=True, blank=True)
    author = models.ForeignKey("accounts.MemberProfile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    voucher = models.ForeignKey("accounts.MemberProfile", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")  # flagged to be contacted
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


# ============================================================================ official updates

class OfficialUpdate(models.Model):
    """The "Official Updates" box at the top of Voices: short notices from the JAAGO team."""

    title = models.CharField(max_length=120)
    body = models.CharField(max_length=400)
    is_active = models.BooleanField(default=True)  # unpublish without losing it
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["is_active", "-created_at"], name="update_public_idx")]
