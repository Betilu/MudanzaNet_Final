/**
 * Catálogo de atajos disponibles y valores por defecto.
 * Cada usuario puede personalizar combinaciones en preferencias_ui.atajos.
 */

export const SHORTCUT_ACTIONS = {
  emit: 'emit',
  navigate: 'navigate',
  toggle_sidebar: 'toggle_sidebar',
  logout: 'logout',
}

/** Plantillas completas (id único en catálogo). */
export const SHORTCUT_CATALOG = [
  { id: 'guardar', accion: 'emit', evento: 'guardar', etiqueta: 'Guardar formulario', combo: { ctrl: true, key: 's' } },
  { id: 'exportar', accion: 'emit', evento: 'exportar', etiqueta: 'Exportar datos', combo: { ctrl: true, key: 'e' } },
  { id: 'buscar', accion: 'emit', evento: 'buscar', etiqueta: 'Enfocar búsqueda', combo: { ctrl: true, key: 'f' } },
  { id: 'nuevo', accion: 'emit', evento: 'nuevo', etiqueta: 'Nuevo registro', combo: { ctrl: true, key: 'n' } },
  { id: 'ayuda_atajos', accion: 'emit', evento: 'ayuda_atajos', etiqueta: 'Mostrar atajos de teclado', combo: { key: '?' } },
  { id: 'toggle_sidebar', accion: 'toggle_sidebar', etiqueta: 'Mostrar/ocultar menú lateral', combo: { ctrl: true, key: 'b' } },
  { id: 'nav_dashboard', accion: 'navigate', path: '/', etiqueta: 'Ir al Dashboard', combo: { ctrl: true, shift: true, key: 'd' } },
  { id: 'nav_clientes', accion: 'navigate', path: '/clientes', etiqueta: 'Ir a Clientes', combo: { ctrl: true, shift: true, key: 'c' } },
  { id: 'nav_cotizaciones', accion: 'navigate', path: '/cotizaciones', etiqueta: 'Ir a Cotizaciones', combo: { ctrl: true, shift: true, key: 'o' } },
  { id: 'nav_reservas', accion: 'navigate', path: '/reservas', etiqueta: 'Ir a Reservas', combo: { ctrl: true, shift: true, key: 'r' } },
  { id: 'nav_mudanzas', accion: 'navigate', path: '/mudanzas', etiqueta: 'Ir a Mudanzas', combo: { ctrl: true, shift: true, key: 'm' } },
  { id: 'nav_pagos', accion: 'navigate', path: '/pagos', etiqueta: 'Ir a Pagos', combo: { ctrl: true, shift: true, key: 'p' } },
  { id: 'nav_reportes', accion: 'navigate', path: '/reportes', etiqueta: 'Ir a Reportes', combo: { ctrl: true, shift: true, key: 't' } },
  { id: 'nav_perfil', accion: 'navigate', path: '/perfil', etiqueta: 'Ir a Mi perfil', combo: { ctrl: true, shift: true, key: 'u' } },
  { id: 'nav_crm_pipeline', accion: 'navigate', path: '/crm/pipeline', etiqueta: 'Ir a Pipeline CRM', combo: { ctrl: true, alt: true, key: 'p' } },
  { id: 'nav_crm_informes', accion: 'navigate', path: '/crm/informes', etiqueta: 'Ir a Informes CRM', combo: { ctrl: true, alt: true, key: 'i' } },
  { id: 'nav_zonas', accion: 'navigate', path: '/zonas', etiqueta: 'Ir a Zonas', combo: { ctrl: true, alt: true, key: 'z' } },
  { id: 'nav_vehiculos', accion: 'navigate', path: '/vehiculos', etiqueta: 'Ir a Vehículos', combo: { ctrl: true, alt: true, key: 'v' } },
  { id: 'nav_inventario', accion: 'navigate', path: '/inventario', etiqueta: 'Ir a Inventario', combo: { ctrl: true, alt: true, key: 'n' } },
  { id: 'nav_usuarios', accion: 'navigate', path: '/usuarios', etiqueta: 'Ir a Usuarios', combo: { ctrl: true, alt: true, key: 'g' } },
]

export const DEFAULT_SHORTCUT_IDS = [
  'guardar', 'exportar', 'buscar', 'nuevo', 'ayuda_atajos', 'toggle_sidebar',
  'nav_dashboard', 'nav_clientes', 'nav_cotizaciones', 'nav_reservas',
]

export function catalogById(id) {
  return SHORTCUT_CATALOG.find((c) => c.id === id)
}

export function buildDefaultPreferenciasUi() {
  return {
    habilitado: true,
    atajos: DEFAULT_SHORTCUT_IDS.map((id) => {
      const t = catalogById(id)
      if (!t) return null
      return {
        id: t.id,
        accion: t.accion,
        evento: t.evento,
        path: t.path,
        etiqueta: t.etiqueta,
        habilitado: true,
        combo: { ...t.combo },
      }
    }).filter(Boolean),
  }
}

export function mergeUserShortcuts(preferenciasUi) {
  const stored = preferenciasUi && typeof preferenciasUi === 'object' ? preferenciasUi : null
  if (stored?.atajos?.length) {
    return {
      habilitado: stored.habilitado !== false,
      atajos: stored.atajos.map((a) => {
        const base = catalogById(a.id) || {}
        return {
          ...base,
          ...a,
          combo: { ctrl: false, alt: false, shift: false, meta: false, ...base.combo, ...a.combo },
        }
      }),
    }
  }
  return buildDefaultPreferenciasUi()
}
