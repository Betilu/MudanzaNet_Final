// Configuración de API (mismo contrato que el portal web: JWT en /auth/token/)
export const API_BASE_URL = 'https://ws.iacondominio.lat/api';

export const API_ENDPOINTS = {
  token: '/auth/token/',
  tokenRefresh: '/auth/token/refresh/',
  perfil: '/auth/perfil/',
  /** Registro de token Expo para push (conductor) — Fase 5 del flujo operativo */
  pushDispositivo: '/notificaciones/dispositivos-push/',
  servicios: '/mudanzas/',
  cambiarEstado: (id) => `/mudanzas/${id}/cambiar_estado/`,
  /** GPS en vivo para el mapa del cliente (WebSocket); throttle ~4s en servidor */
  reportarUbicacion: (id) => `/mudanzas/${id}/reportar_ubicacion/`,
  planCarga: (id) => `/mudanzas/${id}/plan_carga_detalle/`,
  marcarItem: (id) => `/mudanzas/${id}/marcar_item_carga/`,
  confirmarEntrega: (id) => `/mudanzas/${id}/confirmar_entrega/`,
  reportarIncidencia: (id) => `/mudanzas/${id}/reportar_incidencia/`,
};
