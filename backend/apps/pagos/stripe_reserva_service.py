"""Stripe Checkout para pagos de reservas (app cliente)."""
from decimal import Decimal

import stripe
from django.conf import settings
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.reservas.models import Reserva

from .models import MetodoPago, Pago
from .services import PagoService


def _stripe_configured() -> bool:
    return bool(getattr(settings, 'STRIPE_SECRET_KEY', ''))


def get_publishable_key() -> str:
    return getattr(settings, 'STRIPE_PUBLISHABLE_KEY', '')


def _init_stripe() -> None:
    if not _stripe_configured():
        raise ValueError('Stripe no está configurado (STRIPE_SECRET_KEY).')
    stripe.api_key = settings.STRIPE_SECRET_KEY


def _app_stripe_url(path: str) -> str:
    base = (getattr(settings, 'APP_API_BASE_URL', None) or '').rstrip('/')
    if not base:
        origin = (getattr(settings, 'ALLOWED_HOSTS', ['localhost']) or ['localhost'])[0]
        if origin in ('*', ''):
            origin = 'localhost:8000'
        base = f'http://{origin}/api/app-cliente'
    return f'{base}/{path.lstrip("/")}'


def _monto_reserva(reserva: Reserva) -> Decimal:
    total = reserva.cotizacion.precio_comercial_cliente
    if total is None or total <= 0:
        raise ValidationError({'monto': 'La reserva no tiene un monto válido para cobrar.'})
    return Decimal(str(total)).quantize(Decimal('0.01'))


def _obtener_metodo_stripe(empresa_id: int | None) -> MetodoPago:
    filtros = {'nombre': 'Tarjeta (Stripe)', 'proveedor': 'stripe', 'es_activo': True}
    if empresa_id:
        mp = MetodoPago.objects.filter(empresa_id=empresa_id, **filtros).first()
        if mp:
            return mp
    mp = MetodoPago.objects.filter(empresa__isnull=True, **filtros).first()
    if mp:
        return mp
    return MetodoPago.objects.create(
        empresa_id=empresa_id,
        nombre='Tarjeta (Stripe)',
        tipo='tarjeta',
        proveedor='stripe',
        es_activo=True,
    )


@transaction.atomic
def crear_checkout_pago_reserva(
    reserva: Reserva,
    *,
    tipo_pago: str = 'total',
    success_url: str | None = None,
    cancel_url: str | None = None,
) -> dict:
    """Crea pago pendiente + sesión Stripe Checkout; devuelve URL para la app."""
    if reserva.estado != 'pendiente':
        raise ValidationError({'detail': 'Solo se puede pagar una reserva en estado pendiente.'})

    if Pago.objects.filter(reserva=reserva, tipo_pago=tipo_pago, estado='completado').exists():
        raise ValidationError({'detail': 'Esta reserva ya tiene un pago confirmado.'})

    monto = _monto_reserva(reserva)
    empresa_id = getattr(reserva.cotizacion, 'empresa_id', None)
    metodo = _obtener_metodo_stripe(empresa_id)

    pago = Pago.objects.create(
        reserva=reserva,
        metodo_pago=metodo,
        tipo_pago=tipo_pago,
        monto=monto,
        estado='pendiente',
        referencia_transaccion='',
    )

    _init_stripe()
    moneda = getattr(settings, 'STRIPE_RESERVA_CURRENCY', 'bob').lower()
    amount_minor = int(monto * 100)

    codigo = reserva.codigo_confirmacion or f'RES-{reserva.pk}'
    session = stripe.checkout.Session.create(
        mode='payment',
        payment_method_types=['card'],
        line_items=[
            {
                'price_data': {
                    'currency': moneda,
                    'unit_amount': amount_minor,
                    'product_data': {
                        'name': f'Mudanza {codigo}',
                        'description': (
                            f'{reserva.cotizacion.zona_origen} → {reserva.cotizacion.zona_destino}'
                            if reserva.cotizacion.zona_origen and reserva.cotizacion.zona_destino
                            else 'Pago total del servicio de mudanza'
                        ),
                    },
                },
                'quantity': 1,
            }
        ],
        metadata={
            'tipo': 'pago_reserva',
            'pago_id': str(pago.id),
            'reserva_id': str(reserva.id),
        },
        success_url=success_url
        or _app_stripe_url('pagos/stripe/retorno/?result=ok&session_id={CHECKOUT_SESSION_ID}'),
        cancel_url=cancel_url
        or _app_stripe_url('pagos/stripe/retorno/?result=cancel&session_id={CHECKOUT_SESSION_ID}'),
    )

    pago.referencia_transaccion = session.id
    pago.save(update_fields=['referencia_transaccion', 'actualizado_en'])

    return {
        'checkout_url': session.url,
        'session_id': session.id,
        'pago_id': pago.id,
        'monto': str(monto),
        'moneda': moneda.upper(),
        'publishable_key': get_publishable_key(),
    }


def procesar_checkout_pago_reserva(session: dict) -> Pago | None:
    """Confirma pago tras checkout.session.completed o verificación manual."""
    metadata = session.get('metadata') or {}
    if metadata.get('tipo') != 'pago_reserva':
        return None
    if session.get('payment_status') != 'paid':
        return None

    pago_id = metadata.get('pago_id')
    if not pago_id:
        return None

    try:
        pago = Pago.objects.select_related('reserva', 'reserva__cliente__usuario').get(pk=pago_id)
    except Pago.DoesNotExist:
        return None

    if pago.estado == 'completado':
        return pago

    ref = session.get('payment_intent') or session.get('id') or ''
    verificador = pago.reserva.cliente.usuario
    return PagoService.verificar_pago(pago, verificador, referencia_banco=str(ref)[:100])


def verificar_sesion_pago_reserva(session_id: str) -> tuple[Pago | None, str | None]:
    _init_stripe()
    session = stripe.checkout.Session.retrieve(session_id)
    if session.payment_status != 'paid':
        return None, 'El pago aún no está confirmado en Stripe.'
    pago = procesar_checkout_pago_reserva(session)
    if not pago:
        return None, 'No se pudo registrar el pago de la reserva.'
    return pago, None
