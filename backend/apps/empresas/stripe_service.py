"""Integración Stripe Checkout para suscripciones de empresas."""
from datetime import timedelta
from decimal import Decimal

import stripe
from django.conf import settings
from django.utils import timezone

from .models import Empresa, PlanSuscripcion, SuscripcionEmpresa


def _stripe_configured():
    return bool(getattr(settings, 'STRIPE_SECRET_KEY', ''))


def get_publishable_key():
    return getattr(settings, 'STRIPE_PUBLISHABLE_KEY', '')


def _init_stripe():
    if not _stripe_configured():
        raise ValueError('Stripe no está configurado (STRIPE_SECRET_KEY).')
    stripe.api_key = settings.STRIPE_SECRET_KEY


def _frontend_url(path=''):
    base = (settings.FRONTEND_URL or 'http://localhost:5173').rstrip('/')
    if not path:
        return base
    return f'{base}/{path.lstrip("/")}'


def crear_checkout_suscripcion(*, empresa, plan, admin_email, tipo='registro_empresa'):
    """Crea sesión Stripe Checkout y guarda el session id en la suscripción pendiente."""
    _init_stripe()
    if plan.precio_usd <= 0:
        raise ValueError('Este plan no requiere pago.')

    amount_cents = int(Decimal(plan.precio_usd) * 100)
    session = stripe.checkout.Session.create(
        mode='payment',
        payment_method_types=['card'],
        line_items=[{
            'price_data': {
                'currency': 'usd',
                'unit_amount': amount_cents,
                'product_data': {
                    'name': f'Suscripción {plan.nombre}',
                    'description': plan.descripcion or f'Plan {plan.duracion_dias} días — {empresa.nombre}',
                },
            },
            'quantity': 1,
        }],
        customer_email=admin_email,
        success_url=_frontend_url('/registro-empresa/exito?session_id={CHECKOUT_SESSION_ID}'),
        cancel_url=_frontend_url('/registro-empresa/suscripcion?cancelado=1'),
        metadata={
            'tipo': tipo,
            'empresa_id': str(empresa.id),
            'plan_codigo': plan.codigo,
        },
    )

    sub = (
        empresa.suscripciones.filter(estado='pendiente')
        .order_by('-creado_en')
        .first()
    )
    if sub:
        sub.stripe_checkout_session_id = session.id
        sub.save(update_fields=['stripe_checkout_session_id', 'actualizado_en'])

    return session


def activar_suscripcion_tras_pago(*, empresa, plan, session_id, monto_usd=None):
    """Activa empresa y suscripción tras pago confirmado."""
    hoy = timezone.now().date()
    sub = (
        empresa.suscripciones.filter(estado='pendiente')
        .order_by('-creado_en')
        .first()
    )
    if not sub:
        sub = SuscripcionEmpresa.objects.create(
            empresa=empresa,
            plan=plan,
            estado='pendiente',
            fecha_inicio=hoy,
            fecha_fin=hoy,
        )

    sub.estado = 'activa'
    sub.fecha_inicio = hoy
    sub.fecha_fin = hoy + timedelta(days=plan.duracion_dias)
    sub.precio_pagado_usd = monto_usd if monto_usd is not None else plan.precio_usd
    sub.referencia_pago = session_id
    sub.stripe_checkout_session_id = session_id
    sub.save()

    empresa.estado = 'activa'
    empresa.es_activa = True
    empresa.save(update_fields=['estado', 'es_activa', 'actualizado_en'])
    return sub


def procesar_checkout_session_completada(session):
    """Idempotente: activa suscripción si el checkout fue pagado."""
    metadata = session.get('metadata') or {}
    empresa_id = metadata.get('empresa_id')
    plan_codigo = metadata.get('plan_codigo')
    if not empresa_id or not plan_codigo:
        return None

    if session.get('payment_status') != 'paid':
        return None

    session_id = session.get('id', '')
    if SuscripcionEmpresa.objects.filter(
        stripe_checkout_session_id=session_id,
        estado='activa',
    ).exists():
        return Empresa.objects.filter(pk=empresa_id).first()

    try:
        empresa = Empresa.objects.get(pk=empresa_id)
        plan = PlanSuscripcion.objects.get(codigo=plan_codigo, es_activo=True)
    except (Empresa.DoesNotExist, PlanSuscripcion.DoesNotExist):
        return None

    amount = None
    if session.get('amount_total') is not None:
        amount = Decimal(session['amount_total']) / Decimal('100')

    activar_suscripcion_tras_pago(
        empresa=empresa,
        plan=plan,
        session_id=session_id,
        monto_usd=amount,
    )
    return empresa


def verificar_sesion_y_activar(session_id):
    """Consulta Stripe y activa si corresponde (redirect success del frontend)."""
    _init_stripe()
    session = stripe.checkout.Session.retrieve(session_id)
    if session.payment_status != 'paid':
        return None, 'El pago aún no está confirmado.'
    empresa = procesar_checkout_session_completada(session)
    if not empresa:
        return None, 'No se pudo activar la suscripción.'
    return empresa, None


def construir_evento_webhook(payload, sig_header):
    _init_stripe()
    secret = settings.STRIPE_WEBHOOK_SECRET
    if not secret:
        raise ValueError('STRIPE_WEBHOOK_SECRET no configurado.')
    return stripe.Webhook.construct_event(payload, sig_header, secret)
