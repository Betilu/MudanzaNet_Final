import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;

api.interceptors.request.use(
  async (config) => {
    const token = await AsyncStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || original?._retry) {
      if (error.response?.status === 401) {
        await AsyncStorage.multiRemove(['token', 'refresh_token', 'user']);
      }
      return Promise.reject(error);
    }

    const path = original?.url || '';
    // refresh fallido o login con credenciales incorrectas: no reintentar refresh
    if (path.includes('token/refresh')) {
      await AsyncStorage.multiRemove(['token', 'refresh_token', 'user']);
      return Promise.reject(error);
    }
    if (path.includes('/auth/token') && !path.includes('refresh')) {
      return Promise.reject(error);
    }

    const refresh = await AsyncStorage.getItem('refresh_token');
    if (!refresh) {
      await AsyncStorage.multiRemove(['token', 'refresh_token', 'user']);
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      refreshPromise ??= axios.post(
        `${API_BASE_URL}${API_ENDPOINTS.tokenRefresh}`,
        { refresh },
        { headers: { 'Content-Type': 'application/json' } }
      );
      const { data } = await refreshPromise;
      refreshPromise = null;
      await AsyncStorage.setItem('token', data.access);
      if (data.refresh) await AsyncStorage.setItem('refresh_token', data.refresh);
      original.headers.Authorization = `Bearer ${data.access}`;
      return api(original);
    } catch (e) {
      refreshPromise = null;
      await AsyncStorage.multiRemove(['token', 'refresh_token', 'user']);
      return Promise.reject(e);
    }
  }
);

export default api;
