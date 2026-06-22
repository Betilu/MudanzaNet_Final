from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0005_configuracionsistema_empresa_grupo_empresa_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='usuario',
            name='preferencias_ui',
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
