from rest_framework.routers import SimpleRouter

from . import views

app_name = "learning_admin"

router = SimpleRouter()
router.register("quiz-questions", views.QuizViewSet, basename="quiz")
router.register("riddles", views.RiddleViewSet, basename="riddle")
router.register("skill-bites", views.SkillBiteViewSet, basename="bite")
router.register("manuals", views.ManualViewSet, basename="manual")
router.register("paths", views.PathViewSet, basename="path")

urlpatterns = router.urls
