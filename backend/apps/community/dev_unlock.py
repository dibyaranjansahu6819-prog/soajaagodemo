"""LOCAL TESTING ONLY: give a signed-in member the two QR-verified activities and a trusted vouch, so Jaago Voices can be
tried without running two real events first.

It does nothing unless BOTH `DEBUG` is on and `DEV_AUTO_UNLOCK_VOICES=true` is set in the environment. Production refuses
to start with the flag on (config/settings_prod.py), and `DEBUG` is always off there.

What it does for a member (once; running it again changes nothing):
  * two checked-in activities at two "[Dev test]" events, recorded the real way (`record_activity`, source QR, verified
    by the first main admin), so the member's counters, badges and `events_attended` really show 2;
  * a trust record vouched by that main admin (the same thing the founding seed does).
What it does NOT do: the disclaimer and the profile photo stay the member's own steps.

It needs a main admin account (set MAIN_ADMIN_EMAIL in .env and sign in once, or run `manage.py ensure_main_admin`); without one it logs a warning and does nothing.
"""
import datetime as dt
import logging

from django.conf import settings
from django.db import transaction

logger = logging.getLogger(__name__)

TEST_EVENT_TITLES = ("[Dev test] Activity 1", "[Dev test] Activity 2")


def enabled() -> bool:
    return bool(settings.DEBUG and getattr(settings, "DEV_AUTO_UNLOCK_VOICES", False))


def unlock_for_testing(profile) -> bool:
    """Returns True when it ran (or there was nothing left to do), False when it is off or cannot run."""
    if not enabled():
        return False

    from apps.accounts.models import Role, TrustRecord, User
    from apps.accounts.trust import seed_founding
    from apps.content.models import Event
    from apps.impact.models import Contribution
    from apps.impact.services import DuplicateCheckin, events_attended, record_activity

    admin = User.objects.filter(role=Role.MAIN_ADMIN, is_active=True).order_by("id").first()
    if admin is None:
        logger.warning("DEV_AUTO_UNLOCK_VOICES is on but there is no main admin: set MAIN_ADMIN_EMAIL in .env and run `manage.py ensure_main_admin`.")
        return False

    with transaction.atomic():
        if events_attended(profile) < 2:
            for title in TEST_EVENT_TITLES:
                event, _ = Event.objects.get_or_create(
                    title=title,
                    defaults=dict(
                        description="Created automatically for local testing of Jaago Voices.",
                        status=Event.Status.COMPLETED,
                        date=dt.date.today() - dt.timedelta(days=1),
                        start_time=dt.time(9, 0),
                        venue="Local test",
                        category="Test",
                    ),
                )
                try:
                    record_activity(
                        profile, Contribution.Kind.EVENT, title=title, source=Contribution.Source.QR_SCAN,
                        event=event, verified_by=admin,
                    )
                except DuplicateCheckin:
                    pass
        if not TrustRecord.objects.filter(member=profile).exists():
            seed_founding(admin, [profile.jaago_id], "Auto-trusted for local testing")
    return True


def safely(profile) -> None:
    """The hook used by sign-in and onboarding: never lets a testing helper break a login."""
    try:
        unlock_for_testing(profile)
    except Exception:  # noqa: BLE001 - a dev convenience must not be able to fail a real request
        logger.exception("DEV_AUTO_UNLOCK_VOICES failed for member %s", getattr(profile, "pk", "?"))
