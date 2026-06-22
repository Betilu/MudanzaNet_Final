import api from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_ENDPOINTS } from '../config/api';

const KEYS = {
  access: 'token',
  refresh: 'refresh_token',
  user: 'user',
};

function parseApiError(error) {
  const d = error.response?.data;
  if (!d) {
    if (error.code === 'ECONNABORTED' || error.message === 'Network Error') {
      return 'Sin conexión al servidor. Comprueba la URL de la API y la red.';
    }
    return error.message || 'Error al iniciar sesión';
  }
  if (typeof d === 'string') return d;
  if (d.detail) return Array.isArray(d.detail) ? d.detail[0] : String(d.detail);
  if (d.non_field_errors?.length) return String(d.non_field_errors[0]);
  const first = Object.keys(d)[0];
  if (first) {
    const v = d[first];
    if (Array.isArray(v)) return `${first}: ${v[0]}`;
    if (typeof v === 'string') return `${first}: ${v}`;
  }
  return 'Error al iniciar sesión';
}

export const authService = {
  /**
   * Login (SimpleJWT: access + refresh; perfil vía GET /auth/perfil/)
   */
  async login(email, password) {
    try {
      const { data } = await api.post(API_ENDPOINTS.token, { email, password });
      const access = data.access;
      const refresh = data.refresh;
      if (!access) {
        return { success: false, error: 'Respuesta inválida del servidor (sin access token)' };
      }

      await AsyncStorage.setItem(KEYS.access, access);
      if (refresh) await AsyncStorage.setItem(KEYS.refresh, refresh);

      const perfil = await api.get(API_ENDPOINTS.perfil);
      const user = perfil.data;
      await AsyncStorage.setItem(KEYS.user, JSON.stringify(user));

      return { success: true, data: { token: access, user } };
    } catch (error) {
      return {
        success: false,
        error: parseApiError(error),
      };
    }
  },

  async logout() {
    await AsyncStorage.multiRemove([KEYS.access, KEYS.refresh, KEYS.user]);
  },

  async getUser() {
    const userStr = await AsyncStorage.getItem(KEYS.user);
    return userStr ? JSON.parse(userStr) : null;
  },

  async isAuthenticated() {
    const token = await AsyncStorage.getItem(KEYS.access);
    return !!token;
  },
};
