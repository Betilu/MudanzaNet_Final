from rest_framework import viewsets
from apps.empresas.mixins import TenantScopedViewMixin
from apps.empresas.querysets import aplicar_filtro_empresa
from .models import Zona, TarifaDistancia
from .serializers import ZonaSerializer, TarifaDistanciaSerializer


class ZonaViewSet(TenantScopedViewMixin, viewsets.ModelViewSet):
    queryset = Zona.objects.all().order_by('nombre')
    serializer_class = ZonaSerializer
    search_fields = ('nombre', 'distrito')


class TarifaDistanciaViewSet(viewsets.ModelViewSet):
    queryset = TarifaDistancia.objects.select_related('zona_origen', 'zona_destino').all()
    serializer_class = TarifaDistanciaSerializer
    filterset_fields = ('zona_origen', 'zona_destino')

    def get_queryset(self):
        qs = TarifaDistancia.objects.select_related('zona_origen', 'zona_destino').all()
        return aplicar_filtro_empresa(self.request, qs, 'zona_origen__empresa')
