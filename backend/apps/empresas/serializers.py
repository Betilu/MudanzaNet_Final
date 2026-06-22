from rest_framework import serializers

from .models import Empresa, PlanSuscripcion, SuscripcionEmpresa


class PlanSuscripcionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlanSuscripcion
        fields = (
            'id', 'codigo', 'nombre', 'descripcion', 'duracion_dias',
            'precio_usd', 'es_activo', 'es_destacado', 'orden',
        )


class SuscripcionEmpresaSerializer(serializers.ModelSerializer):
    plan_nombre = serializers.CharField(source='plan.nombre', read_only=True)
    plan_codigo = serializers.CharField(source='plan.codigo', read_only=True)
    dias_restantes = serializers.IntegerField(read_only=True)

    class Meta:
        model = SuscripcionEmpresa
        fields = (
            'id', 'plan', 'plan_nombre', 'plan_codigo', 'estado',
            'fecha_inicio', 'fecha_fin', 'precio_pagado_usd',
            'referencia_pago', 'notas', 'dias_restantes', 'creado_en',
        )
        read_only_fields = ('creado_en',)


class EmpresaSerializer(serializers.ModelSerializer):
    suscripcion_activa = SuscripcionEmpresaSerializer(read_only=True)
    administrador_email = serializers.EmailField(source='administrador.email', read_only=True)
    tiene_suscripcion_vigente = serializers.BooleanField(read_only=True)

    class Meta:
        model = Empresa
        fields = (
            'id', 'nombre', 'slug', 'nit', 'email', 'telefono', 'direccion',
            'departamento', 'ciudad', 'latitud', 'longitud', 'pais', 'logo_url', 'estado', 'es_activa',
            'administrador', 'administrador_email', 'suscripcion_activa',
            'tiene_suscripcion_vigente', 'creado_en', 'actualizado_en',
        )
        read_only_fields = ('slug', 'creado_en', 'actualizado_en')


class EmpresaListSerializer(serializers.ModelSerializer):
    plan_nombre = serializers.SerializerMethodField()
    dias_restantes = serializers.SerializerMethodField()

    class Meta:
        model = Empresa
        fields = (
            'id', 'nombre', 'slug', 'email', 'telefono', 'estado', 'es_activa',
            'plan_nombre', 'dias_restantes', 'creado_en',
        )

    def get_plan_nombre(self, obj):
        sub = obj.suscripcion_activa
        return sub.plan.nombre if sub else None

    def get_dias_restantes(self, obj):
        sub = obj.suscripcion_activa
        return sub.dias_restantes if sub else 0


class RegistroEmpresaSerializer(serializers.Serializer):
    plan_codigo = serializers.ChoiceField(choices=['prueba_7d', 'trimestral', 'anual'])
    empresa_nombre = serializers.CharField(max_length=200)
    empresa_nit = serializers.CharField(max_length=30, required=False, allow_blank=True)
    empresa_email = serializers.EmailField()
    empresa_telefono = serializers.CharField(max_length=30, required=False, allow_blank=True)
    empresa_direccion = serializers.CharField(required=False, allow_blank=True)
    empresa_departamento = serializers.CharField(max_length=100)
    empresa_latitud = serializers.FloatField(required=False, allow_null=True)
    empresa_longitud = serializers.FloatField(required=False, allow_null=True)
    empresa_ciudad = serializers.CharField(max_length=100, required=False, allow_blank=True)
    admin_nombre = serializers.CharField(max_length=100)
    admin_apellido = serializers.CharField(max_length=100)
    admin_email = serializers.EmailField()
    admin_telefono = serializers.CharField(max_length=30, required=False, allow_blank=True)
    admin_password = serializers.CharField(write_only=True, min_length=8)

    def validate_admin_email(self, value):
        from apps.usuarios.models import Usuario
        if Usuario.objects.filter(email__iexact=value, empresa__isnull=True).exists():
            raise serializers.ValidationError('Ya existe un usuario de plataforma con este correo.')
        return value.lower().strip()

    def validate(self, attrs):
        from apps.usuarios.models import Usuario

        email = attrs.get('admin_email', '').lower().strip()
        attrs['admin_email'] = email
        if Usuario.objects.filter(email__iexact=email, empresa__isnull=False).exists():
            raise serializers.ValidationError({
                'admin_email': 'Este correo ya está registrado en otra empresa. Use otro email o indique empresa_slug al iniciar sesión.',
            })
        lat = attrs.get('empresa_latitud')
        lng = attrs.get('empresa_longitud')
        if lat is None or lng is None:
            raise serializers.ValidationError({
                'empresa_latitud': 'Seleccione la ubicación de la empresa en el mapa.',
            })
        return attrs

    def create(self, validated_data):
        from .services import registrar_empresa_mudanzas

        empresa, admin = registrar_empresa_mudanzas(
            plan_codigo=validated_data['plan_codigo'],
            empresa_data={
                'nombre': validated_data['empresa_nombre'],
                'nit': validated_data.get('empresa_nit', ''),
                'email': validated_data['empresa_email'],
                'telefono': validated_data.get('empresa_telefono', ''),
                'direccion': validated_data.get('empresa_direccion', ''),
                'departamento': validated_data['empresa_departamento'],
                'ciudad': validated_data.get('empresa_ciudad', '') or validated_data['empresa_departamento'],
                'latitud': validated_data.get('empresa_latitud'),
                'longitud': validated_data.get('empresa_longitud'),
            },
            admin_data={
                'nombre': validated_data['admin_nombre'],
                'apellido': validated_data['admin_apellido'],
                'email': validated_data['admin_email'],
                'telefono': validated_data.get('admin_telefono', ''),
                'password': validated_data['admin_password'],
            },
        )
        return {'empresa': empresa, 'admin': admin}


class RenovarSuscripcionSerializer(serializers.Serializer):
    plan_codigo = serializers.ChoiceField(choices=['prueba_7d', 'trimestral', 'anual'])
    referencia_pago = serializers.CharField(max_length=100, required=False, allow_blank=True)


class VerificarSesionStripeSerializer(serializers.Serializer):
    session_id = serializers.CharField(max_length=255)


class CheckoutRenovarSerializer(serializers.Serializer):
    plan_codigo = serializers.ChoiceField(choices=['trimestral', 'anual'])
