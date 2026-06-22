import re
from datetime import timedelta

from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class PlanSuscripcion(models.Model):
    """Catálogo global de planes de la plataforma."""

    CODIGOS = [
        ('prueba_7d', 'Prueba 7 días'),
        ('trimestral', 'Trimestral'),
        ('anual', 'Anual'),
    ]

    codigo = models.CharField(max_length=30, unique=True, choices=CODIGOS)
    nombre = models.CharField(max_length=100)
    descripcion = models.TextField(blank=True)
    duracion_dias = models.PositiveIntegerField(help_text='Duración del plan en días.')
    precio_usd = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    es_activo = models.BooleanField(default=True)
    es_destacado = models.BooleanField(default=False)
    orden = models.PositiveSmallIntegerField(default=0)
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'planes_suscripcion'
        ordering = ['orden', 'precio_usd']
        verbose_name = 'Plan de suscripción'
        verbose_name_plural = 'Planes de suscripción'

    def __str__(self):
        return f"{self.nombre} ({self.duracion_dias}d — ${self.precio_usd})"


class Empresa(models.Model):
    """Empresa de mudanzas (inquilino del SaaS)."""

    ESTADOS = [
        ('activa', 'Activa'),
        ('suspendida', 'Suspendida'),
        ('cancelada', 'Cancelada'),
        ('prueba', 'En período de prueba'),
        ('pendiente_pago', 'Pendiente de pago'),
    ]

    nombre = models.CharField(max_length=200)
    slug = models.SlugField(max_length=80, unique=True)
    nit = models.CharField(max_length=30, blank=True)
    email = models.EmailField()
    telefono = models.CharField(max_length=30, blank=True)
    direccion = models.TextField(blank=True)
    departamento = models.CharField(max_length=100, blank=True, verbose_name='Departamento')
    ciudad = models.CharField(max_length=100, blank=True)
    latitud = models.FloatField(null=True, blank=True)
    longitud = models.FloatField(null=True, blank=True)
    pais = models.CharField(max_length=100, default='Bolivia')
    logo_url = models.URLField(blank=True)
    estado = models.CharField(max_length=20, choices=ESTADOS, default='prueba')
    es_activa = models.BooleanField(default=True)
    administrador = models.ForeignKey(
        'usuarios.Usuario',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='empresas_administradas',
    )
    creado_en = models.DateTimeField(auto_now_add=True)
    actualizado_en = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'empresas'
        verbose_name = 'Empresa de mudanzas'
        verbose_name_plural = 'Empresas de mudanzas'

    def __str__(self):
        return self.nombre

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.nombre)[:60] or 'empresa'
            slug = base
            n = 1
            while Empresa.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base}-{n}'
                n += 1
            self.slug = slug
        super().save(*args, **kwargs)

    @property
    def suscripcion_activa(self):
        return (
            self.suscripciones.filter(estado='activa')
            .order_by('-fecha_fin')
            .first()
        )

    @property
    def tiene_suscripcion_vigente(self):
        sub = self.suscripcion_activa
        if not sub:
            return False
        return sub.fecha_fin >= timezone.now().date()


class SuscripcionEmpresa(models.Model):
    """Suscripción de una empresa a un plan."""

    ESTADOS = [
        ('activa', 'Activa'),
        ('vencida', 'Vencida'),
        ('cancelada', 'Cancelada'),
        ('pendiente', 'Pendiente de pago'),
    ]

    empresa = models.ForeignKey(Empresa, on_delete=models.CASCADE, related_name='suscripciones')
    plan = models.ForeignKey(PlanSuscripcion, on_delete=models.PROTECT, related_name='suscripciones')
    estado = models.CharField(max_length=20, choices=ESTADOS, default='activa')
    fecha_inicio = models.DateField(default=timezone.now)
    fecha_fin = models.DateField()
    precio_pagado_usd = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    referencia_pago = models.CharField(max_length=100, blank=True)
    stripe_checkout_session_id = models.CharField(max_length=255, blank=True, db_index=True)
    notas = models.TextField(blank=True)
    creado_en = models.DateTimeField(auto_now_add=True)
    actualizado_en = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'suscripciones_empresa'
        ordering = ['-fecha_inicio']
        verbose_name = 'Suscripción de empresa'
        verbose_name_plural = 'Suscripciones de empresas'

    def __str__(self):
        return f"{self.empresa.nombre} — {self.plan.nombre} ({self.estado})"

    def save(self, *args, **kwargs):
        if not self.fecha_fin and self.plan_id:
            self.fecha_fin = self.fecha_inicio + timedelta(days=self.plan.duracion_dias)
        super().save(*args, **kwargs)

    @property
    def dias_restantes(self):
        return max(0, (self.fecha_fin - timezone.now().date()).days)


class EmpresaScopedModel(models.Model):
    """Mixin abstracto: toda entidad operativa pertenece a una empresa."""

    empresa = models.ForeignKey(
        Empresa,
        on_delete=models.CASCADE,
        related_name='%(app_label)s_%(class)s_set',
    )

    class Meta:
        abstract = True
