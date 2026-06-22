from rest_framework.exceptions import PermissionDenied, ValidationError

from .tenant import resolve_empresa_for_user, usuario_es_plataforma


class TenantScopedViewMixin:
    """
    Filtra querysets por empresa del usuario.
    Superusuarios de plataforma ven todo; staff de empresa solo su inquilino.
    """

    empresa_field = 'empresa'
    empresa_lookup = 'empresa'
    require_active_subscription = True

    def _get_empresa_contexto(self):
        user = self.request.user
        if usuario_es_plataforma(user):
            empresa_id = self.request.query_params.get('empresa_id')
            if empresa_id:
                from .models import Empresa
                try:
                    return Empresa.objects.get(pk=empresa_id)
                except Empresa.DoesNotExist:
                    raise ValidationError({'empresa_id': 'Empresa no encontrada.'})
            return None
        empresa = resolve_empresa_for_user(user)
        if not empresa:
            raise PermissionDenied('Su cuenta no está asociada a ninguna empresa.')
        if self.require_active_subscription and not empresa.tiene_suscripcion_vigente:
            if not (user.is_superuser or getattr(user, 'rol', None) and user.rol.nombre in ('admin', 'administrador')):
                raise PermissionDenied('La suscripción de su empresa ha vencido. Renueve para continuar.')
        return empresa

    def get_queryset(self):
        qs = super().get_queryset()
        empresa = self._get_empresa_contexto()
        if empresa is None:
            return qs
        return qs.filter(**{self.empresa_lookup: empresa})

    def perform_create(self, serializer):
        empresa = self._get_empresa_contexto()
        if empresa is None:
            raise PermissionDenied('Debe especificar empresa_id o operar como usuario de empresa.')
        extra = {self.empresa_field: empresa}
        serializer.save(**extra)
