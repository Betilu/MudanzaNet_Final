from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('empresas', '0003_empresa_ubicacion'),
    ]

    operations = [
        migrations.AlterField(
            model_name='empresa',
            name='latitud',
            field=models.FloatField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='empresa',
            name='longitud',
            field=models.FloatField(blank=True, null=True),
        ),
    ]
