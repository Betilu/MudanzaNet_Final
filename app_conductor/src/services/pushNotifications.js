import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import api from './api';
import { API_ENDPOINTS } from '../config/api';

export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  // No uses sound: 'default' aquí: en Expo eso busca un archivo en plugin `sounds`, no el tono del sistema.
  await Notifications.setNotificationChannelAsync('default', {
    name: 'default',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
  });
}

function resolveProjectId() {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    null
  );
}

/**
 * Solicita permisos, obtiene Expo push token y lo envía al backend (Fase 5: servicio asignado, etc.).
 */
export async function registerConductorPushToken() {
  await ensureAndroidChannel();

  if (!Device.isDevice) {
    return { ok: false, reason: 'simulator' };
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return { ok: false, reason: 'permission_denied' };
  }

  const projectId = resolveProjectId();
  const tokenOpts = projectId ? { projectId } : undefined;
  const expoPushToken = (await Notifications.getExpoPushTokenAsync(tokenOpts)).data;

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  await api.post(API_ENDPOINTS.pushDispositivo, {
    token: expoPushToken,
    aplicacion: 'conductor',
    platform,
  });

  return { ok: true, token: expoPushToken };
}

/**
 * Push recibida con la app en primer plano (p. ej. nueva asignación Fase 5).
 * Úsalo para refrescar listas o mostrar avisos; el SO ya puede mostrar banner según el handler.
 */
export function subscribeConductorForegroundNotifications(onNotification) {
  return Notifications.addNotificationReceivedListener((notification) => {
    const data = notification.request?.content?.data || {};
    onNotification(data, notification);
  });
}
