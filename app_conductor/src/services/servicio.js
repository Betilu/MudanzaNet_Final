import api from './api';
import { API_ENDPOINTS } from '../config/api';
import * as Location from 'expo-location';

function parseApiError(error, fallback) {
  const d = error.response?.data;
  if (!d) return fallback;
  if (typeof d === 'string') return d;
  if (d.error) return typeof d.error === 'string' ? d.error : JSON.stringify(d.error);
  if (d.detail) return Array.isArray(d.detail) ? d.detail[0] : String(d.detail);
  if (d.non_field_errors?.length) return String(d.non_field_errors[0]);
  const first = Object.keys(d)[0];
  if (first) {
    const v = d[first];
    if (Array.isArray(v)) return `${first}: ${v[0]}`;
    if (typeof v === 'string') return `${first}: ${v}`;
  }
  return fallback;
}

export const servicioService = {
  /**
   * Lista servicios del personal logueado (Fase 5–6).
   * Params opcionales alineados al backend: dias_atras, dias_adelante, incluir_completados.
   */
  async getMisServicios(params = {}) {
    try {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
      });
      const q = qs.toString();
      const url = `${API_ENDPOINTS.servicios}mis_servicios/${q ? `?${q}` : ''}`;
      const response = await api.get(url);
      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al obtener servicios'),
      };
    }
  },

  async getServicioDetalle(id) {
    try {
      const response = await api.get(`${API_ENDPOINTS.servicios}${id}/`);
      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al obtener servicio'),
      };
    }
  },

  async cambiarEstado(servicioId, estadoNuevo) {
    try {
      let location = null;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({});
          location = {
            latitud: loc.coords.latitude,
            longitud: loc.coords.longitude,
          };
        }
      } catch (locError) {
        console.warn('Error al obtener ubicación:', locError);
      }

      const response = await api.post(
        API_ENDPOINTS.cambiarEstado(servicioId),
        {
          estado_nuevo: estadoNuevo,
          ...location,
        }
      );

      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al cambiar estado'),
      };
    }
  },

  /**
   * Ubicación en tiempo real para el cliente (mapa). No cambia estado del servicio.
   * El backend limita frecuencia (~4s); la app puede llamar cada 12–15 s.
   */
  async reportarUbicacion(servicioId) {
    try {
      let location = null;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          location = {
            latitud: loc.coords.latitude,
            longitud: loc.coords.longitude,
          };
        }
      } catch (locError) {
        console.warn('reportarUbicacion GPS:', locError);
      }
      if (!location) {
        return { success: false, error: 'Sin permiso de ubicación o GPS' };
      }
      const response = await api.post(API_ENDPOINTS.reportarUbicacion(servicioId), location);
      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al reportar ubicación'),
      };
    }
  },

  async getPlanCarga(servicioId) {
    try {
      const response = await api.get(API_ENDPOINTS.planCarga(servicioId));
      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al obtener plan de carga'),
      };
    }
  },

  async marcarItem(servicioId, itemId, tipo) {
    try {
      const response = await api.post(
        API_ENDPOINTS.marcarItem(servicioId),
        {
          item_id: itemId,
          tipo,
        }
      );

      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al marcar item'),
      };
    }
  },

  /**
   * Firma del conductor: JSON con firma_base64 (data URL o raw) — el backend acepta multipart o JSON.
   */
  async reportarIncidencia(servicioId, { tipo, gravedad, descripcion, objeto }) {
    try {
      const body = { tipo, gravedad, descripcion };
      if (objeto != null) body.objeto = objeto;
      const response = await api.post(
        API_ENDPOINTS.reportarIncidencia(servicioId),
        body,
        { headers: { 'Content-Type': 'application/json' } }
      );
      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al reportar incidencia'),
      };
    }
  },

  async confirmarEntrega(servicioId, firmaBase64) {
    try {
      const payload = {
        tipo_firma: 'conductor',
        firma_base64:
          typeof firmaBase64 === 'string' && firmaBase64.startsWith('data:')
            ? firmaBase64
            : `data:image/png;base64,${firmaBase64}`,
      };
      const response = await api.post(
        API_ENDPOINTS.confirmarEntrega(servicioId),
        payload,
        {
          headers: { 'Content-Type': 'application/json' },
        }
      );

      return { success: true, data: response.data };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error, 'Error al confirmar entrega'),
      };
    }
  },
};
