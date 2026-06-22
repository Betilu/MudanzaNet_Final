"""Rellena reserva.empresa y factura.empresa desde cotización (app cliente / marketplace)."""

from django.db import migrations


def backfill_empresa_reservas_y_facturas(apps, schema_editor):
    Reserva = apps.get_model('reservas', 'Reserva')
    Cotizacion = apps.get_model('cotizaciones', 'Cotizacion')
    Factura = apps.get_model('pagos', 'Factura')

    cot_empresa = {
        row['id']: row['empresa_id']
        for row in Cotizacion.objects.filter(empresa_id__isnull=False).values('id', 'empresa_id')
    }

    for reserva in Reserva.objects.filter(empresa_id__isnull=True).iterator(chunk_size=200):
        emp_id = cot_empresa.get(reserva.cotizacion_id)
        if emp_id:
            Reserva.objects.filter(pk=reserva.pk).update(empresa_id=emp_id)

    for factura in (
        Factura.objects.filter(empresa_id__isnull=True)
        .select_related('pago', 'pago__reserva')
        .iterator(chunk_size=200)
    ):
        reserva = factura.pago.reserva
        emp_id = reserva.empresa_id or cot_empresa.get(reserva.cotizacion_id)
        if emp_id:
            Factura.objects.filter(pk=factura.pk).update(empresa_id=emp_id)


class Migration(migrations.Migration):

    dependencies = [
        ('reservas', '0003_reserva_empresa_alter_reserva_codigo_confirmacion_and_more'),
        ('cotizaciones', '0009_cotizacion_grupo_solicitud'),
        ('pagos', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(backfill_empresa_reservas_y_facturas, migrations.RunPython.noop),
    ]
