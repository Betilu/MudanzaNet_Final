from django.db import models


class TipoServicio(models.Model):
    empresa = models.ForeignKey(
        'empresas.Empresa', on_delete=models.CASCADE, null=True, blank=True, related_name='tipos_servicio',
    )
    nombre = models.CharField(max_length=50)
    descripcion = models.TextField(blank=True)
    incluye_embalaje = models.BooleanField(default=False)
    incluye_montaje = models.BooleanField(default=False)
    incluye_desmontaje = models.BooleanField(default=False)
    factor_precio = models.DecimalField(max_digits=4, decimal_places=2)
    es_activo = models.BooleanField(default=True)
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'tipos_servicio'
        constraints = [
            models.UniqueConstraint(fields=['empresa', 'nombre'], name='unique_tipo_servicio_por_empresa'),
        ]

    def __str__(self):
        return self.nombre


class ServicioAdicional(models.Model):
    empresa = models.ForeignKey(
        'empresas.Empresa', on_delete=models.CASCADE, null=True, blank=True, related_name='servicios_adicionales',
    )
    nombre = models.CharField(max_length=100)
    descripcion = models.TextField(blank=True)
    precio = models.DecimalField(max_digits=10, decimal_places=2)
    es_por_objeto = models.BooleanField(default=False)
    es_activo = models.BooleanField(default=True)
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'servicios_adicionales'
        constraints = [
            models.UniqueConstraint(fields=['empresa', 'nombre'], name='unique_servicio_adicional_por_empresa'),
        ]

    def __str__(self):
        return f"{self.nombre} - Bs {self.precio}"
