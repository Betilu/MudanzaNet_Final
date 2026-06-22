from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('cotizaciones', '0008_cotizacion_empresa'),
    ]

    operations = [
        migrations.AddField(
            model_name='cotizacion',
            name='grupo_solicitud',
            field=models.UUIDField(
                blank=True,
                db_index=True,
                help_text='Agrupa cotizaciones enviadas a varias empresas por la misma solicitud del cliente.',
                null=True,
            ),
        ),
    ]
