"""camelCase helpers (pure Python, no Django needed)."""
import unittest

from config.api.casing import camelize, to_camel, to_snake, underscoreize


class CasingTests(unittest.TestCase):
    def test_to_camel(self):
        self.assertEqual(to_camel("jaago_id"), "jaagoId")
        self.assertEqual(to_camel("id_token"), "idToken")
        self.assertEqual(to_camel("name"), "name")
        self.assertEqual(to_camel("_private"), "_private")

    def test_to_snake(self):
        self.assertEqual(to_snake("jaagoId"), "jaago_id")
        self.assertEqual(to_snake("idToken"), "id_token")
        self.assertEqual(to_snake("captchaToken"), "captcha_token")
        self.assertEqual(to_snake("name"), "name")

    def test_round_trip_nested_and_values_untouched(self):
        snake = {"id_token": "Ab_cD", "items": [{"jaago_id": "JG-2026-0042", "needs_onboarding": True}]}
        camel = camelize(snake)
        self.assertEqual(
            camel, {"idToken": "Ab_cD", "items": [{"jaagoId": "JG-2026-0042", "needsOnboarding": True}]}
        )
        self.assertEqual(underscoreize(camel), snake)

    def test_non_string_keys_and_scalars_pass_through(self):
        self.assertEqual(camelize({1: "a_b"}), {1: "a_b"})
        self.assertEqual(camelize("some_value"), "some_value")
        self.assertIsNone(camelize(None))
