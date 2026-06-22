from .tenant import clear_current_empresa, set_current_empresa


class TenantMiddleware:
    """Resuelve la empresa del inquilino desde el usuario autenticado."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        clear_current_empresa()
        user = getattr(request, 'user', None)
        if user and user.is_authenticated and getattr(user, 'empresa_id', None):
            set_current_empresa(user.empresa)
        response = self.get_response(request)
        clear_current_empresa()
        return response
