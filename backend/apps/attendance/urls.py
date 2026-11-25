from django.urls import path

from . import views as v

urlpatterns = [
    path("attendance/scan/", v.ScanView.as_view()),
    path("attendance/manual/", v.ManualView.as_view()),
    path("attendance/today/", v.TodayView.as_view()),
    path("member/qr/", v.MemberQrView.as_view()),
]
