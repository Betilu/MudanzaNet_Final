"""
Plantillas globales (empresa=NULL) y clonado de roles/catálogo por inquilino.
"""
from apps.usuarios.models import Permiso, Rol, RolPermiso

# Mismos permisos base que seed_data (catálogo global de la plataforma).
PERMISOS_BASE = [
    ('usuarios.crear', 'usuarios', 'Crear usuarios'),
    ('usuarios.editar', 'usuarios', 'Editar usuarios'),
    ('usuarios.eliminar', 'usuarios', 'Eliminar usuarios'),
    ('usuarios.gestion_roles', 'usuarios', 'Gestionar roles y permisos'),
    ('crm.ver_clientes', 'crm', 'Ver clientes'),
    ('crm.editar_clientes', 'crm', 'Editar clientes'),
    ('crm.registro_cliente', 'crm', 'Registro centralizado de cliente'),
    ('crm.eliminar_cliente', 'crm', 'Eliminar clientes del CRM'),
    ('crm.historial_mudanzas', 'crm', 'Historial completo de mudanzas por cliente'),
    ('crm.pipeline_solicitudes', 'crm', 'Gestionar pipeline cotización/reserva'),
    ('crm.log_comunicaciones', 'crm', 'Registro de llamadas, emails y mensajes'),
    ('crm.segmentacion', 'crm', 'Segmentación y clasificación de clientes'),
    ('crm.alertas_seguimiento', 'crm', 'Alertas y seguimiento a leads'),
    ('crm.rf_prediccion_lealtad', 'crm', 'Ejecutar predicción RF de lealtad'),
    ('crm.reportes_comportamiento', 'crm', 'Reportes y métricas de comportamiento'),
    ('inventario.ver', 'inventario', 'Ver inventario'),
    ('inventario.editar', 'inventario', 'Editar inventario'),
    ('inventario.registrar_objetos', 'inventario', 'Registrar objetos detallados'),
    ('inventario.admin_categorias', 'inventario', 'Administrar categorías de objetos'),
    ('inventario.fotos_objeto', 'inventario', 'Subir fotos por objeto'),
    ('inventario.acta_pretraslado', 'inventario', 'Generar acta PDF pre-traslado'),
    ('inventario.incidencias_postentrega', 'inventario', 'Reportar incidencias post-entrega'),
    ('inventario.confirmar_entrega', 'inventario', 'Confirmar entrega con firma'),
    ('reservas.crear', 'reservas', 'Crear reservas'),
    ('reservas.ver', 'reservas', 'Ver reservas'),
    ('reservas.gestionar', 'reservas', 'Gestionar reservas'),
    ('reportes.ver', 'reportes', 'Ver reportes'),
    ('vehiculos.ver', 'vehiculos', 'Ver vehículos'),
    ('vehiculos.editar', 'vehiculos', 'Editar vehículos'),
    ('pagos.ver', 'pagos', 'Ver pagos'),
    ('pagos.procesar', 'pagos', 'Procesar pagos'),
    ('pagos.verificar', 'pagos', 'Verificar pagos'),
    ('pagos.rechazar', 'pagos', 'Rechazar pagos'),
    ('pagos.gestionar', 'pagos', 'Gestionar pagos'),
    ('sistema.respaldos', 'sistema', 'Backup y restauración del sistema'),
]

UI_MENUS = [
    ('ui.menu.dashboard', 'Menú: Dashboard'),
    ('ui.menu.clientes', 'Menú: Clientes'),
    ('ui.menu.cotizaciones', 'Menú: Cotizaciones'),
    ('ui.menu.crm_pipeline', 'Menú: Pipeline CRM'),
    ('ui.menu.crm_informes', 'Menú: Informes CRM'),
    ('ui.menu.reservas', 'Menú: Reservas'),
    ('ui.menu.mudanzas', 'Menú: Mudanzas'),
    ('ui.menu.pagos', 'Menú: Pagos'),
    ('ui.menu.zonas', 'Menú: Zonas'),
    ('ui.menu.servicios', 'Menú: Servicios'),
    ('ui.menu.inventario', 'Menú: Inventario'),
    ('ui.menu.vehiculos', 'Menú: Vehículos'),
    ('ui.menu.personal', 'Menú: Personal'),
    ('ui.menu.chatbot', 'Menú: Chatbot'),
    ('ui.menu.reportes', 'Menú: Reportes'),
    ('ui.menu.incidencias', 'Menú: Incidencias'),
    ('ui.menu.usuarios', 'Menú: Usuarios'),
    ('ui.menu.roles', 'Menú: Roles y permisos'),
    ('ui.menu.configuracion', 'Menú: Configuración'),
    ('ui.menu.bitacora', 'Menú: Bitácora'),
    ('ui.menu.respaldos', 'Menú: Respaldos'),
]

ROLES_PLANTILLA = [
    ('admin', 'Administrador del sistema'),
    ('administrador', 'Administrador de la empresa'),
    ('operador', 'Operador de reservas y atención al cliente'),
    ('conductor', 'Conductor de vehículos'),
    ('cargador', 'Personal de carga'),
    ('cliente', 'Cliente final'),
]


def asegurar_catalogo_permisos_global():
    for nombre, modulo, desc in PERMISOS_BASE:
        Permiso.objects.get_or_create(
            nombre=nombre,
            defaults={'modulo': modulo, 'descripcion': desc, 'tipo_componente': 'otro'},
        )
    for nombre, desc in UI_MENUS:
        Permiso.objects.update_or_create(
            nombre=nombre,
            defaults={'modulo': 'ui', 'descripcion': desc, 'tipo_componente': 'menu'},
        )


def _asignar_todos_permisos(rol):
    for permiso in Permiso.objects.all():
        RolPermiso.objects.get_or_create(rol=rol, permiso=permiso)


def _asignar_permisos_por_nombres(rol, nombres):
    for nombre in nombres:
        perm = Permiso.objects.filter(nombre=nombre).first()
        if perm:
            RolPermiso.objects.get_or_create(rol=rol, permiso=perm)


def asegurar_roles_plantilla_global():
    """Roles con empresa=NULL usados como plantilla al registrar inquilinos."""
    asegurar_catalogo_permisos_global()
    for nombre, desc in ROLES_PLANTILLA:
        Rol.objects.get_or_create(
            empresa=None,
            nombre=nombre,
            defaults={'descripcion': desc, 'es_activo': True},
        )

    admin = Rol.objects.filter(empresa__isnull=True, nombre='admin').first()
    admin_alt = Rol.objects.filter(empresa__isnull=True, nombre='administrador').first()
    if admin:
        _asignar_todos_permisos(admin)
    if admin_alt:
        _asignar_todos_permisos(admin_alt)

    operador = Rol.objects.filter(empresa__isnull=True, nombre='operador').first()
    if operador:
        nombres = [p[0] for p in PERMISOS_BASE if not p[0].startswith('usuarios.gestion') and p[0] != 'sistema.respaldos']
        nombres += [n for n, _ in UI_MENUS if n not in (
            'ui.menu.roles', 'ui.menu.configuracion', 'ui.menu.bitacora', 'ui.menu.respaldos',
        )]
        _asignar_permisos_por_nombres(operador, nombres)

    for rol_nombre, permisos in (
        ('conductor', ['reservas.ver', 'inventario.ver', 'vehiculos.ver', 'ui.menu.dashboard', 'ui.menu.mudanzas', 'ui.menu.inventario', 'ui.menu.chatbot', 'ui.menu.reservas', 'ui.menu.personal']),
        ('cargador', ['inventario.ver', 'vehiculos.ver', 'ui.menu.dashboard', 'ui.menu.mudanzas', 'ui.menu.inventario', 'ui.menu.chatbot', 'ui.menu.personal']),
        ('cliente', ['inventario.ver', 'inventario.registrar_objetos', 'inventario.fotos_objeto', 'inventario.acta_pretraslado', 'inventario.incidencias_postentrega', 'inventario.confirmar_entrega']),
    ):
        rol = Rol.objects.filter(empresa__isnull=True, nombre=rol_nombre).first()
        if rol:
            _asignar_permisos_por_nombres(rol, permisos)


def _sincronizar_permisos_rol_desde_plantilla(rol_empresa, rol_plantilla):
    if not rol_plantilla:
        return
    ids_plantilla = set(rol_plantilla.permisos_asignados.values_list('permiso_id', flat=True))
    ids_actuales = set(rol_empresa.permisos_asignados.values_list('permiso_id', flat=True))
    for pid in ids_plantilla - ids_actuales:
        RolPermiso.objects.get_or_create(rol=rol_empresa, permiso_id=pid)
    if rol_plantilla.nombre in ('admin', 'administrador'):
        _asignar_todos_permisos(rol_empresa)


def asegurar_permisos_admin_empresa(rol):
    """Garantiza menús y permisos completos para el administrador del inquilino."""
    asegurar_catalogo_permisos_global()
    _asignar_todos_permisos(rol)


def clonar_roles_para_empresa(empresa):
    """Clona roles plantilla (empresa=NULL) al inquilino con todos sus permisos."""
    asegurar_roles_plantilla_global()
    mapa = {}
    for plantilla in Rol.objects.filter(empresa__isnull=True, es_activo=True):
        rol_emp, _ = Rol.objects.get_or_create(
            empresa=empresa,
            nombre=plantilla.nombre,
            defaults={'descripcion': plantilla.descripcion, 'es_activo': True},
        )
        _sincronizar_permisos_rol_desde_plantilla(rol_emp, plantilla)
        mapa[plantilla.nombre] = rol_emp
    return mapa


def reparar_permisos_todas_empresas():
    """Re-sincroniza roles de cada empresa desde plantillas globales."""
    from .models import Empresa

    asegurar_roles_plantilla_global()
    for empresa in Empresa.objects.all():
        clonar_roles_para_empresa(empresa)


def poblar_catalogo_inicial_empresa(empresa):
    """Copia catálogo operativo (zonas, servicios, etc.) desde plantillas globales."""
    from apps.inventario.models import CategoriaObjeto
    from apps.pagos.models import MetodoPago
    from apps.servicios.models import ServicioAdicional, TipoServicio
    from apps.vehiculos.models import TipoContenedor
    from apps.zonas.models import Zona

    if TipoServicio.objects.filter(empresa=empresa).exists():
        return

    for ts in TipoServicio.objects.filter(empresa__isnull=True):
        TipoServicio.objects.get_or_create(
            empresa=empresa,
            nombre=ts.nombre,
            defaults={
                'descripcion': ts.descripcion,
                'incluye_embalaje': ts.incluye_embalaje,
                'incluye_montaje': ts.incluye_montaje,
                'incluye_desmontaje': ts.incluye_desmontaje,
                'factor_precio': ts.factor_precio,
                'es_activo': ts.es_activo,
            },
        )

    for sa in ServicioAdicional.objects.filter(empresa__isnull=True):
        ServicioAdicional.objects.get_or_create(
            empresa=empresa,
            nombre=sa.nombre,
            defaults={
                'descripcion': sa.descripcion,
                'precio': sa.precio,
                'es_por_objeto': sa.es_por_objeto,
                'es_activo': sa.es_activo,
            },
        )

    for cat in CategoriaObjeto.objects.filter(empresa__isnull=True):
        CategoriaObjeto.objects.get_or_create(
            empresa=empresa,
            nombre=cat.nombre,
            defaults={
                'descripcion': cat.descripcion,
                'fragilidad_default': cat.fragilidad_default,
                'icono': cat.icono,
            },
        )

    for tc in TipoContenedor.objects.filter(empresa__isnull=True):
        TipoContenedor.objects.get_or_create(
            empresa=empresa,
            nombre=tc.nombre,
            defaults={
                'volumen_capacidad_m3': tc.volumen_capacidad_m3,
                'peso_capacidad_kg': tc.peso_capacidad_kg,
                'largo_cm': tc.largo_cm,
                'ancho_cm': tc.ancho_cm,
                'alto_cm': tc.alto_cm,
                'descripcion': tc.descripcion,
            },
        )

    for mp in MetodoPago.objects.filter(empresa__isnull=True):
        MetodoPago.objects.get_or_create(
            empresa=empresa,
            nombre=mp.nombre,
            defaults={
                'tipo': mp.tipo,
                'proveedor': mp.proveedor,
                'es_activo': mp.es_activo,
                'comision_porcentaje': mp.comision_porcentaje,
            },
        )

    mapa_zonas = {}
    for z in Zona.objects.filter(empresa__isnull=True):
        nueva, _ = Zona.objects.get_or_create(
            empresa=empresa,
            nombre=z.nombre,
            defaults={
                'distrito': z.distrito,
                'latitud_centro': z.latitud_centro,
                'longitud_centro': z.longitud_centro,
                'es_activa': z.es_activa,
            },
        )
        mapa_zonas[z.id] = nueva

    from apps.zonas.models import TarifaDistancia
    for t in TarifaDistancia.objects.filter(zona_origen__empresa__isnull=True):
        zo = mapa_zonas.get(t.zona_origen_id)
        zd = mapa_zonas.get(t.zona_destino_id)
        if zo and zd:
            TarifaDistancia.objects.get_or_create(
                zona_origen=zo,
                zona_destino=zd,
                defaults={
                    'distancia_km': t.distancia_km,
                    'tarifa_base': t.tarifa_base,
                },
            )
