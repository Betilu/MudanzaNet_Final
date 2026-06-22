from django.core.management.base import BaseCommand

from apps.empresas.plantillas import poblar_catalogo_inicial_empresa, reparar_permisos_todas_empresas


class Command(BaseCommand):
    help = 'Sincroniza roles/permisos de plantilla global a cada empresa y copia catálogo inicial.'

    def handle(self, *args, **options):
        reparar_permisos_todas_empresas()
        self.stdout.write(self.style.SUCCESS('Roles y permisos sincronizados por empresa.'))

        from apps.empresas.models import Empresa
        for empresa in Empresa.objects.all():
            poblar_catalogo_inicial_empresa(empresa)
        self.stdout.write(self.style.SUCCESS('Catálogo inicial verificado por empresa.'))
