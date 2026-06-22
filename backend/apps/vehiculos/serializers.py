from rest_framework import serializers
from .models import TipoContenedor, Vehiculo, MantenimientoVehiculo


class TipoContenedorSerializer(serializers.ModelSerializer):
    class Meta:
        model = TipoContenedor
        fields = '__all__'


class VehiculoSerializer(serializers.ModelSerializer):
    tipo_contenedor_nombre = serializers.SerializerMethodField()

    class Meta:
        model = Vehiculo
        fields = '__all__'
        extra_kwargs = {
            'tipo_contenedor': {'required': False, 'allow_null': True},
        }

    def get_tipo_contenedor_nombre(self, obj):
        if obj.tipo_contenedor_id and obj.tipo_contenedor:
            return obj.tipo_contenedor.nombre
        return ''


class MantenimientoVehiculoSerializer(serializers.ModelSerializer):
    vehiculo_placa = serializers.CharField(source='vehiculo.placa', read_only=True)

    class Meta:
        model = MantenimientoVehiculo
        fields = '__all__'
