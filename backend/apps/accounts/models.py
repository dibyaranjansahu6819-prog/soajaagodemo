"""Task 1.2 — the custom User (email login) and its roles.
Task 1.3 / 1.4 (Day 2) — MemberProfile, JaagoIdSequence and GoogleIdentity, at the bottom.

The User itself stays minimal. AdminProfile arrives with the admin tasks (1.7).

Authentication roles (work plan v3 §2):
  member        signs in with Google
  main_admin    email + password + captcha
  local_admin   email + password + captcha, and belongs to exactly one team (attendance | events)

"Leader" is NOT a role — it will be a member attribute (Task 1.8). There is no teacher role.
Clients can never write role, team or is_active: serializers must never expose them as writable.
"""
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
import uuid

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models, transaction
from django.db.models import Q
from django.db.models.signals import pre_save
from django.dispatch import receiver
from django.utils import timezone


class Role(models.TextChoices):
    MEMBER = "member", "Member"
    MAIN_ADMIN = "main_admin", "Main admin"
    LOCAL_ADMIN = "local_admin", "Local admin"


class Team(models.TextChoices):
    ATTENDANCE = "attendance", "Attendance team"
    EVENTS = "events", "Event team"


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create(self, email, password, **extra_fields):
        if not email or not str(email).strip():
            raise ValueError("An email address is required.")
        user = self.model(email=str(email).strip().lower(), **extra_fields)
        user.set_password(password)  # None -> unusable password (members sign in with Google)
        user.full_clean()  # validates email format/uniqueness and the role/team constraints
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("role", Role.MEMBER)
        return self._create(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        """`manage.py createsuperuser` creates the main admin."""
        extra_fields["role"] = Role.MAIN_ADMIN
        extra_fields["team"] = None
        return self._create(email, password, **extra_fields)


class User(AbstractBaseUser):
    email = models.EmailField(unique=True, max_length=254)  # stored lower-case
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.MEMBER)
    team = models.CharField(max_length=20, choices=Team.choices, null=True, blank=True)
    is_active = models.BooleanField(default=True)  # False = disabled account
    date_joined = models.DateTimeField(default=timezone.now, editable=False)
    # Task 1.7 — admin password / lockout state. Server-controlled; never writable by a client.
    must_change_password = models.BooleanField(default=False)  # set for a temporary password
    failed_login_count = models.PositiveSmallIntegerField(default=0)  # consecutive failures since the last success / lock
    locked_until = models.DateTimeField(null=True, blank=True)  # admin login refused until then

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        indexes = [
            # Task 1.8: the members directory searches e-mail by prefix (LIKE 'abc%'), which a plain
            # btree cannot serve outside the C collation. PostgreSQL only; ignored by SQLite.
            models.Index(fields=["email"], opclasses=["varchar_pattern_ops"], name="user_email_prefix_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(role__in=Role.values),
                name="user_role_is_valid",
            ),
            # A local admin has exactly one valid team; every other role has none.
            models.CheckConstraint(
                condition=(
                    (Q(role=Role.LOCAL_ADMIN) & Q(team__isnull=False, team__in=Team.values))
                    | (~Q(role=Role.LOCAL_ADMIN) & Q(team__isnull=True))
                ),
                name="user_team_matches_role",
            ),
        ]

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.email

    # Convenience checks used by the permission classes (apps/accounts/permissions.py).
    @property
    def is_member(self) -> bool:
        return self.role == Role.MEMBER

    @property
    def is_main_admin(self) -> bool:
        return self.role == Role.MAIN_ADMIN

    @property
    def is_attendance_admin(self) -> bool:
        return self.role == Role.LOCAL_ADMIN and self.team == Team.ATTENDANCE

    @property
    def is_event_admin(self) -> bool:
        return self.role == Role.LOCAL_ADMIN and self.team == Team.EVENTS


class AdminProfile(models.Model):
    """Task 1.7 — extra data for admin accounts appointed through the API (local admins).

    A removed local admin is SOFT-removed: the account and every record pointing at it stay, `removed_at`
    is set and the account is disabled. It is hidden from the normal list and can never be re-enabled;
    a new appointment creates a new account.
    """

    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="admin_profile")
    name = models.CharField(max_length=120, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    removed_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"admin:{self.user_id}"

    def clean(self):
        super().clean()
        if self.user_id and self.user.role == Role.MEMBER:
            raise ValidationError("Member accounts have no admin profile.")


class AdminLoginCode(models.Model):
    """One e-mailed one-time password for an admin sign-in (apps/accounts/admin_otp.py).

    Only a keyed hash of the code is stored, never the code. It works once, expires after
    ADMIN_CODE_MINUTES and is cancelled after ADMIN_CODE_MAX_TRIES wrong guesses.
    """

    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="login_codes")
    code_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    expires_at = models.DateTimeField()
    tries = models.PositiveSmallIntegerField(default=0)  # wrong guesses so far
    used_at = models.DateTimeField(null=True, blank=True)  # set when it signed someone in, was replaced or used up

    class Meta:
        indexes = [models.Index(fields=["user", "-created_at"], name="alcode_user_created_idx")]

    def __str__(self):
        return f"login-code:{self.user_id}"


class AdminEmailChange(models.Model):
    """A request to move an admin's sign-in e-mail (apps/accounts/admin_email_change.py).

    Steps: started (a code goes to the NEW address) -> confirmed with that code (the OLD address is told, with a
    cancel link, and a waiting time starts) -> applied once the waiting time has passed, unless it was cancelled.
    """

    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="email_changes")
    new_email = models.EmailField(max_length=254)
    code_hash = models.CharField(max_length=64)  # of the code e-mailed to the NEW address
    code_expires_at = models.DateTimeField()
    tries = models.PositiveSmallIntegerField(default=0)
    cancel_hash = models.CharField(max_length=64, blank=True)  # of the secret in the link sent to the OLD address
    created_at = models.DateTimeField(default=timezone.now)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    effective_at = models.DateTimeField(null=True, blank=True)  # when the new e-mail takes over
    cancelled_at = models.DateTimeField(null=True, blank=True)
    applied_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"email-change:{self.user_id}"


# =========================================================================== Task 1.3 — MemberProfile
# ASCII digits only: Python's \d also matches other scripts' digits, so [0-9] is used everywhere
# (validators AND database constraints) for the identifiers below.
JAAGO_ID_PATTERN = r"^JG-[0-9]{4}-[0-9]{4,}$"  # JG-2026-0042; the counter may outgrow 4 digits
REG_NO_MAX = 64  # the column size; there is no other length rule
REG_NO_PATTERN = r"^[0-9A-Z]{1,64}$"  # letters and digits, stored in UPPER case (input is upper-cased first)
MOBILE_PATTERN = r"^\+?[0-9]{10,15}$"  # digits, optional leading +, spaces/dashes stripped on input

SKILLS_MAX_ITEMS = 20
SKILL_MAX_LENGTH = 40


def avatar_upload_path(instance, filename):
    """Random storage name. The client's file name is never used (no path tricks, no guessing).

    Every accepted avatar is re-encoded as JPEG (apps/accounts/avatars.py), hence ".jpg".
    """
    return f"avatars/{uuid.uuid4().hex}.jpg"


def validate_skills(value):
    if not isinstance(value, list):
        raise ValidationError("Skills must be a list.")
    if len(value) > SKILLS_MAX_ITEMS:
        raise ValidationError(f"At most {SKILLS_MAX_ITEMS} skills are allowed.")
    for item in value:
        if not isinstance(item, str) or not item.strip():
            raise ValidationError("Each skill must be non-empty text.")
        if len(item) > SKILL_MAX_LENGTH:
            raise ValidationError(f"A skill can be at most {SKILL_MAX_LENGTH} characters.")


class MemberType(models.TextChoices):
    """Who the member is (onboarding, Task 1.6). Values match the frontend's MemberType."""

    STUDENT = "student", "Student"
    LOCAL = "local", "Local resident"
    VOLUNTEER = "volunteer", "Volunteer"


AGE_MIN, AGE_MAX = 13, 100  # same bounds as the frontend onboarding form


class JaagoIdSequence(models.Model):
    """One counter row per calendar year; the source of JAAGO IDs (see services.next_jaago_id).

    The row is locked with SELECT ... FOR UPDATE while an ID is issued, so two registrations at
    the same moment can never receive the same number.
    """

    year = models.PositiveSmallIntegerField(primary_key=True)
    last_number = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"{self.year}: {self.last_number}"


class MemberProfile(models.Model):
    """A member's profile. Created at onboarding (Task 1.6) through services.create_member_profile.

    PRIVATE to the owner and admins: reg_no, mobile. Everything else is still only served through
    the profile endpoints, which check the caller (see views.py and serializers.py).
    Server-controlled (never writable by a client): user, jaago_id, joined_at, reg_no (after creation).
    """

    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="member_profile")
    jaago_id = models.CharField(
        max_length=20,
        unique=True,
        editable=False,
        validators=[RegexValidator(JAAGO_ID_PATTERN, "Invalid JAAGO ID.")],
    )
    name = models.CharField(max_length=120)
    semester = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(8)])
    joined_at = models.DateField(default=timezone.localdate, editable=False)
    reg_no = models.CharField(
        max_length=REG_NO_MAX,
        unique=True,
        validators=[RegexValidator(REG_NO_PATTERN, "Registration number can use letters and numbers only.")],
    )
    mobile = models.CharField(
        max_length=16,
        validators=[RegexValidator(MOBILE_PATTERN, "Enter a valid mobile number (10 to 15 digits).")],
    )
    avatar = models.ImageField(upload_to=avatar_upload_path, blank=True, max_length=255)
    # Task 1.6 onboarding. Blank / null = a profile created before these existed (safe migration).
    member_type = models.CharField(max_length=10, choices=MemberType.choices, blank=True, default="")
    age = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(AGE_MIN), MaxValueValidator(AGE_MAX)]
    )
    profession = models.CharField(max_length=100, blank=True)
    # Task 1.8: a leader is a member ATTRIBUTE set by the main admin, not a role.
    is_leader = models.BooleanField(default=False)
    # Lower-cased copy of `name` kept by save(); the directory's indexed prefix search runs on it.
    name_search = models.CharField(max_length=120, blank=True, default="", editable=False)
    college = models.CharField(max_length=150, blank=True)
    branch = models.CharField(max_length=100, blank=True)
    area = models.CharField(max_length=100, blank=True)
    skills = models.JSONField(default=list, blank=True, validators=[validate_skills])
    # Person 3 (attendance, SOS): server-controlled, never writable by a client.
    qr_epoch = models.PositiveIntegerField(default=0, editable=False)  # bump to kill a member's QR secret (lost or leaked phone)
    blood_group = models.CharField(  # private: only the main admin sees it, on the SOS responder list
        max_length=3, blank=True, default="",
        choices=[(g, g) for g in ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")],
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(semester__gte=1, semester__lte=8), name="memberprofile_semester_1_to_8"),
            models.CheckConstraint(
                condition=Q(reg_no__regex=REG_NO_PATTERN), name="memberprofile_reg_no_format"
            ),
            models.CheckConstraint(
                condition=Q(jaago_id__regex=JAAGO_ID_PATTERN), name="memberprofile_jaago_id_format"
            ),
        ]
        indexes = [
            models.Index(fields=["semester"], name="memberprofile_semester_idx"),
            models.Index(fields=["is_leader"], name="memberprofile_is_leader_idx"),
            # Task 1.8 directory search: prefix matches (LIKE 'abc%'). `varchar_pattern_ops` makes the
            # btree usable for them on PostgreSQL in any collation; SQLite ignores it.
            models.Index(fields=["name_search"], opclasses=["varchar_pattern_ops"], name="memberprofile_name_prefix_idx"),
            models.Index(fields=["jaago_id"], opclasses=["varchar_pattern_ops"], name="memberprofile_jaago_prefix_idx"),
            models.Index(fields=["reg_no"], opclasses=["varchar_pattern_ops"], name="memberprofile_regno_prefix_idx"),
        ]

    def __str__(self):
        return self.jaago_id

    def save(self, *args, **kwargs):
        self.name_search = (self.name or "").strip().lower()
        update_fields = kwargs.get("update_fields")
        if update_fields is not None and "name" in update_fields:
            kwargs["update_fields"] = {*update_fields, "name_search"}
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.user_id and self.user.role != Role.MEMBER:
            raise ValidationError("Only member accounts have a member profile.")


class GoogleIdentity(models.Model):
    """Links a member User to their Google account by Google's stable `sub` (Task 1.4).

    Accounts are matched on `sub`, never on e-mail alone: addresses can be re-issued or changed,
    `sub` cannot. `name` is the display name from the verified token, kept so onboarding (1.6)
    can pre-fill it; it is never taken from the client.
    """

    user = models.OneToOneField("accounts.User", on_delete=models.CASCADE, related_name="google_identity")
    sub = models.CharField(max_length=255, unique=True)
    name = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"google:{self.user_id}"


# =========================================================================== Task 1.9 — trust and vouch chain
NOTE_MAX = 500


class TrustRecordImmutableError(Exception):
    """Raised when code tries to change or delete a trust record (there is no revocation)."""


class TrustRecordQuerySet(models.QuerySet):
    def bulk_create(self, objs, batch_size=None, ignore_conflicts=False, update_conflicts=False, **kwargs):
        """Bulk creation that cannot skip the chain rules.

        Django's bulk_create never calls save(), so it would bypass validation. Here every record goes
        through save() (full_clean + chain rule), in the order given and in ONE transaction: a record may
        therefore be vouched by one earlier in the same batch, and one invalid record rejects the whole batch.
        `ignore_conflicts` / `update_conflicts` are refused: they would silently drop or overwrite records.
        """
        if ignore_conflicts or update_conflicts:
            raise TrustRecordImmutableError("Trust records cannot be bulk-created with conflict handling.")
        objs = list(objs)
        with transaction.atomic(using=self.db):
            for obj in objs:
                obj.save(using=self.db)
        return objs

    def update(self, **kwargs):
        raise TrustRecordImmutableError("Trust records cannot be updated.")

    def delete(self):
        raise TrustRecordImmutableError("Trust records cannot be deleted.")


class TrustRecord(models.Model):
    """One row per trusted member: who vouched for them, when, and why (work plan v3 §6, Task 1.9).

    `vouched_by` is a USER: a main admin (a founding member, seeded by JAAGO ID) or a member who was
    already trusted. A record can only be created when that holds, and a member has at most one record, so
    following `vouched_by` from any member always ends at a main admin and can never loop.

    Records are append-only (no revocation in v3) and both foreign keys are PROTECTed, so the chain can
    never be cut by deleting an account. Create records only through apps/accounts/trust.py.
    """

    member = models.OneToOneField("accounts.MemberProfile", on_delete=models.PROTECT, related_name="trust_record")
    vouched_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="trust_given")
    note = models.CharField(max_length=NOTE_MAX)
    created_at = models.DateTimeField(default=timezone.now, editable=False)  # the plan's "at"

    objects = TrustRecordQuerySet.as_manager()

    class Meta:
        ordering = ["-id"]
        indexes = [models.Index(fields=["vouched_by", "-id"], name="trustrecord_voucher_idx")]

    def __str__(self):
        return f"trust:{self.member_id}<-{self.vouched_by_id}"

    def clean(self):
        super().clean()
        if self.member_id and self.vouched_by_id:
            if self.vouched_by_id == self.member.user_id:
                raise ValidationError("A member cannot vouch for themselves.")
            if self.vouched_by.role != Role.MAIN_ADMIN and not TrustRecord.objects.filter(
                member__user_id=self.vouched_by_id
            ).exists():
                raise ValidationError("Only a main admin or an already trusted member can vouch.")
        if not (self.note or "").strip():
            raise ValidationError({"note": "A note is required."})

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise TrustRecordImmutableError("Trust records cannot be edited.")
        self.full_clean()  # the chain rule is enforced on every insert, not only through the API
        self._chain_checked = True  # tells the pre_save guard below that this save was already validated
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise TrustRecordImmutableError("Trust records cannot be deleted.")


@receiver(pre_save, sender=TrustRecord)
def _guard_unvalidated_trust_saves(sender, instance, **kwargs):
    """Second line of defence for saves that do not go through TrustRecord.save(): fixtures (`loaddata`
    calls Model.save_base(raw=True)) and any direct save_base(). Such a save may neither insert a record
    that breaks the chain rules nor overwrite an existing record (raw saves UPDATE when the pk exists)."""
    if getattr(instance, "_chain_checked", False):
        return
    if instance.pk is not None and TrustRecord._base_manager.filter(pk=instance.pk).exists():
        raise TrustRecordImmutableError("Trust records cannot be edited.")
    instance.clean()


# =========================================================================== Task 1.10 — disclaimer acceptance
class DisclaimerImmutableError(Exception):
    """Raised when code tries to change or delete a disclaimer acceptance (the record is kept as evidence)."""


class DisclaimerQuerySet(models.QuerySet):
    def bulk_create(self, objs, batch_size=None, ignore_conflicts=False, update_conflicts=False, **kwargs):
        """Goes through save() (full validation) in one transaction; conflict handling is refused because
        it would silently drop or overwrite acceptances."""
        if ignore_conflicts or update_conflicts:
            raise DisclaimerImmutableError("Disclaimer acceptances cannot be bulk-created with conflict handling.")
        objs = list(objs)
        with transaction.atomic(using=self.db):
            for obj in objs:
                obj.save(using=self.db)
        return objs

    def update(self, **kwargs):
        raise DisclaimerImmutableError("Disclaimer acceptances cannot be updated.")

    def delete(self):
        raise DisclaimerImmutableError("Disclaimer acceptances cannot be deleted.")


class DisclaimerAcceptance(models.Model):
    """A member accepted the three boxes of the disclaimer at a given version (work plan v3 §6, Task 1.10).

    One row per member per version (a new version means a new acceptance; old rows stay). All three boxes
    must be true. `accepted_at` is set by the server. The wording of the disclaimer is NOT stored here: only
    the version the member saw. Rows are append-only. Create them through apps/accounts/disclaimer.py.
    """

    member = models.ForeignKey("accounts.MemberProfile", on_delete=models.PROTECT, related_name="disclaimer_acceptances")
    version = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    guidelines = models.BooleanField()
    privacy_policy = models.BooleanField()
    records_kept = models.BooleanField()
    accepted_at = models.DateTimeField(default=timezone.now, editable=False)

    objects = DisclaimerQuerySet.as_manager()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["member", "version"], name="disclaimer_one_per_member_version"),
            models.CheckConstraint(
                condition=Q(guidelines=True, privacy_policy=True, records_kept=True), name="disclaimer_all_boxes_true"
            ),
            models.CheckConstraint(condition=Q(version__gte=1), name="disclaimer_version_positive"),
        ]

    def __str__(self):
        return f"disclaimer:{self.member_id}:v{self.version}"

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise DisclaimerImmutableError("Disclaimer acceptances cannot be edited.")
        self.full_clean()  # includes the three-boxes and unique(member, version) constraints
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise DisclaimerImmutableError("Disclaimer acceptances cannot be deleted.")


@receiver(pre_save, sender=DisclaimerAcceptance)
def _guard_raw_disclaimer_saves(sender, instance, **kwargs):
    """Fixtures (`loaddata` -> save_base(raw=True)) skip save(): they may not overwrite an existing row
    (a raw save UPDATEs when the pk exists). Invalid new rows are stopped by the database constraints."""
    if instance.pk is not None and DisclaimerAcceptance._base_manager.filter(pk=instance.pk).exists():
        raise DisclaimerImmutableError("Disclaimer acceptances cannot be edited.")
