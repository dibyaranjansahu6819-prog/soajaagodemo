"""DEV STUB - Person 1 owns roles. The names Person 2's tests use for the four kinds of user.

The real source of truth is User.role / User.team (see models.py); give_role() in testing.py maps these names onto them.
"""
MAIN_ADMIN = "main_admin"
ATTENDANCE_ADMIN = "attendance_admin"
EVENT_ADMIN = "event_admin"
MEMBER = "member"
ALL_ROLES = (MAIN_ADMIN, ATTENDANCE_ADMIN, EVENT_ADMIN, MEMBER)
