from django.contrib import admin

from .models import (
    Campaign, Event, GalleryItem, Legend, Mission, PlatformSetting, Pledge, SiteStat,
    SkillRequest, SOSAlert, Video,
)


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ("title", "status", "date", "venue", "category")
    list_filter = ("status", "category")
    search_fields = ("title", "venue")


@admin.register(Mission)
class MissionAdmin(admin.ModelAdmin):
    list_display = ("title", "status", "pillar", "start_date", "end_date")
    list_filter = ("status", "pillar")
    search_fields = ("title", "location")


@admin.register(SOSAlert)
class SOSAlertAdmin(admin.ModelAdmin):
    list_display = ("type", "location", "active", "responded_count", "resolved_at")
    list_filter = ("active",)


@admin.register(GalleryItem)
class GalleryItemAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "pillar", "event", "year", "order")
    list_editable = ("order",)
    list_filter = ("category", "year")
    search_fields = ("title", "event")


@admin.register(Legend)
class LegendAdmin(admin.ModelAdmin):
    list_display = ("name", "org", "dept_badge", "hours", "missions", "order")
    list_editable = ("order",)


@admin.register(Video)
class VideoAdmin(admin.ModelAdmin):
    list_display = ("title", "youtube_id", "tag", "date", "order")
    list_editable = ("order",)


@admin.register(Pledge)
class PledgeAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "date", "initial_likes")
    list_filter = ("category",)


@admin.register(SiteStat)
class SiteStatAdmin(admin.ModelAdmin):
    list_display = ("key", "label", "value")


@admin.register(PlatformSetting)
class PlatformSettingAdmin(admin.ModelAdmin):
    list_display = ("__str__", "exam_freeze_active", "exam_freeze_resume_date")

    def has_add_permission(self, request):
        return not PlatformSetting.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Campaign)
class CampaignAdmin(admin.ModelAdmin):
    list_display = ("title", "cause", "goal", "progress", "ends")
    list_filter = ("cause",)
    search_fields = ("title",)


@admin.register(SkillRequest)
class SkillRequestAdmin(admin.ModelAdmin):
    list_display = ("title", "skill", "org", "mode", "deadline")
    list_filter = ("skill", "mode")
    search_fields = ("title", "org")
