from django.contrib import admin

from .models import Empresa, PlanSuscripcion, SuscripcionEmpresa


@admin.register(PlanSuscripcion)
class PlanSuscripcionAdmin(admin.ModelAdmin):
    list_display = ('codigo', 'nombre', 'duracion_dias', 'precio_usd', 'es_activo', 'orden')


@admin.register(Empresa)
class EmpresaAdmin(admin.ModelAdmin):
    list_display = ('nombre', 'slug', 'email', 'estado', 'es_activa', 'creado_en')
    search_fields = ('nombre', 'email', 'slug')
    prepopulated_fields = {'slug': ('nombre',)}


@admin.register(SuscripcionEmpresa)
class SuscripcionEmpresaAdmin(admin.ModelAdmin):
    list_display = ('empresa', 'plan', 'estado', 'fecha_inicio', 'fecha_fin', 'precio_pagado_usd')
    list_filter = ('estado', 'plan')
