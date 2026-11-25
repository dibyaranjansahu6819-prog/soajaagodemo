"""Sentry options for production (work plan v3 section 4 "Visibility": Sentry for errors; section 5: "no tokens or passwords in logs").

Why this exists. Sentry's built-in scrubber only hides keys that EXACTLY match a short denylist ("password", "token", "secret"
...). This API sends and receives camelCase keys (`idToken`, `captchaToken`, `currentPassword`, `newPassword`, `regNo`,
`mobile` ...), which are NOT matched, so by default a captured request body or a local variable could carry them to Sentry.

What is done about it
  * request bodies are never attached (`max_request_body_size="never"`);
  * local variables are not attached to stack frames (`include_local_variables=False`), because a frame inside a view or
    `issue_tokens` can hold a raw token in a variable such as `refresh`;
  * the scrubber is extended with this project's credential and private-data key names, recursively;
  * `send_default_pii=False` stays (no cookies, authorization headers or user details).
"""
from sentry_sdk.scrubber import DEFAULT_DENYLIST, EventScrubber

# Lower-case names (Sentry compares `key.lower()`): credentials first, then the private member data of section 5 "Privacy".
PROJECT_DENYLIST = [
    "idtoken", "id_token", "captchatoken", "captcha_token", "accesstoken", "access_token", "refreshtoken", "refresh_token",
    "access", "refresh", "csrftoken", "csrf_token",
    "currentpassword", "current_password", "newpassword", "new_password", "temporarypassword", "temporary_password",
    "regno", "reg_no", "mobile", "emergencycontact", "emergency_contact", "email",
]


def build_scrubber() -> EventScrubber:
    return EventScrubber(denylist=[*DEFAULT_DENYLIST, *PROJECT_DENYLIST], recursive=True, send_default_pii=False)


def init_options(dsn: str, environment: str, release: str | None, traces_sample_rate: float) -> dict:
    """The keyword arguments for sentry_sdk.init(). Pure: nothing is sent and no network is used."""
    return {
        "dsn": dsn,
        "environment": environment,
        "release": release or None,
        "traces_sample_rate": traces_sample_rate,
        "send_default_pii": False,  # no cookies, auth headers or user details leave the server
        "max_request_body_size": "never",  # never attach request bodies (they hold tokens, passwords, regNo, mobile)
        "include_local_variables": False,  # frame variables can hold raw tokens
        "event_scrubber": build_scrubber(),
    }
