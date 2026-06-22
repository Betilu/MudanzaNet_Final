import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRoute, useFocusEffect } from '@react-navigation/native';
import { servicioService } from '../services/servicio';

const RIESGO_COLORS = {
  alto: '#f44336',
  medio: '#ff9800',
  bajo: '#4caf50',
};

export default function PlanCargaScreen() {
  const route = useRoute();
  const initialServicio = route.params?.servicio;
  const [servicio, setServicio] = useState(initialServicio);
  const [planCarga, setPlanCarga] = useState(null);
  const [loading, setLoading] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const esCargando = servicio?.estado === 'cargando';
  const esDescargando = servicio?.estado === 'descargando';
  const modoEdicion = esCargando || esDescargando;

  useFocusEffect(
    useCallback(() => {
      if (!initialServicio?.id) return undefined;
      let cancelled = false;
      (async () => {
        const result = await servicioService.getServicioDetalle(initialServicio.id);
        if (!cancelled && result.success) setServicio(result.data);
      })();
      return () => {
        cancelled = true;
      };
    }, [initialServicio?.id])
  );

  useEffect(() => {
    cargarPlan();
  }, [servicio?.id]);

  const cargarPlan = async () => {
    if (!servicio?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const result = await servicioService.getPlanCarga(servicio.id);
    if (result.success) {
      setPlanCarga(result.data);
    } else {
      Alert.alert('Error', result.error);
    }
    setLoading(false);
  };

  const marcarItem = async (item) => {
    if (!modoEdicion) return;
    const tipo = esCargando ? 'cargado' : 'descargado';
    const yaEstaMarcado = esCargando ? item.fue_cargado : item.fue_descargado;

    if (yaEstaMarcado) {
      Alert.alert('Info', `Este objeto ya fue ${tipo}`);
      return;
    }

    setProcesando(true);
    const result = await servicioService.marcarItem(
      servicio.id,
      item.id,
      tipo
    );
    setProcesando(false);

    if (result.success) {
      // Actualizar el estado local
      setPlanCarga((prev) => ({
        ...prev,
        items: prev.items.map((i) =>
          i.id === item.id
            ? {
                ...i,
                [esCargando ? 'fue_cargado' : 'fue_descargado']: true,
              }
            : i
        ),
      }));
    } else {
      Alert.alert('Error', result.error);
    }
  };

  const calcularProgreso = () => {
    if (!planCarga?.items) return { completados: 0, total: 0, porcentaje: 0 };

    const items = planCarga.items;
    const total = items.length;
    if (!modoEdicion) {
      return { completados: 0, total, porcentaje: 0 };
    }
    const campo = esCargando ? 'fue_cargado' : 'fue_descargado';
    const completados = items.filter((i) => i[campo]).length;
    const porcentaje = total > 0 ? (completados / total) * 100 : 0;

    return { completados, total, porcentaje };
  };

  const renderItem = ({ item }) => {
    const yaEstaMarcado = esCargando ? item.fue_cargado : item.fue_descargado;
    const objeto = item.objeto;
    const riesgo = (objeto?.rf_nivel_riesgo || 'bajo').toLowerCase();

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.ordenBadge,
                yaEstaMarcado && styles.ordenBadgeCompleto,
              ]}
            >
              <Text style={styles.ordenText}>{item.orden_carga}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.objetoNombre}>{objeto?.nombre}</Text>
              <Text style={styles.objetoPeso}>{objeto?.peso_kg} kg</Text>
            </View>
          </View>

          <View
            style={[
              styles.riesgoBadge,
              { backgroundColor: RIESGO_COLORS[riesgo] || RIESGO_COLORS.bajo },
            ]}
          >
            <Text style={styles.riesgoText}>
              {riesgo.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.zona}>📍 {item.zona_posicion}</Text>

          {item.instrucciones_especiales && (
            <View style={styles.instruccionesBox}>
              <Text style={styles.instruccionesText}>
                {item.instrucciones_especiales}
              </Text>
            </View>
          )}

          {item.requiere_proteccion && (
            <View style={styles.proteccionBadge}>
              <Text style={styles.proteccionText}>⚠️ Requiere protección</Text>
            </View>
          )}
        </View>

        {modoEdicion ? (
          <TouchableOpacity
            style={[
              styles.botonMarcar,
              yaEstaMarcado && styles.botonMarcado,
              procesando && styles.botonDisabled,
            ]}
            onPress={() => marcarItem(item)}
            disabled={yaEstaMarcado || procesando}
          >
            <Text style={styles.botonText}>
              {yaEstaMarcado
                ? `✅ ${esCargando ? 'Cargado' : 'Descargado'}`
                : `Marcar como ${esCargando ? 'cargado' : 'descargado'}`}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.previewHint}>
            Podrás marcar objetos cuando el servicio esté en estado «Cargando» o «Descargando» (Fase 6).
          </Text>
        )}
      </View>
    );
  };

  if (!servicio?.id) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Servicio no disponible</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1a73e8" />
      </View>
    );
  }

  if (!planCarga) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>No se pudo cargar el plan de carga</Text>
      </View>
    );
  }

  const progreso = calcularProgreso();
  const itemsBase = [...planCarga.items].sort((a, b) => a.orden_carga - b.orden_carga);
  const itemsOrdenados = modoEdicion
    ? esCargando
      ? itemsBase
      : [...itemsBase].reverse()
    : itemsBase;

  return (
    <View style={styles.container}>
      {/* Header con progreso */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {modoEdicion
            ? esCargando
              ? '📦 Cargando'
              : '📤 Descargando'
            : '📋 Plan de carga (IA)'}
        </Text>
        <Text style={styles.headerSubtitle}>
          {modoEdicion
            ? `${progreso.completados} de ${progreso.total} objetos`
            : `Orden sugerido · ${progreso.total} objetos · revisa antes del servicio`}
        </Text>

        <View style={styles.progressBar}>
          <View
            style={[styles.progressFill, { width: `${progreso.porcentaje}%` }]}
          />
        </View>
      </View>

      {/* Instrucciones generales */}
      {planCarga.instrucciones_generales && (
        <View style={styles.instruccionesGenerales}>
          <Text style={styles.instruccionesGeneralesTitle}>
            📋 Instrucciones Generales
          </Text>
          <Text style={styles.instruccionesGeneralesText}>
            {planCarga.instrucciones_generales}
          </Text>
        </View>
      )}

      {/* Lista de items */}
      <FlatList
        data={itemsOrdenados}
        renderItem={renderItem}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
  header: {
    backgroundColor: '#1a73e8',
    padding: 20,
    paddingTop: 60,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#e3f2fd',
    marginBottom: 16,
  },
  progressBar: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#fff',
    borderRadius: 4,
  },
  instruccionesGenerales: {
    backgroundColor: '#fff3cd',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#ffc107',
  },
  instruccionesGeneralesTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#856404',
    marginBottom: 8,
  },
  instruccionesGeneralesText: {
    fontSize: 13,
    color: '#856404',
    lineHeight: 20,
  },
  list: {
    padding: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  ordenBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ordenBadgeCompleto: {
    backgroundColor: '#4caf50',
  },
  ordenText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  objetoNombre: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  objetoPeso: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  riesgoBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  riesgoText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  cardBody: {
    marginBottom: 16,
  },
  zona: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  instruccionesBox: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  instruccionesText: {
    fontSize: 13,
    color: '#333',
    lineHeight: 18,
  },
  proteccionBadge: {
    backgroundColor: '#fff3cd',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ffc107',
  },
  proteccionText: {
    fontSize: 12,
    color: '#856404',
    fontWeight: '600',
  },
  botonMarcar: {
    backgroundColor: '#1a73e8',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  botonMarcado: {
    backgroundColor: '#4caf50',
  },
  botonDisabled: {
    opacity: 0.6,
  },
  botonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  previewHint: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    paddingVertical: 10,
    lineHeight: 19,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
});
