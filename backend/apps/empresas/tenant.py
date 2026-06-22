"""
Utilidades de contexto multi-inquilino.
"""
from threading import local

_tenant_local = local()


def set_current_empresa(empresa):
    _tenant_local.empresa = empresa


def get_current_empresa():
    return getattr(_tenant_local, 'empresa', None)


def clear_current_empresa():
    if hasattr(_tenant_local, 'empresa'):
        del _tenant_local.empresa


def resolve_empresa_for_user(user):
    """Empresa activa del usuario autenticado."""
    if not user or not getattr(user, 'is_authenticated', False):
        return None
    if getattr(user, 'is_superuser', False) and not getattr(user, 'empresa_id', None):
        return get_current_empresa()
    return getattr(user, 'empresa', None)


def usuario_es_plataforma(user):
    """Superusuario de la plataforma (sin empresa asignada)."""
    return bool(
        user
        and user.is_authenticated
        and user.is_superuser
        and not getattr(user, 'empresa_id', None)
    )
