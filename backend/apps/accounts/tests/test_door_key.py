"""The admin door key (apps/accounts/doorkey.py): off by default, and when set, blocks admin routes
behind a shared secret header with the exact same answer as a route that does not exist.

    python manage.py test apps.accounts.tests.test_door_key
"""
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

ADMIN_ROUTE = "/api/v1/admin/missions/"
PUBLIC_ROUTE = "/api/v1/public/stats/"
HEADER = "HTTP_X_ADMIN_DOOR_KEY"
KEY = "a-test-door-key-that-is-long-enough-1234567890"


class DoorKeyOffByDefaultTests(TestCase):
    """ADMIN_DOOR_KEY is empty unless a test overrides it (same as production without it set)."""

    def test_admin_route_behaves_normally_with_no_key_set_anywhere(self):
        client = APIClient()
        self.assertEqual(client.get(ADMIN_ROUTE).status_code, 401)  # the real "please sign in", not a 404

    def test_public_route_is_never_touched(self):
        client = APIClient()
        self.assertEqual(client.get(PUBLIC_ROUTE).status_code, 200)


@override_settings(ADMIN_DOOR_KEY=KEY)
class DoorKeyOnTests(TestCase):
    def test_no_header_is_refused_as_not_found(self):
        client = APIClient()
        response = client.get(ADMIN_ROUTE)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json(), {"error": "Not found."})  # identical to a route that truly does not exist

    def test_wrong_key_is_refused_the_same_way(self):
        client = APIClient()
        response = client.get(ADMIN_ROUTE, **{HEADER: "the-wrong-key"})
        self.assertEqual(response.status_code, 404)

    def test_right_key_passes_through_to_the_real_check(self):
        client = APIClient()
        response = client.get(ADMIN_ROUTE, **{HEADER: KEY})
        self.assertEqual(response.status_code, 401)  # through the gate, refused for the real reason: no sign-in

    def test_public_routes_need_no_key_even_while_the_gate_is_on(self):
        client = APIClient()
        self.assertEqual(client.get(PUBLIC_ROUTE).status_code, 200)

    def test_a_key_that_merely_starts_the_same_is_still_refused(self):
        client = APIClient()
        response = client.get(ADMIN_ROUTE, **{HEADER: KEY[:-1]})  # one character short
        self.assertEqual(response.status_code, 404)
