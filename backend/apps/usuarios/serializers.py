from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import Usuario, Rol, Permiso, RolPermiso, Grupo, ConfiguracionSistema, BitacoraAuditoria


def _permisos_nombres_usuario(user):
    # Solo superusuario: bypass global. is_staff no expande permisos (evita saltarse ABAC/UI).
    if getattr(user, 'is_superuser', False):
        return list(Permiso.objects.values_list('nombre', flat=True))
    nombres = set()
    rol = getattr(user, 'rol', None)
    if rol:
        nombres.update(
            rol.permisos_asignados.values_list('permiso__nombre', flat=True).distinct()
        )
    qs_grupos = user.grupos.filter(es_activo=True) if getattr(user, 'pk', None) else Grupo.objects.none()
    nombres.update(
        Permiso.objects.filter(grupos__in=qs_grupos).values_list('nombre', flat=True).distinct()
    )
    return sorted(nombres)


def _resolver_usuario_login(email, empresa_slug=''):
    """
    Localiza la cuenta por email (y opcionalmente slug de empresa).
    Si el slug no coincide, hace fallback por email antes de fallar.
    """
    from rest_framework.exceptions import AuthenticationFailed

    from apps.empresas.models import Empresa

    email = (email or '').strip().lower()
    empresa_slug = (empresa_slug or '').strip().lower()

    if empresa_slug:
        empresa = Empresa.objects.filter(slug=empresa_slug).first()
        if empresa:
            username = Usuario.build_username(email, empresa)
            user = Usuario.objects.filter(
                username=username, is_active=True, es_activo=True,
            ).select_related('empresa').first()
            if user:
                return user

    platform_user = Usuario.objects.filter(
        email__iexact=email, empresa__isnull=True, is_active=True, es_activo=True,
    ).first()
    if platform_user:
        return platform_user

    matches = list(
        Usuario.objects.filter(
            email__iexact=email, is_active=True, es_activo=True, empresa__isnull=False,
        ).select_related('empresa')
    )
    activas = [u for u in matches if u.empresa and u.empresa.es_activa]
    if len(activas) == 1:
        return activas[0]
    if len(matches) == 1:
        return matches[0]
    if len(matches) > 1:
        raise AuthenticationFailed(
            'Hay varias cuentas con este correo. Indique el identificador de empresa (slug).',
            code='authorization',
        )

    return Usuario.objects.filter(
        username__iexact=email, is_active=True, es_activo=True,
    ).select_related('empresa').first()


class UsuarioTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Login con email + contraseña; opcional empresa_slug para multi-inquilino."""

    empresa_slug = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # El cliente envía email, no username interno.
        if 'username' in self.fields:
            self.fields['email'] = self.fields.pop('username')
            self.fields['email'].label = 'Email'

    def validate(self, attrs):
        from django.utils import timezone
        from rest_framework.exceptions import AuthenticationFailed

        from .audit import registrar_bitacora
        from .login_guard import assert_login_not_locked, clear_login_guard, record_login_failure

        request = self.context.get('request')
        email = (attrs.get('email') or attrs.get('username') or '').strip().lower()
        password = attrs.get('password')
        empresa_slug = (attrs.get('empresa_slug') or '').strip().lower()
        attrs['email'] = email

        assert_login_not_locked(request, email)

        try:
            user = _resolver_usuario_login(email, empresa_slug)
        except AuthenticationFailed:
            record_login_failure(request, email)
            raise

        if not user or not user.check_password(password):
            record_login_failure(request, email)
            raise AuthenticationFailed('Credenciales inválidas.', code='authorization')

        if not user.is_active or not user.es_activo:
            record_login_failure(request, email)
            raise AuthenticationFailed('Cuenta inactiva.', code='authorization')

        if user.empresa_id and not user.empresa.es_activa:
            record_login_failure(request, email)
            if user.empresa.estado == 'pendiente_pago':
                raise AuthenticationFailed(
                    'Su empresa está pendiente de pago. Complete el checkout de Stripe o contacte soporte.',
                    code='authorization',
                )
            raise AuthenticationFailed('La empresa asociada está suspendida.', code='authorization')

        clear_login_guard(request, email)

        self.user = user
        user.ultimo_login = timezone.now()
        user.save(update_fields=['ultimo_login'])

        refresh = self.get_token(user)
        data = {
            'refresh': str(refresh),
            'access': str(refresh.access_token),
        }
        registrar_bitacora(
            user,
            'login',
            request=request,
            detalles={'email': user.email, 'empresa_slug': empresa_slug or None},
        )
        return data

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['email'] = user.email
        token['nombre'] = user.nombre
        token['rol_nombre'] = user.rol.nombre if user.rol else None
        token['is_superuser'] = user.is_superuser
        token['permisos'] = _permisos_nombres_usuario(user)
        token['empresa_id'] = user.empresa_id
        if user.empresa_id:
            token['empresa_nombre'] = user.empresa.nombre
            token['empresa_slug'] = user.empresa.slug
        token['es_plataforma'] = bool(user.is_superuser and not user.empresa_id)
        return token


class RolSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rol
        fields = ('id', 'nombre', 'descripcion', 'es_activo')


class UsuarioSerializer(serializers.ModelSerializer):
    rol_nombre = serializers.CharField(source='rol.nombre', read_only=True)

    class Meta:
        model = Usuario
        fields = (
            'id', 'email', 'nombre', 'apellido', 'telefono', 'avatar_url',
            'rol', 'rol_nombre', 'es_activo', 'creado_en'
        )
        read_only_fields = ('email', 'creado_en')


class UsuarioRegistroSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    empresa_slug = serializers.SlugField(
        required=False,
        allow_blank=True,
        help_text='Slug de la empresa de mudanzas a la que se registra el cliente.',
    )

    class Meta:
        model = Usuario
        fields = ('email', 'nombre', 'apellido', 'password', 'telefono', 'empresa_slug')

    def create(self, validated_data):
        password = validated_data.pop('password')
        empresa_slug = validated_data.pop('empresa_slug', '').strip()

        from apps.empresas.models import Empresa

        empresa = None
        if empresa_slug:
            try:
                empresa = Empresa.objects.get(slug=empresa_slug, es_activa=True)
            except Empresa.DoesNotExist:
                raise serializers.ValidationError({'empresa_slug': 'Empresa no encontrada.'})
        elif self.context.get('request') and self.context['request'].user.empresa_id:
            empresa = self.context['request'].user.empresa

        rol_qs = Rol.objects.filter(nombre='cliente', es_activo=True)
        if empresa:
            rol_cliente = rol_qs.filter(empresa=empresa).first()
        else:
            rol_cliente = rol_qs.filter(empresa__isnull=True).first()
        if not rol_cliente:
            rol_cliente, _ = Rol.objects.get_or_create(
                empresa=empresa,
                nombre='cliente',
                defaults={
                    'descripcion': 'Cliente del sistema (app móvil y portal)',
                    'es_activo': True,
                },
            )

        user = Usuario.objects.create_user(**validated_data, password=password, empresa=empresa)
        user.rol = rol_cliente
        user.save(update_fields=['rol'])

        from apps.clientes.models import Cliente
        Cliente.objects.create(
            usuario=user,
            empresa=empresa,
            tipo_cliente='residencial',
            preferencia_comunicacion='email',
        )

        return user


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    new_password_confirm = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        from django.contrib.auth.password_validation import validate_password
        from django.contrib.auth.tokens import default_token_generator
        from django.utils.encoding import force_str
        from django.utils.http import urlsafe_base64_decode

        if attrs['new_password'] != attrs['new_password_confirm']:
            raise serializers.ValidationError({'new_password_confirm': 'Las contraseñas no coinciden.'})
        try:
            uid = force_str(urlsafe_base64_decode(attrs['uid']))
            user = Usuario.objects.get(pk=uid)
        except (Usuario.DoesNotExist, ValueError, TypeError, OverflowError):
            raise serializers.ValidationError(
                {'non_field_errors': ['El enlace de recuperación no es válido o ha expirado.']}
            )

        if not user.is_active or not user.es_activo:
            raise serializers.ValidationError(
                {'non_field_errors': ['El enlace de recuperación no es válido o ha expirado.']}
            )

        if not default_token_generator.check_token(user, attrs['token']):
            raise serializers.ValidationError(
                {'non_field_errors': ['El enlace de recuperación no es válido o ha expirado.']}
            )

        validate_password(attrs['new_password'], user=user)
        attrs['user'] = user
        return attrs

    def save(self):
        user = self.validated_data['user']
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password'])
        return user


class ConfiguracionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConfiguracionSistema
        fields = ('id', 'clave', 'valor', 'tipo_dato', 'descripcion')


class BitacoraSerializer(serializers.ModelSerializer):
    usuario_email = serializers.CharField(source='usuario.email', read_only=True, allow_null=True)

    class Meta:
        model = BitacoraAuditoria
        fields = ('id', 'usuario', 'usuario_email', 'accion', 'entidad_tipo', 'entidad_id', 'detalles', 'creado_en')


class BitacoraAdminSerializer(BitacoraSerializer):
    class Meta(BitacoraSerializer.Meta):
        fields = BitacoraSerializer.Meta.fields + ('direccion_ip', 'user_agent')


class PermisoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permiso
        fields = ('id', 'nombre', 'modulo', 'descripcion', 'tipo_componente')


class GrupoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Grupo
        fields = ('id', 'nombre', 'descripcion', 'es_activo')


class GrupoConPermisosSerializer(serializers.ModelSerializer):
    permisos = PermisoSerializer(many=True, read_only=True)
    permiso_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)

    class Meta:
        model = Grupo
        fields = ('id', 'nombre', 'descripcion', 'es_activo', 'permisos', 'permiso_ids')

    def create(self, validated_data):
        permiso_ids = validated_data.pop('permiso_ids', None) or []
        g = Grupo.objects.create(**validated_data)
        if permiso_ids:
            g.permisos.set(Permiso.objects.filter(pk__in=permiso_ids))
        return g

    def update(self, instance, validated_data):
        permiso_ids = validated_data.pop('permiso_ids', None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if permiso_ids is not None:
            instance.permisos.set(Permiso.objects.filter(pk__in=permiso_ids))
        return instance


class UsuarioPerfilSerializer(serializers.ModelSerializer):
    rol_nombre = serializers.CharField(source='rol.nombre', read_only=True, allow_null=True)
    nombre_completo = serializers.CharField(read_only=True)
    permisos = serializers.SerializerMethodField()
    grupos = GrupoSerializer(many=True, read_only=True)
    empresa_id = serializers.IntegerField(source='empresa.id', read_only=True, allow_null=True)
    empresa_nombre = serializers.CharField(source='empresa.nombre', read_only=True, allow_null=True)
    empresa_slug = serializers.CharField(source='empresa.slug', read_only=True, allow_null=True)
    suscripcion_vigente = serializers.SerializerMethodField()
    es_plataforma = serializers.SerializerMethodField()

    class Meta:
        model = Usuario
        fields = (
            'id', 'email', 'nombre', 'apellido', 'nombre_completo', 'telefono', 'avatar_url',
            'preferencias_comunicacion', 'preferencias_ui', 'rol', 'rol_nombre', 'grupos',
            'is_staff', 'is_superuser', 'permisos',
            'empresa_id', 'empresa_nombre', 'empresa_slug', 'suscripcion_vigente', 'es_plataforma',
        )
        read_only_fields = ('email', 'permisos', 'is_superuser', 'grupos')

    def validate_preferencias_ui(self, value):
        from .atajos import validar_preferencias_ui
        try:
            return validar_preferencias_ui(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc

    def get_permisos(self, obj):
        return _permisos_nombres_usuario(obj)

    def get_suscripcion_vigente(self, obj):
        if not obj.empresa_id:
            return True
        return obj.empresa.tiene_suscripcion_vigente

    def get_es_plataforma(self, obj):
        return bool(obj.is_superuser and not obj.empresa_id)


class RolConPermisosSerializer(serializers.ModelSerializer):
    permisos = PermisoSerializer(many=True, read_only=True)
    permiso_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)

    class Meta:
        model = Rol
        fields = ('id', 'nombre', 'descripcion', 'es_activo', 'permisos', 'permiso_ids')

    def update(self, instance, validated_data):
        permiso_ids = validated_data.pop('permiso_ids', None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if permiso_ids is not None:
            RolPermiso.objects.filter(rol=instance).delete()
            for pid in permiso_ids:
                try:
                    perm = Permiso.objects.get(pk=pid)
                    RolPermiso.objects.create(rol=instance, permiso=perm)
                except Permiso.DoesNotExist:
                    pass
        return instance


class UsuarioAdminSerializer(serializers.ModelSerializer):
    """Para crear/editar usuarios desde admin. Soporta password y creación de Cliente/Personal."""
    password = serializers.CharField(write_only=True, required=False, min_length=8)
    rol_nombre = serializers.CharField(source='rol.nombre', read_only=True)
    grupos = GrupoSerializer(many=True, read_only=True)
    grupo_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)
    crear_cliente = serializers.BooleanField(write_only=True, required=False, default=False)
    crear_personal = serializers.BooleanField(write_only=True, required=False, default=False)
    tipo_cliente = serializers.ChoiceField(
        choices=[('residencial', 'Residencial'), ('empresarial', 'Empresarial')],
        write_only=True, required=False
    )
    tipo_personal = serializers.ChoiceField(
        choices=[('conductor', 'Conductor'), ('cargador', 'Cargador')],
        write_only=True, required=False
    )
    numero_licencia = serializers.CharField(write_only=True, required=False)
    tipo_licencia = serializers.CharField(write_only=True, required=False)
    fecha_ingreso = serializers.DateField(write_only=True, required=False)
    salario_mensual = serializers.DecimalField(
        max_digits=10, decimal_places=2, write_only=True, required=False, allow_null=True
    )

    class Meta:
        model = Usuario
        fields = (
            'id', 'email', 'nombre', 'apellido', 'telefono', 'rol', 'rol_nombre',
            'grupos', 'grupo_ids', 'es_activo', 'password', 'creado_en',
            'crear_cliente', 'tipo_cliente', 'crear_personal', 'tipo_personal',
            'numero_licencia', 'tipo_licencia', 'fecha_ingreso', 'salario_mensual',
        )
        read_only_fields = ('creado_en',)
        extra_kwargs = {'password': {'write_only': True}}

    def create(self, validated_data):
        from apps.clientes.models import Cliente
        from apps.personal.models import Personal

        password = validated_data.pop('password', None)
        grupo_ids = validated_data.pop('grupo_ids', None)
        crear_cliente = validated_data.pop('crear_cliente', False)
        crear_personal = validated_data.pop('crear_personal', False)
        tipo_cliente = validated_data.pop('tipo_cliente', 'residencial')
        tipo_personal = validated_data.pop('tipo_personal', 'conductor')
        numero_licencia = validated_data.pop('numero_licencia', '')
        tipo_licencia = validated_data.pop('tipo_licencia', '')
        fecha_ingreso = validated_data.pop('fecha_ingreso', None)
        salario_mensual = validated_data.pop('salario_mensual', None)

        if not password:
            raise serializers.ValidationError({'password': 'La contraseña es obligatoria al crear usuario.'})
        user = Usuario.objects.create_user(**validated_data, password=password)

        if crear_cliente:
            Cliente.objects.create(usuario=user, empresa=user.empresa, tipo_cliente=tipo_cliente)

        if crear_personal and fecha_ingreso:
            Personal.objects.create(
                usuario=user,
                empresa=user.empresa,
                tipo_personal=tipo_personal,
                numero_licencia=numero_licencia,
                tipo_licencia=tipo_licencia,
                fecha_ingreso=fecha_ingreso,
                salario_mensual=salario_mensual,
            )

        if grupo_ids is not None:
            user.grupos.set(Grupo.objects.filter(pk__in=grupo_ids, es_activo=True))

        return user

    def update(self, instance, validated_data):
        validated_data.pop('crear_cliente', None)
        validated_data.pop('crear_personal', None)
        validated_data.pop('tipo_cliente', None)
        validated_data.pop('tipo_personal', None)
        validated_data.pop('numero_licencia', None)
        validated_data.pop('tipo_licencia', None)
        validated_data.pop('fecha_ingreso', None)
        validated_data.pop('salario_mensual', None)
        grupo_ids = validated_data.pop('grupo_ids', None)
        password = validated_data.pop('password', None)
        if password:
            instance.set_password(password)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if grupo_ids is not None:
            instance.grupos.set(Grupo.objects.filter(pk__in=grupo_ids, es_activo=True))
        return instance
