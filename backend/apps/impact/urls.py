from django.urls import path

from . import admin_views as a
from . import learning_views as lv
from . import pledge_views as p
from . import views as v

urlpatterns = [
    path("admin/donations/", a.DonationsInventoryView.as_view()),
    path("admin/verification/", a.QueueView.as_view()),
    path("admin/verification/summary/", a.SummaryView.as_view()),
    path("admin/verification/batch/", a.BatchView.as_view()),
    path("admin/verification/<int:pk>/approve/", a.DecideView.as_view(approve=True)),
    path("admin/verification/<int:pk>/reject/", a.DecideView.as_view(approve=False)),
    path("member/impact/", v.ImpactView.as_view()),
    path("member/contributions/", v.ContributionsView.as_view()),
    path("member/log-hours/", v.LogHoursView.as_view()),
    path("member/donations/", v.DonationsView.as_view()),
    path("member/learning/", lv.LearningView.as_view()),
    path("member/challenges/", p.ChallengesView.as_view()),
    path("member/pledges/", p.PledgesView.as_view()),
    path("member/pledges/<int:pk>/proof/", p.PledgeProofView.as_view()),
    path("member/skill-requests/", p.SkillRequestsView.as_view()),
    path("member/skill-offers/", p.SkillOffersView.as_view()),
    path("game-complete/", v.GameCompleteView.as_view()),
    path("game-board/", v.GameBoardView.as_view()),
]
