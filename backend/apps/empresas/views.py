from datetime import timedelta

from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.usuarios.serializers import UsuarioTokenObtainPairSerializer

from .models import Empresa, PlanSuscripcion, SuscripcionEmpresa
from .serializers import (
    CheckoutRenovarSerializer,
    EmpresaListSerializer,
    EmpresaSerializer,
    PlanSuscripcionSerializer,
    RegistroEmpresaSerializer,
    RenovarSuscripcionSerializer,
    SuscripcionEmpresaSerializer,
    VerificarSesionStripeSerializer,
)
from . import stripe_service
from .tenant import usuario_es_plataforma

import stripe


def _tokens_para_usuario(user):
    refresh = UsuarioTokenObtainPairSerializer.get_token(user)
    return {'refresh': str(refresh), 'access': str(refresh.access_token)}


class EsSuperAdminPlataforma(BasePermission):
    """Solo superusuarios sin empresa (operadores de la plataforma)."""

    def has_permission(self, request, view):
        return usuario_es_plataforma(request.user)


class PlanSuscripcionViewSet(viewsets.ReadOnlyModelViewSet):
    """Catálogo público de planes."""

    queryset = PlanSuscripcion.objects.filter(es_activo=True)
    serializer_class = PlanSuscripcionSerializer
    permission_classes = [AllowAny]
    pagination_class = None


class RegistroEmpresaView(APIView):
    """Registro de nueva empresa de mudanzas con plan de suscripción."""

    permission_classes = [AllowAny]

    @extend_schema(request=RegistroEmpresaSerializer)
    def post(self, request):
        ser = RegistroEmpresaSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = ser.save()
        empresa = result['empresa']
        admin = result['admin']
        plan = empresa.suscripciones.order_by('-creado_en').first().plan

        payload = {
            'empresa': EmpresaSerializer(empresa).data,
            'empresa_slug': empresa.slug,
            'requiere_pago': plan.precio_usd > 0,
            'checkout_url': None,
            'tokens': None,
        }

        if plan.precio_usd > 0:
            try:
                session = stripe_service.crear_checkout_suscripcion(
                    empresa=empresa,
                    plan=plan,
                    admin_email=admin.email,
                    tipo='registro_empresa',
                )
                payload['checkout_url'] = session.url
                payload['mensaje'] = 'Empresa creada. Complete el pago en Stripe para activar su portal.'
            except ValueError as exc:
                return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        else:
            payload['tokens'] = _tokens_para_usuario(admin)
            payload['mensaje'] = 'Empresa registrada. Acceso activo por período de prueba.'

        return Response(payload, status=status.HTTP_201_CREATED)


class EmpresaViewSet(viewsets.ModelViewSet):
    """
    Gestión de empresas.
    - Super-admin plataforma: CRUD completo.
    - Admin empresa: solo lectura de su propia empresa.
    """

    queryset = Empresa.objects.all().select_related('administrador').prefetch_related('suscripciones__plan')

    def get_permissions(self):
        if self.action in ('list', 'create', 'destroy', 'renovar_suscripcion', 'suspender', 'activar'):
            return [IsAuthenticated(), EsSuperAdminPlataforma()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action == 'list':
            return EmpresaListSerializer
        return EmpresaSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        if usuario_es_plataforma(self.request.user):
            return qs
        if self.request.user.empresa_id:
            return qs.filter(pk=self.request.user.empresa_id)
        return qs.none()

    @action(detail=True, methods=['post'])
    def renovar_suscripcion(self, request, pk=None):
        empresa = self.get_object()
        ser = RenovarSuscripcionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        plan = PlanSuscripcion.objects.get(codigo=ser.validated_data['plan_codigo'], es_activo=True)
        hoy = timezone.now().date()
        sub = SuscripcionEmpresa.objects.create(
            empresa=empresa,
            plan=plan,
            estado='activa',
            fecha_inicio=hoy,
            fecha_fin=hoy + timedelta(days=plan.duracion_dias),
            precio_pagado_usd=plan.precio_usd,
            referencia_pago=ser.validated_data.get('referencia_pago', ''),
        )
        empresa.estado = 'activa'
        empresa.es_activa = True
        empresa.save(update_fields=['estado', 'es_activa'])
        return Response(SuscripcionEmpresaSerializer(sub).data)

    @action(detail=True, methods=['post'])
    def suspender(self, request, pk=None):
        empresa = self.get_object()
        empresa.estado = 'suspendida'
        empresa.es_activa = False
        empresa.save(update_fields=['estado', 'es_activa'])
        return Response(EmpresaSerializer(empresa).data)

    @action(detail=True, methods=['post'])
    def activar(self, request, pk=None):
        empresa = self.get_object()
        empresa.estado = 'activa'
        empresa.es_activa = True
        empresa.save(update_fields=['estado', 'es_activa'])
        return Response(EmpresaSerializer(empresa).data)


class PlataformaDashboardView(APIView):
    """KPIs para el panel super-admin de la plataforma."""

    permission_classes = [IsAuthenticated, EsSuperAdminPlataforma]

    def get(self, request):
        total = Empresa.objects.count()
        activas = Empresa.objects.filter(es_activa=True, estado='activa').count()
        en_prueba = Empresa.objects.filter(estado='prueba').count()
        vencidas = 0
        for emp in Empresa.objects.prefetch_related('suscripciones'):
            if not emp.tiene_suscripcion_vigente:
                vencidas += 1
        return Response({
            'total_empresas': total,
            'empresas_activas': activas,
            'empresas_en_prueba': en_prueba,
            'empresas_suscripcion_vencida': vencidas,
            'planes_disponibles': PlanSuscripcionSerializer(
                PlanSuscripcion.objects.filter(es_activo=True), many=True
            ).data,
        })


class StripeConfigView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            'publishable_key': stripe_service.get_publishable_key(),
            'stripe_configurado': stripe_service._stripe_configured(),
        })


class VerificarSesionStripeView(APIView):
    """Tras redirect de Stripe Checkout: activa suscripción y devuelve JWT."""

    permission_classes = [AllowAny]

    @extend_schema(request=VerificarSesionStripeSerializer)
    def post(self, request):
        ser = VerificarSesionStripeSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        session_id = ser.validated_data['session_id']
        try:
            empresa, error = stripe_service.verificar_sesion_y_activar(session_id)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if error:
            return Response({'detail': error}, status=status.HTTP_400_BAD_REQUEST)
        admin = empresa.administrador
        if not admin:
            return Response({'detail': 'Empresa sin administrador.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        return Response({
            'empresa': EmpresaSerializer(empresa).data,
            'empresa_slug': empresa.slug,
            'tokens': _tokens_para_usuario(admin),
            'mensaje': 'Pago confirmado. Bienvenido a su portal.',
        })


@method_decorator(csrf_exempt, name='dispatch')
class StripeWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        sig = request.META.get('HTTP_STRIPE_SIGNATURE', '')
        try:
            event = stripe_service.construir_evento_webhook(request.body, sig)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except stripe.error.SignatureVerificationError:
            return Response({'detail': 'Firma de webhook inválida.'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return Response({'detail': 'Error al procesar webhook.'}, status=status.HTTP_400_BAD_REQUEST)

        if event['type'] == 'checkout.session.completed':
            session = event['data']['object']
            meta = (session.get('metadata') or {})
            if meta.get('tipo') == 'pago_reserva':
                from apps.pagos.stripe_reserva_service import procesar_checkout_pago_reserva

                procesar_checkout_pago_reserva(session)
            else:
                stripe_service.procesar_checkout_session_completada(session)
        return Response({'received': True})


class CheckoutRenovarSuscripcionView(APIView):
    """Admin de empresa: genera checkout Stripe para renovar plan."""

    permission_classes = [IsAuthenticated]

    @extend_schema(request=CheckoutRenovarSerializer)
    def post(self, request):
        user = request.user
        if not user.empresa_id:
            return Response({'detail': 'Sin empresa asociada.'}, status=status.HTTP_403_FORBIDDEN)
        rol = getattr(user.rol, 'nombre', '') or ''
        if rol.lower() not in ('admin', 'administrador') and not user.is_superuser:
            return Response({'detail': 'Solo el administrador de la empresa puede renovar.'}, status=status.HTTP_403_FORBIDDEN)

        ser = CheckoutRenovarSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        empresa = user.empresa
        plan = PlanSuscripcion.objects.get(codigo=ser.validated_data['plan_codigo'], es_activo=True)
        if plan.precio_usd <= 0:
            return Response({'detail': 'Use el plan de prueba desde registro.'}, status=status.HTTP_400_BAD_REQUEST)

        hoy = timezone.now().date()
        SuscripcionEmpresa.objects.create(
            empresa=empresa,
            plan=plan,
            estado='pendiente',
            fecha_inicio=hoy,
            fecha_fin=hoy,
        )
        try:
            session = stripe_service.crear_checkout_suscripcion(
                empresa=empresa,
                plan=plan,
                admin_email=user.email,
                tipo='renovacion_empresa',
            )
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({'checkout_url': session.url})
