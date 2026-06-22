from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.usuarios.models import Rol, RolPermiso, Permiso, Usuario

from .models import Empresa, PlanSuscripcion, SuscripcionEmpresa
from .plantillas import (
    asegurar_permisos_admin_empresa,
    clonar_roles_para_empresa,
    poblar_catalogo_inicial_empresa,
)


PLANES_INICIALES = [
    {
        'codigo': 'prueba_7d',
        'nombre': 'Prueba gratuita',
        'descripcion': '7 días de acceso completo sin costo.',
        'duracion_dias': 7,
        'precio_usd': 0,
        'es_destacado': True,
        'orden': 1,
    },
    {
        'codigo': 'trimestral',
        'nombre': 'Plan trimestral',
        'descripcion': '3 meses de operación completa.',
        'duracion_dias': 90,
        'precio_usd': 20,
        'es_destacado': False,
        'orden': 2,
    },
    {
        'codigo': 'anual',
        'nombre': 'Plan anual',
        'descripcion': '12 meses con el mejor precio.',
        'duracion_dias': 365,
        'precio_usd': 200,
        'es_destacado': True,
        'orden': 3,
    },
]


def poblar_planes():
    for data in PLANES_INICIALES:
        PlanSuscripcion.objects.update_or_create(codigo=data['codigo'], defaults=data)


def _crear_roles_empresa(empresa):
    return clonar_roles_para_empresa(empresa)


def _poblar_configuracion_empresa(empresa):
    from apps.usuarios.models import ConfiguracionSistema

    plantillas = ConfiguracionSistema.objects.filter(empresa__isnull=True)
    for cfg in plantillas:
        ConfiguracionSistema.objects.get_or_create(
            empresa=empresa,
            clave=cfg.clave,
            defaults={
                'valor': cfg.valor,
                'tipo_dato': cfg.tipo_dato,
                'descripcion': cfg.descripcion,
            },
        )


@transaction.atomic
def registrar_empresa_mudanzas(*, plan_codigo, empresa_data, admin_data):
    """
    Registro público: crea empresa, admin, suscripción y roles aislados.
    """
    poblar_planes()
    try:
        plan = PlanSuscripcion.objects.get(codigo=plan_codigo, es_activo=True)
    except PlanSuscripcion.DoesNotExist:
        raise ValueError('Plan de suscripción no válido.')

    empresa = Empresa.objects.create(
        nombre=empresa_data['nombre'],
        nit=empresa_data.get('nit', ''),
        email=empresa_data['email'],
        telefono=empresa_data.get('telefono', ''),
        direccion=empresa_data.get('direccion', ''),
        departamento=empresa_data.get('departamento', ''),
        ciudad=empresa_data.get('ciudad', ''),
        latitud=empresa_data.get('latitud'),
        longitud=empresa_data.get('longitud'),
        estado='prueba' if plan.precio_usd == 0 else 'pendiente_pago',
        es_activa=plan.precio_usd == 0,
    )

    roles = _crear_roles_empresa(empresa)
    rol_admin = roles.get('administrador') or roles.get('admin')
    if not rol_admin:
        rol_admin, _ = Rol.objects.get_or_create(
            empresa=empresa,
            nombre='administrador',
            defaults={'descripcion': 'Administrador de la empresa', 'es_activo': True},
        )
    asegurar_permisos_admin_empresa(rol_admin)

    admin = Usuario.objects.create_user(
        email=admin_data['email'],
        nombre=admin_data['nombre'],
        apellido=admin_data['apellido'],
        password=admin_data['password'],
        telefono=admin_data.get('telefono', ''),
        empresa=empresa,
        rol=rol_admin,
        is_staff=True,
    )
    empresa.administrador = admin
    empresa.save(update_fields=['administrador'])

    hoy = timezone.now().date()
    requiere_pago = plan.precio_usd > 0
    SuscripcionEmpresa.objects.create(
        empresa=empresa,
        plan=plan,
        estado='pendiente' if requiere_pago else 'activa',
        fecha_inicio=hoy,
        fecha_fin=hoy + timedelta(days=plan.duracion_dias) if not requiere_pago else hoy,
        precio_pagado_usd=0 if requiere_pago else plan.precio_usd,
    )

    _poblar_configuracion_empresa(empresa)
    poblar_catalogo_inicial_empresa(empresa)
    return empresa, admin


@transaction.atomic
def crear_empresa_default_para_datos_existentes():
    """Migra datos legacy a una empresa por defecto."""
    if Empresa.objects.exists():
        return Empresa.objects.first()

    poblar_planes()
    plan = PlanSuscripcion.objects.get(codigo='anual')
    empresa = Empresa.objects.create(
        nombre='Empresa Principal',
        slug='empresa-principal',
        email='admin@empresa-principal.local',
        estado='activa',
    )
    hoy = timezone.now().date()
    SuscripcionEmpresa.objects.create(
        empresa=empresa,
        plan=plan,
        estado='activa',
        fecha_inicio=hoy,
        fecha_fin=hoy + timedelta(days=plan.duracion_dias),
        precio_pagado_usd=0,
        notas='Empresa creada automáticamente para datos existentes.',
    )
    return empresa
