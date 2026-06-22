"""Helpers para filtrar querysets por empresa (multi-inquilino)."""
from django.db.models import Q

from .tenant import resolve_empresa_for_user, usuario_es_plataforma


def aplicar_filtro_empresa(request, qs, campo='empresa', *, campo_cotizacion_fallback=None):
    """
    Restringe un queryset al inquilino del usuario autenticado.

    campo_cotizacion_fallback: p. ej. 'cotizacion__empresa' o 'reserva__cotizacion__empresa'
    para incluir registros creados desde app cliente donde reserva.empresa quedó null
  pero cotizacion.empresa sí está asignada.
    """
    user = request.user
    if not user.is_authenticated:
        return qs.none()
    if usuario_es_plataforma(user):
        empresa_id = request.query_params.get('empresa_id')
        if empresa_id:
            filtro_id = {f'{campo}_id': empresa_id}
            if campo_cotizacion_fallback:
                return qs.filter(
                    Q(**filtro_id) | Q(**{f'{campo_cotizacion_fallback}_id': empresa_id})
                )
            return qs.filter(**filtro_id)
        return qs
    empresa = resolve_empresa_for_user(user)
    if empresa:
        if campo_cotizacion_fallback:
            return qs.filter(
                Q(**{campo: empresa}) | Q(**{campo_cotizacion_fallback: empresa})
            )
        return qs.filter(**{campo: empresa})
    return qs.none()


def empresa_para_creacion(request):
    """Empresa a asignar al crear un registro."""
    user = request.user
    if usuario_es_plataforma(user):
        empresa_id = request.data.get('empresa') or request.data.get('empresa_id')
        if empresa_id:
            from .models import Empresa
            return Empresa.objects.filter(pk=empresa_id).first()
        return None
    return resolve_empresa_for_user(user)


def empresa_desde_request(request):
    """Empresa activa del request (APIView / acciones sin ViewSet)."""
    user = request.user
    if not user.is_authenticated:
        return None
    if usuario_es_plataforma(user):
        empresa_id = request.query_params.get('empresa_id') or request.data.get('empresa_id')
        if empresa_id:
            from .models import Empresa
            try:
                return Empresa.objects.get(pk=empresa_id)
            except Empresa.DoesNotExist:
                return None
        return None
    return resolve_empresa_for_user(user)
