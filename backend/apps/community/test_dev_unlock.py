"""The local-testing helper that gives a member the two QR-verified activities and a trusted vouch (dev_unlock.py)."""
from django.test import override_settings

from apps.accounts.models import Role, TrustRecord
from apps.accounts.testing import ApiTestCase, make_admin, make_member
from apps.impact.services import events_attended

from . import dev_unlock


class DevUnlockTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.admin = make_admin(Role.MAIN_ADMIN)
        self.member = make_member()

    def test_off_by_default_nothing_changes(self):
        with override_settings(DEBUG=True, DEV_AUTO_UNLOCK_VOICES=False):
            self.assertFalse(dev_unlock.unlock_for_testing(self.member))
        self.assertEqual(events_attended(self.member), 0)
        self.assertFalse(TrustRecord.objects.filter(member=self.member).exists())

    def test_never_runs_without_debug_even_with_the_flag(self):
        with override_settings(DEBUG=False, DEV_AUTO_UNLOCK_VOICES=True):
            self.assertFalse(dev_unlock.unlock_for_testing(self.member))
        self.assertEqual(events_attended(self.member), 0)

    @override_settings(DEBUG=True, DEV_AUTO_UNLOCK_VOICES=True)
    def test_gives_two_verified_activities_and_a_trusted_vouch_once(self):
        self.assertTrue(dev_unlock.unlock_for_testing(self.member))
        self.assertEqual(events_attended(self.member), 2)
        self.assertEqual(TrustRecord.objects.filter(member=self.member, vouched_by=self.admin).count(), 1)
        dev_unlock.unlock_for_testing(self.member)  # a second sign-in changes nothing
        self.assertEqual(events_attended(self.member), 2)
        self.assertEqual(self.member.contributions.count(), 2)
        self.assertEqual(TrustRecord.objects.filter(member=self.member).count(), 1)

    @override_settings(DEBUG=True, DEV_AUTO_UNLOCK_VOICES=True)
    def test_two_members_share_the_same_two_test_events(self):
        other = make_member()
        dev_unlock.unlock_for_testing(self.member)
        dev_unlock.unlock_for_testing(other)
        from apps.content.models import Event
        self.assertEqual(Event.objects.filter(title__startswith="[Dev test]").count(), 2)
        self.assertEqual(events_attended(other), 2)

    @override_settings(DEBUG=True, DEV_AUTO_UNLOCK_VOICES=True)
    def test_without_a_main_admin_it_does_nothing_and_does_not_raise(self):
        self.admin.delete()
        self.assertFalse(dev_unlock.unlock_for_testing(self.member))
        dev_unlock.safely(self.member)  # the sign-in hook swallows everything
        self.assertEqual(events_attended(self.member), 0)
