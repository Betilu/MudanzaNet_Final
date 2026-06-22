/** Departamentos de Bolivia con centro aproximado para el mapa (lat, lng). */
export const BOLIVIA_DEPARTAMENTOS = [
  { nombre: 'Beni', lat: -14.8333, lng: -64.9 },
  { nombre: 'Chuquisaca', lat: -19.0368, lng: -65.2592 },
  { nombre: 'Cochabamba', lat: -17.3895, lng: -66.1568 },
  { nombre: 'La Paz', lat: -16.5, lng: -68.15 },
  { nombre: 'Oruro', lat: -17.9749, lng: -67.1125 },
  { nombre: 'Pando', lat: -11.0267, lng: -68.7692 },
  { nombre: 'Potosí', lat: -19.5836, lng: -65.7531 },
  { nombre: 'Santa Cruz', lat: -17.7833, lng: -63.1821 },
  { nombre: 'Tarija', lat: -21.5355, lng: -64.7296 },
]

export function centroDepartamento(nombre) {
  const dep = BOLIVIA_DEPARTAMENTOS.find((d) => d.nombre === nombre)
  return dep ? [dep.lat, dep.lng] : [-16.5, -68.15]
}

export const LAST_EMPRESA_LOGIN_KEY = 'last_empresa_login'
/** @deprecated use LAST_EMPRESA_LOGIN_KEY */
export const LAST_EMPRESA_SLUG_KEY = 'last_empresa_slug'
/** @deprecated use LAST_EMPRESA_LOGIN_KEY */
export const LAST_EMPRESA_LOGIN_EMAIL_KEY = 'last_empresa_login_email'

export function saveLastEmpresaLogin(email, slug = '') {
  try {
    localStorage.setItem(
      LAST_EMPRESA_LOGIN_KEY,
      JSON.stringify({
        email: (email || '').trim().toLowerCase(),
        slug: (slug || '').trim(),
      }),
    )
  } catch {
    /* ignore */
  }
}

export function loadLastEmpresaLogin() {
  try {
    const raw = localStorage.getItem(LAST_EMPRESA_LOGIN_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        email: parsed.email || '',
        slug: parsed.slug || '',
      }
    }
    const email = localStorage.getItem(LAST_EMPRESA_LOGIN_EMAIL_KEY) || ''
    const slug = localStorage.getItem(LAST_EMPRESA_SLUG_KEY) || ''
    return { email, slug }
  } catch {
    return { email: '', slug: '' }
  }
}
