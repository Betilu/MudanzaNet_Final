from django.core.management.base import BaseCommand
from django.db import transaction

from apps.empresas.services import crear_empresa_default_para_datos_existentes, poblar_planes


class Command(BaseCommand):
    help = 'Asigna todos los datos existentes a la empresa por defecto y vincula usuarios.'

    @transaction.atomic
    def handle(self, *args, **options):
        poblar_planes()
        empresa = crear_empresa_default_para_datos_existentes()

        from apps.usuarios.models import Usuario, Rol, Grupo, ConfiguracionSistema
        from apps.clientes.models import Cliente, SegmentoCliente
        from apps.zonas.models import Zona
        from apps.servicios.models import TipoServicio, ServicioAdicional
        from apps.vehiculos.models import TipoContenedor, Vehiculo
        from apps.personal.models import Personal
        from apps.inventario.models import CategoriaObjeto
        from apps.cotizaciones.models import Cotizacion
        from apps.reservas.models import Reserva
        from apps.pagos.models import MetodoPago, Factura
        from apps.chatbot.models import FAQ
        from apps.reportes.models import ReportePersonalizado

        modelos = [
            Usuario, Rol, Grupo, ConfiguracionSistema,
            SegmentoCliente, Cliente, Zona, TipoServicio, ServicioAdicional,
            TipoContenedor, Vehiculo, Personal, CategoriaObjeto,
            Cotizacion, Reserva, MetodoPago, Factura, FAQ, ReportePersonalizado,
        ]

        for modelo in modelos:
            if not hasattr(modelo, 'empresa'):
                continue
            actualizados = modelo.objects.filter(empresa__isnull=True).update(empresa=empresa)
            if actualizados:
                self.stdout.write(f'  {modelo.__name__}: {actualizados} registros')

        from apps.usuarios.models import Usuario
        for u in Usuario.objects.filter(empresa=empresa):
            expected = Usuario.build_username(u.email, empresa)
            if u.username != expected:
                u.username = expected
                u.save(update_fields=['username'])
        for u in Usuario.objects.filter(empresa__isnull=True):
            if not u.username:
                u.username = Usuario.build_username(u.email, None)
                u.save(update_fields=['username'])

        self.stdout.write(self.style.SUCCESS(f'Migración completada. Empresa: {empresa.nombre} (id={empresa.id})'))
