import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Linking,
  Image,
  FlatList,
  Modal,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { servicioService } from '../services/servicio';
import OsmMapPreview from '../components/OsmMapPreview';
import {
  buildOsmDirectionsUrl,
  buildOsmNavigateStepUrl,
  buildNativeGeoUrl,
} from '../utils/openStreetMap';

const ESTADOS = [
  { value: 'asignado', label: 'Asignado', icon: '📋' },
  { value: 'en_camino', label: 'En Camino', icon: '🚗' },
  { value: 'en_origen', label: 'En Origen', icon: '📍' },
  { value: 'cargando', label: 'Cargando', icon: '📦' },
  { value: 'en_ruta', label: 'En Ruta', icon: '🛣️' },
  { value: 'en_destino', label: 'En Destino', icon: '🏠' },
  { value: 'descargando', label: 'Descargando', icon: '📤' },
  { value: 'completado', label: 'Completado', icon: '✅' },
];

function labelEstado(value) {
  if (value == null || value === '') return '—';
  return ESTADOS.find((e) => e.value === value)?.label || String(value);
}

export default function DetalleServicioScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const paramServicioId = route.params?.servicioId ?? route.params?.servicio?.id;
  const [servicio, setServicio] = useState(route.params?.servicio ?? null);
  const [actualizando, setActualizando] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);

  const servicioId = servicio?.id ?? paramServicioId;

  useFocusEffect(
    useCallback(() => {
      if (!servicioId) return undefined;
      let cancelled = false;
      (async () => {
        const result = await servicioService.getServicioDetalle(servicioId);
        if (!cancelled && result.success) setServicio(result.data);
      })();
      return () => {
        cancelled = true;
      };
    }, [servicioId])
  );

  /** GPS periódico → backend → WebSocket → mapa en vivo del cliente (misma reserva). */
  useFocusEffect(
    useCallback(() => {
      if (!servicioId || !servicio) return undefined;
      if (['completado', 'cancelado'].includes(servicio.estado)) return undefined;

      const enviar = () => {
        servicioService.reportarUbicacion(servicioId);
      };
      enviar();
      const id = setInterval(enviar, 12000);
      return () => clearInterval(id);
    }, [servicioId, servicio?.estado])
  );

  const cambiarEstado = async (nuevoEstado) => {
    Alert.alert(
      'Cambiar estado',
      `¿Confirmar cambio a ${labelEstado(nuevoEstado)}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            setActualizando(true);
            const result = await servicioService.cambiarEstado(servicioId, nuevoEstado);
            setActualizando(false);
            if (result.success) {
              setServicio(result.data);
              Alert.alert('Éxito', 'Estado actualizado');
            } else {
              Alert.alert('Error', result.error);
            }
          },
        },
      ]
    );
  };

  const abrirNavegacionOsm = () => {
    const c = servicio.reserva?.cotizacion;
    let url = buildOsmDirectionsUrl(c);
    if (!url) url = buildOsmNavigateStepUrl(c, servicio.estado);
    if (url) {
      Linking.openURL(url);
    } else {
      Alert.alert(
        'Sin datos de mapa',
        'No hay coordenadas ni direcciones en la cotización para abrir la navegación.'
      );
    }
  };

  /** google.maps / Apple Maps / OsmAnd según lo que tenga el teléfono — evita el 503 del sitio osm.org */
  const abrirMapaNativo = () => {
    const c = servicio.reserva?.cotizacion;
    if (!c) return;
    const haciaOrigen = ['asignado', 'en_camino', 'en_origen', 'cargando'].includes(servicio.estado);
    const lat = haciaOrigen ? c.latitud_origen : c.latitud_destino;
    const lon = haciaOrigen ? c.longitud_origen : c.longitud_destino;
    const url = buildNativeGeoUrl(lat, lon, haciaOrigen ? 'Origen mudanza' : 'Destino mudanza');
    if (url) Linking.openURL(url);
    else
      Alert.alert(
        'Sin GPS',
        'No hay coordenadas para este tramo. Usa la ruta en navegador o las direcciones escritas.'
      );
  };

  const abrirChecklist = () => {
    navigation.navigate('PlanCarga', { servicio });
  };

  const abrirFirma = () => {
    navigation.navigate('Firma', { servicio });
  };

  if (!servicioId) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Servicio no encontrado</Text>
      </View>
    );
  }

  if (!servicio) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1a73e8" />
      </View>
    );
  }

  const cotizacion = servicio.reserva?.cotizacion;
  const cliente = servicio.reserva?.cliente;
  const objetos = cotizacion?.objetos || [];
  const historial = [...(servicio.historial_estados || [])].sort((a, b) =>
    String(a.creado_en).localeCompare(String(b.creado_en))
  );
  const vr = servicio.vehiculo_resumen;

  const estadoIdx = ESTADOS.findIndex((e) => e.value === servicio.estado);
  const estadoActual = estadoIdx >= 0 ? estadoIdx : -1;

  let siguienteEstado =
    estadoIdx >= 0 && estadoIdx < ESTADOS.length - 1 ? ESTADOS[estadoIdx + 1] : null;

  const usarOrigen = ['asignado', 'en_camino', 'en_origen', 'cargando'].includes(
    servicio.estado
  );
  const mapCta = usarOrigen ? '🗺️ Ruta OSM (→ origen)' : '🗺️ Ruta OSM (→ destino)';
  const flujoActivo =
    servicio.estado !== 'completado' && servicio.estado !== 'cancelado';
  const planEsChecklist = servicio.estado === 'cargando' || servicio.estado === 'descargando';

  return (
    <View style={styles.container}>
      <ScrollView style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.codigo}>{servicio.reserva_codigo}</Text>
          <Text style={styles.fecha}>
            {servicio.reserva?.fecha_servicio
              ? new Date(servicio.reserva.fecha_servicio).toLocaleDateString('es-ES', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })
              : '—'}
          </Text>
          <Text style={styles.franja}>
            Franja: {servicio.reserva?.franja_horaria || '—'}
          </Text>
        </View>

        {cliente && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cliente</Text>
            <View style={styles.card}>
              <Text style={styles.cardValue}>{cliente.nombre_completo}</Text>
              {!!cliente.telefono && (
                <Text style={styles.cardSubvalue}>📞 {cliente.telefono}</Text>
              )}
              {!!cliente.email && (
                <Text style={styles.cardSubvalue}>✉️ {cliente.email}</Text>
              )}
              {!!cliente.telefono && (
                <TouchableOpacity
                  style={styles.quickAction}
                  onPress={() => Linking.openURL(`tel:${String(cliente.telefono).replace(/\s/g, '')}`)}
                >
                  <Text style={styles.quickActionText}>📞 Llamar al cliente</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Estado del servicio (Fase 6)</Text>
          <View style={styles.timeline}>
            {ESTADOS.map((estado, index) => {
              const isCompleted = estadoActual >= 0 && index <= estadoActual;
              const isCurrent = estadoActual >= 0 && index === estadoActual;
              return (
                <View key={estado.value} style={styles.timelineItem}>
                  <View
                    style={[
                      styles.timelineIcon,
                      isCompleted && styles.timelineIconCompleted,
                      isCurrent && styles.timelineIconCurrent,
                    ]}
                  >
                    <Text style={styles.timelineEmoji}>{estado.icon}</Text>
                  </View>
                  <Text
                    style={[
                      styles.timelineLabel,
                      isCompleted && styles.timelineLabelCompleted,
                      isCurrent && styles.timelineLabelCurrent,
                    ]}
                  >
                    {estado.label}
                  </Text>
                  {index < ESTADOS.length - 1 && (
                    <View
                      style={[
                        styles.timelineLine,
                        isCompleted && styles.timelineLineCompleted,
                      ]}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </View>

        {historial.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Historial (GPS / hora)</Text>
            <View style={styles.card}>
              {historial.map((h) => (
                <View key={h.id} style={styles.histRow}>
                  <Text style={styles.histEstado}>
                    {labelEstado(h.estado_anterior || '—')} → {labelEstado(h.estado_nuevo)}
                  </Text>
                  <Text style={styles.histMeta}>
                    {h.creado_en
                      ? new Date(h.creado_en).toLocaleString('es-ES')
                      : ''}{' '}
                    {h.cambiado_por_nombre ? `· ${h.cambiado_por_nombre}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.mapSectionHeader}>
            <Text style={[styles.sectionTitle, styles.mapTitleInline]}>Mapa (OpenStreetMap)</Text>
            <TouchableOpacity style={styles.expandMapBtn} onPress={() => setMapFullscreen(true)}>
              <Text style={styles.expandMapBtnText}>⛶ Pantalla completa</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.mapHint}>
            Origen y destino según la cotización. Amplía para orientarte antes de conducir (Fase 6).
          </Text>
          <OsmMapPreview
            latitudOrigen={cotizacion?.latitud_origen}
            longitudOrigen={cotizacion?.longitud_origen}
            latitudDestino={cotizacion?.latitud_destino}
            longitudDestino={cotizacion?.longitud_destino}
            height={220}
          />
        </View>

        <Modal
          visible={mapFullscreen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setMapFullscreen(false)}
        >
          <StatusBar barStyle="light-content" />
          <SafeAreaView style={styles.mapModalRoot} edges={['top', 'left', 'right']}>
            <View style={styles.mapModalBar}>
              <TouchableOpacity onPress={() => setMapFullscreen(false)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
                <Text style={styles.mapModalClose}>✕ Cerrar</Text>
              </TouchableOpacity>
              <View style={styles.mapModalActions}>
                <TouchableOpacity
                  onPress={() => {
                    abrirNavegacionOsm();
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.mapModalLink}>Ruta en navegador ↗</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={abrirMapaNativo} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.mapModalLink}>App de mapas 📱</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.mapModalBody}>
              <OsmMapPreview
                latitudOrigen={cotizacion?.latitud_origen}
                longitudOrigen={cotizacion?.longitud_origen}
                latitudDestino={cotizacion?.latitud_destino}
                longitudDestino={cotizacion?.longitud_destino}
                fullscreen
              />
            </View>
          </SafeAreaView>
        </Modal>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Direcciones</Text>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Origen</Text>
            <Text style={styles.cardValue}>{cotizacion?.direccion_origen}</Text>
            <Text style={styles.cardSubvalue}>{cotizacion?.zona_origen?.nombre}</Text>
            <View style={styles.divider} />
            <Text style={styles.cardLabel}>Destino</Text>
            <Text style={styles.cardValue}>{cotizacion?.direccion_destino}</Text>
            <Text style={styles.cardSubvalue}>{cotizacion?.zona_destino?.nombre}</Text>
          </View>
          <TouchableOpacity style={styles.buttonSecondary} onPress={abrirNavegacionOsm}>
            <Text style={styles.buttonSecondaryText}>{mapCta}</Text>
          </TouchableOpacity>
        </View>

        {objetos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Inventario ({objetos.length} objetos)</Text>
            <FlatList
              horizontal
              data={objetos}
              keyExtractor={(o) => String(o.id)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.invList}
              renderItem={({ item: o }) => {
                const foto = o.fotos?.[0]?.url;
                const riesgo = (o.rf_nivel_riesgo || 'bajo').toLowerCase();
                return (
                  <View style={styles.invCard}>
                    {foto ? (
                      <Image source={{ uri: foto }} style={styles.invImg} />
                    ) : (
                      <View style={[styles.invImg, styles.invPlaceholder]}>
                        <Text style={styles.invPhText}>📦</Text>
                      </View>
                    )}
                    <Text style={styles.invName} numberOfLines={2}>
                      {o.nombre}
                    </Text>
                    <Text style={styles.invRisk}>{riesgo.toUpperCase()}</Text>
                  </View>
                );
              }}
            />
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Vehículo y carga</Text>
          <View style={styles.card}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Placa</Text>
              <Text style={styles.infoValue}>{servicio.vehiculo_placa || '—'}</Text>
            </View>
            {vr && (
              <>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Unidad</Text>
                  <Text style={styles.infoValue} numberOfLines={2}>
                    {vr.marca} {vr.modelo}
                    {vr.color ? ` · ${vr.color}` : ''}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Contenedor</Text>
                  <Text style={styles.infoValue}>
                    {vr.tipo_contenedor || '—'}
                    {vr.volumen_m3 ? ` (${vr.volumen_m3} m³)` : ''}
                  </Text>
                </View>
              </>
            )}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Objetos</Text>
              <Text style={styles.infoValue}>{cotizacion?.cantidad_objetos ?? 0}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Volumen</Text>
              <Text style={styles.infoValue}>{cotizacion?.volumen_total_m3} m³</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Peso</Text>
              <Text style={styles.infoValue}>{cotizacion?.peso_total_kg} kg</Text>
            </View>
          </View>
        </View>

        {servicio.equipo && servicio.equipo.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Equipo asignado</Text>
            <View style={styles.card}>
              {servicio.equipo.map((miembro, index) => (
                <View key={index} style={styles.equipoItem}>
                  <Text style={styles.equipoNombre}>{miembro.personal_nombre}</Text>
                  <Text style={styles.equipoRol}>{miembro.rol_asignado}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {servicio.rf_tiempo_estimado_min != null && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>IA (estimación)</Text>
            <View style={styles.card}>
              <Text style={styles.iaText}>
                ⏱️ Tiempo estimado: {Math.floor(servicio.rf_tiempo_estimado_min / 60)}h{' '}
                {servicio.rf_tiempo_estimado_min % 60}min
              </Text>
              <Text style={styles.iaText}>
                🚚 Viajes previstos: {servicio.rf_viajes_predichos ?? 1}
              </Text>
            </View>
          </View>
        )}

        {servicio.estado !== 'completado' && servicio.estado !== 'cancelado' && (
          <View style={styles.section}>
            <TouchableOpacity
              style={styles.inciBtn}
              onPress={() => navigation.navigate('Incidencia', { servicio })}
            >
              <Text style={styles.inciBtnText}>⚠️ Reportar incidencia</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      <View style={styles.footer}>
        {/* {flujoActivo && (
          <TouchableOpacity style={[styles.button, styles.buttonChecklist]} onPress={abrirChecklist}>
            <Text style={styles.buttonText}>
              {planEsChecklist ? '📋 Plan de carga / checklist' : '📋 Ver plan de carga (orden IA)'}
            </Text>
          </TouchableOpacity>
        )} */}

        {servicio.estado === 'descargando' && (
          <TouchableOpacity style={[styles.button, styles.buttonFirma]} onPress={abrirFirma}>
            <Text style={styles.buttonText}>✍️ Firma del cliente → luego completar</Text>
          </TouchableOpacity>
        )}

        {siguienteEstado && servicio.estado !== 'completado' && (
          <TouchableOpacity
            style={[styles.button, styles.buttonPrimary, actualizando && styles.buttonDisabled]}
            onPress={() => cambiarEstado(siguienteEstado.value)}
            disabled={actualizando}
          >
            {actualizando ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>
                Siguiente: {siguienteEstado.icon} {siguienteEstado.label}
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { fontSize: 16, color: '#666', textAlign: 'center', padding: 24 },
  content: { flex: 1 },
  header: {
    backgroundColor: '#1a73e8',
    padding: 20,
    paddingTop: 16,
  },
  codigo: { fontSize: 24, fontWeight: 'bold', color: '#fff', marginBottom: 4 },
  fecha: { fontSize: 16, color: '#e3f2fd', textTransform: 'capitalize' },
  franja: { fontSize: 14, color: '#e3f2fd', marginTop: 6 },
  section: { padding: 16 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#333', marginBottom: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardLabel: { fontSize: 12, color: '#999', marginBottom: 4 },
  cardValue: { fontSize: 16, color: '#333', marginBottom: 4 },
  cardSubvalue: { fontSize: 14, color: '#666' },
  divider: { height: 1, backgroundColor: '#e0e0e0', marginVertical: 16 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  infoLabel: { fontSize: 14, color: '#666', flex: 1 },
  infoValue: { fontSize: 14, color: '#333', fontWeight: '600', flex: 2, textAlign: 'right' },
  timeline: { paddingLeft: 20 },
  timelineItem: { position: 'relative', paddingBottom: 20 },
  timelineIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  timelineIconCompleted: { backgroundColor: '#4caf50' },
  timelineIconCurrent: { backgroundColor: '#1a73e8' },
  timelineEmoji: { fontSize: 18 },
  timelineLabel: { fontSize: 14, color: '#999', marginLeft: 48, marginTop: -40 },
  timelineLabelCompleted: { color: '#4caf50', fontWeight: '600' },
  timelineLabelCurrent: { color: '#1a73e8', fontWeight: '600' },
  timelineLine: {
    position: 'absolute',
    left: 19,
    top: 40,
    width: 2,
    height: '100%',
    backgroundColor: '#e0e0e0',
  },
  timelineLineCompleted: { backgroundColor: '#4caf50' },
  histRow: { marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  histEstado: { fontSize: 14, color: '#333', fontWeight: '600' },
  histMeta: { fontSize: 12, color: '#888', marginTop: 4 },
  invList: { paddingVertical: 4 },
  invCard: { width: 112, marginRight: 12 },
  invImg: { width: 112, height: 96, borderRadius: 8, backgroundColor: '#eee' },
  invPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  invPhText: { fontSize: 28 },
  invName: { fontSize: 12, color: '#333', marginTop: 6, fontWeight: '600' },
  invRisk: { fontSize: 10, color: '#666', marginTop: 2 },
  equipoItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  equipoNombre: { fontSize: 14, color: '#333' },
  equipoRol: { fontSize: 12, color: '#666' },
  iaText: { fontSize: 14, color: '#333', marginBottom: 8 },
  inciBtn: {
    borderWidth: 1,
    borderColor: '#d84315',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  inciBtnText: { color: '#d84315', fontWeight: '700', fontSize: 15 },
  footer: {
    padding: 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  button: { paddingVertical: 16, borderRadius: 12, alignItems: 'center', marginBottom: 12 },
  buttonPrimary: { backgroundColor: '#1a73e8' },
  buttonChecklist: { backgroundColor: '#ff9800' },
  buttonFirma: { backgroundColor: '#9c27b0' },
  buttonSecondary: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#1a73e8',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonSecondaryText: { color: '#1a73e8', fontSize: 14, fontWeight: '600' },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  mapSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 8,
  },
  mapTitleInline: { marginBottom: 0, flex: 1, minWidth: 160 },
  expandMapBtn: {
    backgroundColor: '#0d47a1',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  expandMapBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  mapHint: {
    fontSize: 13,
    color: '#666',
    marginBottom: 10,
    lineHeight: 18,
  },
  mapModalRoot: { flex: 1, backgroundColor: '#0d47a1' },
  mapModalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0d47a1',
    gap: 12,
  },
  mapModalActions: {
    alignItems: 'flex-end',
    gap: 10,
    flexShrink: 1,
  },
  mapModalClose: { color: '#fff', fontSize: 17, fontWeight: '600' },
  mapModalLink: { color: '#bbdefb', fontSize: 14, fontWeight: '600' },
  mapModalBody: { flex: 1 },
  quickAction: {
    marginTop: 14,
    paddingVertical: 12,
    backgroundColor: '#e8f5e9',
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#4caf50',
  },
  quickActionText: { color: '#2e7d32', fontWeight: '700', fontSize: 15 },
});
