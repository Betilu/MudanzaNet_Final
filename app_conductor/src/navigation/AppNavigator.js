import React, { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../context/AuthContext';
import { registerConductorPushToken } from '../services/pushNotifications';

// Screens
import LoginScreen from '../screens/LoginScreen';
import ServiciosScreen from '../screens/ServiciosScreen';
import DetalleServicioScreen from '../screens/DetalleServicioScreen';
import PlanCargaScreen from '../screens/PlanCargaScreen';
import FirmaScreen from '../screens/FirmaScreen';
import IncidenciaReportScreen from '../screens/IncidenciaReportScreen';

const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

export default function AppNavigator() {
  const { isAuthenticated, loading } = useAuth();
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  useEffect(() => {
    if (!isAuthenticated || loading) return undefined;
    (async () => {
      try {
        const r = await registerConductorPushToken();
        if (!r.ok && r.reason !== 'simulator' && r.reason !== 'permission_denied') {
          console.warn('Registro push:', r);
        }
      } catch (e) {
        console.warn('Registro push:', e?.message || e);
      }
    })();
  }, [isAuthenticated, loading]);

  /** FCM/Expo pueden rotar token; al volver a primer plano se re-sincroniza con el backend */
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || loading || !isAuthenticatedRef.current) return;
      registerConductorPushToken().catch(() => {});
    });
    return () => sub.remove();
  }, [loading]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      if (!isAuthenticatedRef.current || !navigationRef.isReady()) return;
      const data = response.notification.request.content.data || {};
      const rawId = data.servicio_id ?? data.servicioId;
      const servicioId = rawId != null ? parseInt(String(rawId), 10) : NaN;
      if (!Number.isFinite(servicioId)) return;
      navigationRef.navigate('DetalleServicio', { servicioId });
    });
    return () => sub.remove();
  }, []);

  if (loading) {
    return null; // O un splash screen
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: {
            backgroundColor: '#1a73e8',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      >
        {!isAuthenticated ? (
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
        ) : (
          <>
            <Stack.Screen
              name="Servicios"
              component={ServiciosScreen}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="DetalleServicio"
              component={DetalleServicioScreen}
              options={{ title: 'Detalle del Servicio' }}
            />
            <Stack.Screen
              name="PlanCarga"
              component={PlanCargaScreen}
              options={{ title: 'Plan de Carga' }}
            />
            <Stack.Screen
              name="Firma"
              component={FirmaScreen}
              options={{ title: 'Firma del Cliente' }}
            />
            <Stack.Screen
              name="Incidencia"
              component={IncidenciaReportScreen}
              options={{ title: 'Reportar incidencia' }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
