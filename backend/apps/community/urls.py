from django.urls import path

from . import moderation_views as m
from . import trust_views as t
from . import updates_views as u
from . import views as v
from . import voices_views as w

urlpatterns = [
    # Voices trust (3.13). Vouching, the founding seed and the disclaimer are Person 1's: member/vouch, admin/trust/founding,
    # member/disclaimer, member/trust (see apps/accounts/urls.py)
    path("community/trust/", t.MyTrustView.as_view()),
    path("admin/members/summary/", t.AdminMemberSummaryView.as_view()),
    path("admin/voices/trust/", t.AdminTrustView.as_view()),
    path("admin/trust/flags/", t.AdminFlagsView.as_view()),
    path("admin/trust/flags/<int:pk>/contacted/", t.AdminFlagContactedView.as_view()),
    path("admin/trust/<str:jaago_id>/chain/", t.AdminChainView.as_view()),
    path("admin/trust/<str:jaago_id>/revoke/", t.AdminRevokeView.as_view()),
    path("admin/trust/<str:jaago_id>/contact-voucher/", t.AdminContactVoucherView.as_view()),
    # Jaago Voices (3.8): reading is public, everything else needs a signed-in member
    path("community/access/", w.AccessView.as_view()),
    path("community/posts/", w.posts_entry),
    path("community/posts/new/", w.NewPostsView.as_view()),
    path("community/people/", w.PeopleView.as_view()),
    path("community/pulse/", w.PulseView.as_view()),
    path("community/highlights/", w.HighlightsView.as_view()),
    path("community/saved/", w.SavedListView.as_view()),
    path("community/drafts/", w.DraftsView.as_view()),
    path("community/drafts/<int:pk>/", w.DraftDeleteView.as_view()),
    path("community/me/state/", w.MyStateView.as_view()),
    path("community/posts/<int:pk>/", w.PostDetailView.as_view()),
    path("community/posts/<int:pk>/replies/", w.replies_entry),
    path("community/posts/<int:pk>/view/", w.PostViewCountView.as_view()),
    path("community/posts/<int:pk>/vote/", w.VoteView.as_view()),
    path("community/posts/<int:pk>/save/", w.SaveView.as_view()),
    path("community/replies/<int:pk>/like/", w.LikeView.as_view()),
    # reports and moderation (3.9)
    path("community/reports/", m.ReportView.as_view()),
    path("admin/moderation/", m.QueueView.as_view()),
    path("admin/moderation/log/", m.LogView.as_view()),
    path("admin/moderation/<str:kind>/<int:pk>/keep/", m.KeepView.as_view()),
    path("admin/moderation/<str:kind>/<int:pk>/remove/", m.RemoveView.as_view()),
    path("admin/mutes/", m.MutesView.as_view()),
    path("admin/mutes/<str:jaago_id>/lift/", m.LiftMuteView.as_view()),
    # official updates
    path("community/updates/", u.PublicUpdatesView.as_view()),
    path("admin/updates/", u.AdminUpdatesView.as_view()),
    path("admin/updates/<int:pk>/", u.AdminUpdateView.as_view()),
    # polls (3.10)
    path("community/polls/", v.PollsView.as_view()),
    path("community/polls/my-votes/", v.MyVotesView.as_view()),
    path("community/polls/<int:pk>/vote/", v.VoteView.as_view()),
    path("admin/polls/", v.AdminPollsView.as_view()),
    path("admin/polls/<int:pk>/end/", v.AdminPollEndView.as_view()),
]
