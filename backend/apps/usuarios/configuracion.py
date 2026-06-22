"""
Lectura de ConfiguracionSistema en entorno multi-empresa.

Prioridad: config de la empresa → plantilla global (empresa=null) → default del caller.
"""
from __future__ import annotations

from typing import Any

from .models import ConfiguracionSistema


def _empresa_id(empresa) -> int | None:
    if empresa is None:
        return None
    return getattr(empresa, 'pk', empresa)


def obtener_configuracion(clave: str, empresa=None) -> ConfiguracionSistema | None:
    """Devuelve la fila de configuración aplicable a la empresa (o plantilla global)."""
    eid = _empresa_id(empresa)
    if eid is not None:
        cfg = ConfiguracionSistema.objects.filter(clave=clave, empresa_id=eid).first()
        if cfg is not None:
            return cfg
    return ConfiguracionSistema.objects.filter(clave=clave, empresa__isnull=True).first()


def valor_configuracion(clave: str, empresa=None, default: Any = None) -> Any:
    """Valor textual de la clave para la empresa; `default` si no hay fila."""
    cfg = obtener_configuracion(clave, empresa)
    if cfg is None:
        return default
    return cfg.valor
