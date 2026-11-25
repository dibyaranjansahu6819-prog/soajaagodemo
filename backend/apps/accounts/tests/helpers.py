"""Shared helpers for the Day 2 tests."""
import io

from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import Role, Team, User
from apps.accounts.services import create_member_profile
from apps.accounts.sessions import issue_tokens

FAST_HASHER = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # test speed only


def make_member(email="asha@example.com", *, reg_no="2301010042", mobile="9876543210", name="Asha Rao",
                semester=3, profile=True, **profile_extra):
    user = User.objects.create_user(email)
    if profile:
        create_member_profile(user, name=name, semester=semester, reg_no=reg_no, mobile=mobile, **profile_extra)
    return user


def make_admin(email="boss@example.com", role=Role.MAIN_ADMIN, team=None):
    return User.objects.create_user(email, "a-long-test-password", role=role, team=team)


def client_for(user=None):
    """An API client carrying a REAL access token (so JWT authentication is exercised)."""
    client = APIClient()
    if user is not None:
        access, _refresh = issue_tokens(user)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    return client


def image_bytes(fmt="PNG", size=(800, 600), color=(30, 120, 200)):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, fmt)
    return out.getvalue()
