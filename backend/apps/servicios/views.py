from rest_framework import viewsets

from apps.empresas.mixins import TenantScopedViewMixin
from apps.inventario.access import es_cliente_portal

from .models import TipoServicio, ServicioAdicional
from .serializers import TipoServicioSerializer, ServicioAdicionalSerializer


class TipoServicioViewSet(TenantScopedViewMixin, viewsets.ModelViewSet):
    queryset = TipoServicio.objects.filter(es_activo=True).order_by('nombre')
    serializer_class = TipoServicioSerializer
    search_fields = ('nombre',)


class ServicioAdicionalViewSet(TenantScopedViewMixin, viewsets.ModelViewSet):
    queryset = ServicioAdicional.objects.filter(es_activo=True).order_by('nombre')
    serializer_class = ServicioAdicionalSerializer
    search_fields = ('nombre',)

    def get_queryset(self):
        u = self.request.user
        if es_cliente_portal(u):
            empresa_id = self.request.query_params.get('empresa_id')
            qs = ServicioAdicional.objects.filter(es_activo=True).order_by('nombre')
            if empresa_id:
                return qs.filter(empresa_id=empresa_id)
            return qs.none()
        return super().get_queryset()
