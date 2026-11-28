from django.db import migrations, models

# the three fixed groups of the first version were saved as short codes; groups are now free text, so keep their names
OLD_CODES = {
    "leadership": "Leadership & Faculty Advisors",
    "core": "Core Committee",
    "media": "Media & Event Team",
}


def codes_to_names(apps, schema_editor):
    TeamMember = apps.get_model("content", "TeamMember")
    for code, name in OLD_CODES.items():
        TeamMember.objects.filter(group=code).update(group=name)


def names_to_codes(apps, schema_editor):
    TeamMember = apps.get_model("content", "TeamMember")
    for code, name in OLD_CODES.items():
        TeamMember.objects.filter(group=name).update(group=code)


class Migration(migrations.Migration):

    dependencies = [
        ("content", "0006_team_member"),
    ]

    operations = [
        migrations.AlterField(
            model_name="teammember",
            name="group",
            field=models.CharField(max_length=120),
        ),
        migrations.RunPython(codes_to_names, names_to_codes),
    ]
