"""Servicios marketplace app móvil: empresas cercanas, zonas por GPS y cotizaciones por empresa."""

from __future__ import annotations

import math
import uuid
from decimal import Decimal
from typing import Any

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.clientes.models import Cliente
from apps.cotizaciones.models import Cotizacion, CotizacionServicioAdicional
from apps.cotizaciones.serializers import CotizacionCreateSerializer
from apps.cotizaciones.services import calcular_precio_cotizacion, enviar_cotizacion
from apps.empresas.models import Empresa
from apps.inventario.models import CategoriaObjeto, ObjetoMudanza
from apps.servicios.models import ServicioAdicional, TipoServicio
from apps.zonas.models import TarifaDistancia, Zona


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def empresa_disponible_marketplace(empresa: Empresa) -> bool:
    if not empresa.es_activa:
        return False
    if empresa.estado in ('suspendida', 'cancelada', 'pendiente_pago'):
        return False
    if empresa.estado == 'prueba':
        return True
    return bool(empresa.tiene_suscripcion_vigente)


def listar_empresas_cercanas(
    lat: float,
    lon: float,
    *,
    radio_km: float = 80.0,
    limite: int = 25,
) -> list[dict[str, Any]]:
    candidatas = Empresa.objects.filter(
        es_activa=True,
        latitud__isnull=False,
        longitud__isnull=False,
    ).exclude(estado__in=('suspendida', 'cancelada'))

    filas: list[tuple[float, Empresa]] = []
    for emp in candidatas:
        if not empresa_disponible_marketplace(emp):
            continue
        dist = haversine_km(lat, lon, float(emp.latitud), float(emp.longitud))
        if dist <= radio_km:
            filas.append((dist, emp))

    filas.sort(key=lambda x: x[0])
    out = []
    for dist, emp in filas[: max(1, min(limite, 50))]:
        out.append(_empresa_publica(emp, distancia_km=round(dist, 2)))
    return out


def _empresa_publica(empresa: Empresa, distancia_km: float | None = None) -> dict[str, Any]:
    data = {
        'id': empresa.id,
        'nombre': empresa.nombre,
        'slug': empresa.slug,
        'ciudad': empresa.ciudad or '',
        'departamento': empresa.departamento or '',
        'telefono': empresa.telefono or '',
        'logo_url': empresa.logo_url or '',
        'latitud': empresa.latitud,
        'longitud': empresa.longitud,
        'direccion': empresa.direccion or '',
    }
    if distancia_km is not None:
        data['distancia_km'] = distancia_km
    return data


def obtener_empresa_publica(empresa_id: int) -> Empresa:
    try:
        emp = Empresa.objects.get(pk=empresa_id)
    except Empresa.DoesNotExist as exc:
        raise ValidationError({'empresa': 'Empresa no encontrada.'}) from exc
    if not empresa_disponible_marketplace(emp):
        raise ValidationError({'empresa': 'Esta empresa no está disponible en la app.'})
    return emp


def catalogo_empresa(empresa_id: int) -> dict[str, Any]:
    emp = obtener_empresa_publica(empresa_id)
    zonas = list(
        Zona.objects.filter(empresa=emp, es_activa=True).order_by('nombre').values(
            'id', 'nombre', 'distrito', 'latitud_centro', 'longitud_centro'
        )
    )
    tipos = list(
        TipoServicio.objects.filter(empresa=emp, es_activo=True).order_by('nombre').values(
            'id', 'nombre', 'descripcion', 'factor_precio'
        )
    )
    adicionales = list(
        ServicioAdicional.objects.filter(empresa=emp, es_activo=True).order_by('nombre').values(
            'id', 'nombre', 'precio', 'es_por_objeto'
        )
    )
    categorias = list(
        CategoriaObjeto.objects.filter(empresa=emp).order_by('nombre').values('id', 'nombre', 'descripcion')
    )
    return {
        'empresa': _empresa_publica(emp),
        'zonas': zonas,
        'tipos_servicio': tipos,
        'servicios_adicionales': adicionales,
        'categorias_objeto': categorias,
    }


def resolver_zona_cercana(empresa_id: int, lat: float, lon: float) -> dict[str, Any] | None:
    obtener_empresa_publica(empresa_id)
    zonas = list(Zona.objects.filter(empresa_id=empresa_id, es_activa=True).order_by('nombre'))
    if not zonas:
        return None

    mejor = None
    mejor_dist = None
    for z in zonas:
        if z.latitud_centro is None or z.longitud_centro is None:
            continue
        d = haversine_km(lat, lon, float(z.latitud_centro), float(z.longitud_centro))
        if mejor_dist is None or d < mejor_dist:
            mejor_dist = d
            mejor = z

    if not mejor:
        mejor = zonas[0]
        mejor_dist = None

    return {
        'zona_id': mejor.id,
        'zona_nombre': mejor.nombre,
        'distancia_km': round(mejor_dist, 2) if mejor_dist is not None else None,
        'asignacion_automatica': mejor_dist is not None,
    }


def resolver_zonas_traslado(empresa_id: int, origen: dict, destino: dict) -> dict[str, Any]:
    zo = resolver_zona_cercana(empresa_id, origen['lat'], origen['lon'])
    zd = resolver_zona_cercana(empresa_id, destino['lat'], destino['lon'])
    if not zo or not zd:
        raise ValidationError({
            'zonas': 'La empresa no tiene zonas activas configuradas. Contacta a la empresa de mudanzas.',
        })
    tarifa_ok = TarifaDistancia.objects.filter(
        zona_origen_id=zo['zona_id'],
        zona_destino_id=zd['zona_id'],
    ).exists()
    return {
        'zona_origen_id': zo['zona_id'],
        'zona_origen_nombre': zo['zona_nombre'],
        'zona_destino_id': zd['zona_id'],
        'zona_destino_nombre': zd['zona_nombre'],
        'tarifa_disponible': tarifa_ok,
    }


def _validar_recursos_empresa(empresa: Empresa, zona_o_id, zona_d_id, tipo_id) -> tuple[Zona, Zona, TipoServicio]:
    try:
        zo = Zona.objects.get(pk=zona_o_id, empresa=empresa, es_activa=True)
        zd = Zona.objects.get(pk=zona_d_id, empresa=empresa, es_activa=True)
        ts = TipoServicio.objects.get(pk=tipo_id, empresa=empresa, es_activo=True)
    except (Zona.DoesNotExist, TipoServicio.DoesNotExist) as exc:
        raise ValidationError({'detail': 'Zona o tipo de servicio no pertenecen a la empresa seleccionada.'}) from exc
    return zo, zd, ts


def _payload_cotizacion_desde_request(data: dict) -> dict:
    payload = {
        'direccion_origen': (data.get('direccion_origen') or '').strip(),
        'direccion_destino': (data.get('direccion_destino') or '').strip(),
        'fecha_deseada': data.get('fecha_deseada'),
        'franja_horaria': data.get('franja_horaria') or 'manana',
        'descripcion': data.get('descripcion') or '',
        'latitud_origen': data.get('latitud_origen'),
        'longitud_origen': data.get('longitud_origen'),
        'latitud_destino': data.get('latitud_destino'),
        'longitud_destino': data.get('longitud_destino'),
        'zona_origen': data.get('zona_origen_id') or data.get('zona_origen'),
        'zona_destino': data.get('zona_destino_id') or data.get('zona_destino'),
        'tipo_servicio': data.get('tipo_servicio_id') or data.get('tipo_servicio'),
    }
    return payload


@transaction.atomic
def crear_cotizacion_empresa(
    empresa_id: int,
    cliente: Cliente,
    data: dict,
    *,
    auto_enviar: bool = True,
) -> Cotizacion:
    from django.utils import timezone

    empresa = obtener_empresa_publica(empresa_id)
    payload = _payload_cotizacion_desde_request(data)
    if not payload.get('fecha_deseada'):
        payload['fecha_deseada'] = timezone.localdate()

    if not payload.get('zona_origen') and payload.get('latitud_origen') is not None:
        res = resolver_zonas_traslado(
            empresa_id,
            {'lat': float(payload['latitud_origen']), 'lon': float(payload['longitud_origen'])},
            {'lat': float(payload['latitud_destino']), 'lon': float(payload['longitud_destino'])},
        )
        payload['zona_origen'] = res['zona_origen_id']
        payload['zona_destino'] = res['zona_destino_id']
    ser = CotizacionCreateSerializer(data=payload)
    ser.is_valid(raise_exception=True)
    vd = ser.validated_data
    _validar_recursos_empresa(
        empresa,
        vd['zona_origen'].id,
        vd['zona_destino'].id,
        vd['tipo_servicio'].id,
    )
    cotizacion = ser.save(cliente=cliente, empresa=empresa)
    calcular_precio_cotizacion(cotizacion)
    if auto_enviar:
        enviar_cotizacion(cotizacion)
    return cotizacion


def _mapear_categoria_empresa(empresa_id: int, categoria_origen: CategoriaObjeto | None) -> CategoriaObjeto | None:
    if not categoria_origen:
        return None
    if categoria_origen.empresa_id == empresa_id:
        return categoria_origen
    cat = CategoriaObjeto.objects.filter(empresa_id=empresa_id, nombre=categoria_origen.nombre).first()
    if cat:
        return cat
    return CategoriaObjeto.objects.filter(empresa_id=empresa_id).order_by('nombre').first()


def _mapear_tipo_servicio_empresa(empresa: Empresa, tipo_origen: TipoServicio) -> TipoServicio:
    if tipo_origen.empresa_id == empresa.id:
        return tipo_origen
    ts = TipoServicio.objects.filter(empresa=empresa, nombre=tipo_origen.nombre, es_activo=True).first()
    if ts:
        return ts
    alt = TipoServicio.objects.filter(empresa=empresa, es_activo=True).order_by('id').first()
    if not alt:
        raise ValidationError({'tipo_servicio': f'La empresa {empresa.nombre} no tiene tipos de servicio activos.'})
    return alt


def _mapear_servicio_adicional_empresa(empresa_id: int, servicio_origen: ServicioAdicional) -> ServicioAdicional | None:
    if servicio_origen.empresa_id == empresa_id:
        return servicio_origen
    return ServicioAdicional.objects.filter(empresa_id=empresa_id, nombre=servicio_origen.nombre, es_activo=True).first()


def _clonar_objetos_cotizacion(origen: Cotizacion, destino: Cotizacion) -> None:
    for obj in ObjetoMudanza.objects.filter(cotizacion=origen):
        ObjetoMudanza.objects.create(
            cotizacion=destino,
            categoria=_mapear_categoria_empresa(destino.empresa_id, obj.categoria),
            nombre=obj.nombre,
            descripcion=obj.descripcion,
            largo_cm=obj.largo_cm,
            ancho_cm=obj.ancho_cm,
            alto_cm=obj.alto_cm,
            peso_kg=obj.peso_kg,
            fragilidad=obj.fragilidad,
            cantidad=obj.cantidad,
        )


def _clonar_servicios_adicionales(origen: Cotizacion, destino: Cotizacion) -> None:
    for csa in CotizacionServicioAdicional.objects.filter(cotizacion=origen).select_related('servicio_adicional'):
        mapped = _mapear_servicio_adicional_empresa(destino.empresa_id, csa.servicio_adicional)
        if not mapped:
            continue
        precio_unit = mapped.precio
        if mapped.es_por_objeto:
            precio_total = precio_unit * csa.cantidad * destino.cantidad_objetos
        else:
            precio_total = precio_unit * csa.cantidad
        CotizacionServicioAdicional.objects.update_or_create(
            cotizacion=destino,
            servicio_adicional=mapped,
            defaults={
                'cantidad': csa.cantidad,
                'precio_unitario': precio_unit,
                'precio_total': precio_total,
            },
        )


def _aplicar_zonas_empresa(cotizacion: Cotizacion, empresa_id: int) -> None:
    if cotizacion.latitud_origen is None or cotizacion.latitud_destino is None:
        return
    res = resolver_zonas_traslado(
        empresa_id,
        {'lat': float(cotizacion.latitud_origen), 'lon': float(cotizacion.longitud_origen)},
        {'lat': float(cotizacion.latitud_destino), 'lon': float(cotizacion.longitud_destino)},
    )
    cotizacion.zona_origen_id = res['zona_origen_id']
    cotizacion.zona_destino_id = res['zona_destino_id']
    cotizacion.save(update_fields=['zona_origen_id', 'zona_destino_id'])


def _clonar_cotizacion_para_empresa(
    origen: Cotizacion,
    empresa: Empresa,
    cliente: Cliente,
    grupo: uuid.UUID,
) -> Cotizacion:
    tipo = _mapear_tipo_servicio_empresa(empresa, origen.tipo_servicio)
    cot = Cotizacion.objects.create(
        empresa=empresa,
        cliente=cliente,
        grupo_solicitud=grupo,
        direccion_origen=origen.direccion_origen,
        latitud_origen=origen.latitud_origen,
        longitud_origen=origen.longitud_origen,
        direccion_destino=origen.direccion_destino,
        latitud_destino=origen.latitud_destino,
        longitud_destino=origen.longitud_destino,
        tipo_servicio=tipo,
        fecha_deseada=origen.fecha_deseada,
        franja_horaria=origen.franja_horaria,
        descripcion=origen.descripcion,
        solicita_embalaje=origen.solicita_embalaje,
        estado='borrador',
    )
    _aplicar_zonas_empresa(cot, empresa.id)
    _clonar_objetos_cotizacion(origen, cot)
    cot.refresh_from_db()
    _clonar_servicios_adicionales(origen, cot)
    return cot


@transaction.atomic
def solicitar_propuestas_empresas(
    cliente: Cliente,
    cotizacion_origen_id: int,
    empresa_ids: list[int],
) -> dict[str, Any]:
    """
    A partir de una cotización borrador con inventario, genera propuestas (estado enviada)
    para cada empresa indicada, con precio IA y notificación al cliente.
    """
    if not empresa_ids:
        raise ValidationError({'empresa_ids': 'Indica al menos una empresa.'})

    try:
        origen = Cotizacion.objects.select_related('tipo_servicio', 'empresa').get(
            pk=cotizacion_origen_id,
            cliente=cliente,
        )
    except Cotizacion.DoesNotExist as exc:
        raise ValidationError({'cotizacion_id': 'Cotización no encontrada.'}) from exc

    if origen.estado != 'borrador':
        raise ValidationError({'detail': 'Solo puedes solicitar propuestas desde una cotización en borrador.'})

    if not ObjetoMudanza.objects.filter(cotizacion=origen).exists():
        raise ValidationError({'detail': 'Agrega al menos un objeto al inventario antes de solicitar propuestas.'})

    grupo = origen.grupo_solicitud or uuid.uuid4()
    origen.grupo_solicitud = grupo
    origen.save(update_fields=['grupo_solicitud'])

    ids_unicos = list(dict.fromkeys(int(e) for e in empresa_ids))
    propuestas: list[Cotizacion] = []

    for eid in ids_unicos:
        empresa = obtener_empresa_publica(eid)
        if origen.empresa_id == eid:
            cot = origen
            if cot.tipo_servicio.empresa_id != eid:
                cot.tipo_servicio = _mapear_tipo_servicio_empresa(empresa, origen.tipo_servicio)
            _aplicar_zonas_empresa(cot, eid)
            cot.grupo_solicitud = grupo
            cot.save(update_fields=['tipo_servicio', 'grupo_solicitud'])
        else:
            cot = _clonar_cotizacion_para_empresa(origen, empresa, cliente, grupo)

        calcular_precio_cotizacion(cot)
        enviar_cotizacion(cot)
        propuestas.append(cot)

    from apps.cotizaciones.serializers import CotizacionClienteAppSerializer

    return {
        'grupo_solicitud': str(grupo),
        'cotizaciones': CotizacionClienteAppSerializer(propuestas, many=True).data,
        'total': len(propuestas),
    }


def estimar_precio_empresa(empresa_id: int, data: dict, *, cliente: Cliente | None = None) -> dict[str, Any]:
    """Estimación: cotización temporal con cliente (obligatorio en BD); se elimina al finalizar."""
    from django.utils import timezone

    empresa = obtener_empresa_publica(empresa_id)
    payload = _payload_cotizacion_desde_request(data)
    if not payload.get('fecha_deseada'):
        payload['fecha_deseada'] = timezone.localdate()

    if not payload.get('zona_origen') and payload.get('latitud_origen') is not None:
        res = resolver_zonas_traslado(
            empresa_id,
            {'lat': float(payload['latitud_origen']), 'lon': float(payload['longitud_origen'])},
            {'lat': float(payload['latitud_destino']), 'lon': float(payload['longitud_destino'])},
        )
        payload['zona_origen'] = res['zona_origen_id']
        payload['zona_destino'] = res['zona_destino_id']

    if not payload.get('tipo_servicio'):
        ts_id = data.get('tipo_servicio_id')
        if ts_id:
            payload['tipo_servicio'] = ts_id
        else:
            ts = TipoServicio.objects.filter(empresa=empresa, es_activo=True).order_by('id').first()
            if not ts:
                raise ValidationError({'tipo_servicio': 'La empresa no tiene tipos de servicio configurados.'})
            payload['tipo_servicio'] = ts.id

    ser = CotizacionCreateSerializer(data=payload)
    ser.is_valid(raise_exception=True)
    vd = ser.validated_data
    if cliente is None:
        raise ValidationError({'detail': 'Se requiere cliente autenticado para estimar precio.'})

    cotizacion = Cotizacion(
        cliente=cliente,
        empresa=empresa,
        direccion_origen=vd['direccion_origen'],
        direccion_destino=vd['direccion_destino'],
        zona_origen=vd['zona_origen'],
        zona_destino=vd['zona_destino'],
        tipo_servicio=vd['tipo_servicio'],
        fecha_deseada=vd.get('fecha_deseada'),
        franja_horaria=vd.get('franja_horaria') or 'manana',
        descripcion=vd.get('descripcion') or '',
        latitud_origen=vd.get('latitud_origen'),
        longitud_origen=vd.get('longitud_origen'),
        latitud_destino=vd.get('latitud_destino'),
        longitud_destino=vd.get('longitud_destino'),
        estado='borrador',
    )
    cotizacion.save()
    try:
        calcular_precio_cotizacion(cotizacion)
        tarifa_ok = TarifaDistancia.objects.filter(
            zona_origen=cotizacion.zona_origen,
            zona_destino=cotizacion.zona_destino,
        ).exists()
        precio = cotizacion.precio_comercial_cliente
        return {
            'empresa': _empresa_publica(empresa),
            'zona_origen_nombre': cotizacion.zona_origen.nombre if cotizacion.zona_origen else '',
            'zona_destino_nombre': cotizacion.zona_destino.nombre if cotizacion.zona_destino else '',
            'tarifa_disponible': tarifa_ok,
            'distancia_km': float(cotizacion.distancia_km) if cotizacion.distancia_km is not None else None,
            'precio_total_servicio': float(precio) if precio is not None else None,
            'zona_origen_id': cotizacion.zona_origen_id,
            'zona_destino_id': cotizacion.zona_destino_id,
            'tipo_servicio_id': cotizacion.tipo_servicio_id,
        }
    finally:
        cotizacion.delete()


def comparar_precios_empresas(
    lat_o: float,
    lon_o: float,
    lat_d: float,
    lon_d: float,
    *,
    data: dict | None = None,
    cliente: Cliente | None = None,
    radio_km: float = 80.0,
    limite: int = 8,
) -> dict[str, Any]:
    base = data or {}
    empresas = listar_empresas_cercanas((lat_o + lat_d) / 2, (lon_o + lon_d) / 2, radio_km=radio_km, limite=limite)
    resultados = []
    for item in empresas:
        eid = item['id']
        try:
            est = estimar_precio_empresa(
                eid,
                {
                    **base,
                    'latitud_origen': lat_o,
                    'longitud_origen': lon_o,
                    'latitud_destino': lat_d,
                    'longitud_destino': lon_d,
                    'direccion_origen': base.get('direccion_origen') or 'Origen',
                    'direccion_destino': base.get('direccion_destino') or 'Destino',
                },
                cliente=cliente,
            )
            est['distancia_empresa_km'] = item.get('distancia_km')
            resultados.append(est)
        except ValidationError:
            continue
    resultados.sort(
        key=lambda x: (
            x.get('precio_total_servicio') is None,
            x.get('precio_total_servicio') or 10**12,
        )
    )
    return {'empresas': resultados, 'total': len(resultados)}
