from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    CheckoutRenovarSuscripcionView,
    EmpresaViewSet,
    PlanSuscripcionViewSet,
    PlataformaDashboardView,
    RegistroEmpresaView,
    StripeConfigView,
    StripeWebhookView,
    VerificarSesionStripeView,
)

router = DefaultRouter()
router.register('planes', PlanSuscripcionViewSet, basename='plan-suscripcion')
router.register('empresas', EmpresaViewSet, basename='empresa')

urlpatterns = [
    path('registro/', RegistroEmpresaView.as_view(), name='registro-empresa'),
    path('dashboard/', PlataformaDashboardView.as_view(), name='plataforma-dashboard'),
    path('stripe/config/', StripeConfigView.as_view(), name='stripe-config'),
    path('stripe/webhook/', StripeWebhookView.as_view(), name='stripe-webhook'),
    path('stripe/verificar-sesion/', VerificarSesionStripeView.as_view(), name='stripe-verificar-sesion'),
    path('stripe/checkout-renovar/', CheckoutRenovarSuscripcionView.as_view(), name='stripe-checkout-renovar'),
    path('', include(router.urls)),
]
