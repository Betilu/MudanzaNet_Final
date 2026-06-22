from django.core.management.base import BaseCommand

from apps.empresas.services import crear_empresa_default_para_datos_existentes, poblar_planes


class Command(BaseCommand):
    help = 'Puebla planes de suscripción y crea empresa por defecto para datos legacy.'

    def handle(self, *args, **options):
        poblar_planes()
        self.stdout.write(self.style.SUCCESS('Planes de suscripción actualizados.'))
        empresa = crear_empresa_default_para_datos_existentes()
        self.stdout.write(self.style.SUCCESS(f'Empresa por defecto: {empresa.nombre} (id={empresa.id})'))
