"""Account URLs, mounted under /api/v1/ by config/urls.py."""
from django.urls import path

from . import admin_views, disclaimer_views, trust_views, views

urlpatterns = [
    path("auth/google/", views.GoogleLoginView.as_view(), name="auth-google"),
    path("auth/csrf/", views.CsrfTokenView.as_view(), name="auth-csrf"),
    path("auth/refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", views.MeView.as_view(), name="auth-me"),
    # Task 1.7 - admin sessions (own cookie, under the admin cookie path /api/v1/auth/admin/)
    path("auth/admin/login/", admin_views.AdminLoginView.as_view(), name="auth-admin-login"),
    path("auth/admin/refresh/", admin_views.AdminRefreshView.as_view(), name="auth-admin-refresh"),
    path("auth/admin/logout/", admin_views.AdminLogoutView.as_view(), name="auth-admin-logout"),
    path("auth/admin/change-password/", admin_views.AdminChangePasswordView.as_view(), name="auth-admin-change-password"),
    # admin sign-in by an e-mailed one-time password, and moving the sign-in e-mail safely
    path("auth/admin/code/request/", admin_views.AdminCodeRequestView.as_view(), name="auth-admin-code-request"),
    path("auth/admin/code/verify/", admin_views.AdminCodeVerifyView.as_view(), name="auth-admin-code-verify"),
    path("auth/admin/email-change/cancel/", admin_views.AdminEmailChangeCancelLinkView.as_view(), name="auth-admin-email-change-cancel-link"),
    path("admin/account/email-change/", admin_views.AdminEmailChangeView.as_view(), name="admin-email-change"),
    path("admin/account/email-change/confirm/", admin_views.AdminEmailChangeConfirmView.as_view(), name="admin-email-change-confirm"),
    path("admin/account/email-change/cancel/", admin_views.AdminEmailChangeCancelView.as_view(), name="admin-email-change-cancel"),
    # Task 1.7 - local admins (main admin only)
    path("admin/local-admins/", admin_views.LocalAdminListCreateView.as_view(), name="admin-local-admins"),
    path("admin/local-admins/<int:pk>/", admin_views.LocalAdminDetailView.as_view(), name="admin-local-admin"),
    path("admin/local-admins/<int:pk>/disable/", admin_views.LocalAdminDisableView.as_view(), name="admin-local-admin-disable"),
    path("admin/local-admins/<int:pk>/enable/", admin_views.LocalAdminEnableView.as_view(), name="admin-local-admin-enable"),
    path("admin/local-admins/<int:pk>/unlock/", admin_views.LocalAdminUnlockView.as_view(), name="admin-local-admin-unlock"),
    # Task 1.8 - members directory (main admin only)
    path("admin/members/", admin_views.MemberDirectoryView.as_view(), name="admin-members"),
    path("admin/members/<int:pk>/", admin_views.MemberDirectoryDetailView.as_view(), name="admin-member"),
    path("admin/members/<int:pk>/disable/", admin_views.MemberDisableView.as_view(), name="admin-member-disable"),
    path("admin/members/<int:pk>/enable/", admin_views.MemberEnableView.as_view(), name="admin-member-enable"),
    # Task 1.9 - trust and vouch chain
    path("member/vouch/", trust_views.VouchView.as_view(), name="member-vouch"),
    path("member/trust/", trust_views.MyTrustView.as_view(), name="member-trust"),
    path("admin/trust/founding/", trust_views.FoundingSeedView.as_view(), name="admin-trust-founding"),
    path("admin/trust/", trust_views.TrustRecordListView.as_view(), name="admin-trust"),
    path("admin/members/<int:pk>/trust-chain/", trust_views.TrustChainView.as_view(), name="admin-member-trust-chain"),
    # Task 1.10 - disclaimer acceptance
    path("member/disclaimer/", disclaimer_views.DisclaimerView.as_view(), name="member-disclaimer"),
    path("member/onboarding/", views.MemberOnboardingView.as_view(), name="member-onboarding"),
    path("member/profile/", views.MemberProfileView.as_view(), name="member-profile"),
    path("member/profile/avatar/", views.MemberAvatarView.as_view(), name="member-avatar"),
    path("members/<int:pk>/profile/", views.MemberProfileDetailView.as_view(), name="member-profile-detail"),
]
