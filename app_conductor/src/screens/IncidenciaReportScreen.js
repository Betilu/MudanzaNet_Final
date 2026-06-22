import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { servicioService } from '../services/servicio';

const TIPOS = [
  { value: 'dano', label: 'Daño' },
  { value: 'faltante', label: 'Faltante' },
  { value: 'retraso', label: 'Retraso' },
  { value: 'accidente', label: 'Accidente' },
  { value: 'queja', label: 'Queja' },
  { value: 'otro', label: 'Otro' },
];

const GRAVEDADES = [
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' },
  { value: 'critica', label: 'Crítica' },
];

export default function IncidenciaReportScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const { servicio } = route.params;
  const objetos = servicio?.reserva?.cotizacion?.objetos || [];

  const [tipo, setTipo] = useState('dano');
  const [gravedad, setGravedad] = useState('media');
  const [objetoId, setObjetoId] = useState(null);
  const [descripcion, setDescripcion] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    if (!descripcion.trim()) {
      Alert.alert('Error', 'Describe la incidencia');
      return;
    }
    setEnviando(true);
    const result = await servicioService.reportarIncidencia(servicio.id, {
      tipo,
      gravedad,
      descripcion: descripcion.trim(),
      objeto: objetoId ?? undefined,
    });
    setEnviando(false);
    if (result.success) {
      Alert.alert('Enviado', 'La incidencia fue reportada al operador', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } else {
      Alert.alert('Error', result.error);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
      <Text style={styles.hint}>
        Reporte para el operador (Fase 6–7 del flujo operativo). Opcionalmente adjunta un objeto del inventario.
      </Text>

      <Text style={styles.label}>Tipo</Text>
      <View style={styles.chips}>
        {TIPOS.map((t) => (
          <TouchableOpacity
            key={t.value}
            style={[styles.chip, tipo === t.value && styles.chipOn]}
            onPress={() => setTipo(t.value)}
          >
            <Text style={[styles.chipText, tipo === t.value && styles.chipTextOn]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Gravedad</Text>
      <View style={styles.chips}>
        {GRAVEDADES.map((g) => (
          <TouchableOpacity
            key={g.value}
            style={[styles.chip, gravedad === g.value && styles.chipOn]}
            onPress={() => setGravedad(g.value)}
          >
            <Text style={[styles.chipText, gravedad === g.value && styles.chipTextOn]}>
              {g.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {objetos.length > 0 && (
        <>
          <Text style={styles.label}>Objeto (opcional)</Text>
          <View style={styles.chips}>
            <TouchableOpacity
              style={[styles.chip, objetoId === null && styles.chipOn]}
              onPress={() => setObjetoId(null)}
            >
              <Text style={[styles.chipText, objetoId === null && styles.chipTextOn]}>—</Text>
            </TouchableOpacity>
            {objetos.map((o) => (
              <TouchableOpacity
                key={o.id}
                style={[styles.chip, objetoId === o.id && styles.chipOn]}
                onPress={() => setObjetoId(o.id)}
              >
                <Text
                  style={[styles.chipText, objetoId === o.id && styles.chipTextOn]}
                  numberOfLines={1}
                >
                  {o.nombre}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      <Text style={styles.label}>Descripción</Text>
      <TextInput
        style={styles.input}
        multiline
        numberOfLines={4}
        placeholder="Describe lo ocurrido…"
        value={descripcion}
        onChangeText={setDescripcion}
      />

      <TouchableOpacity
        style={[styles.button, enviando && styles.buttonDisabled]}
        onPress={enviar}
        disabled={enviando}
      >
        {enviando ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Enviar incidencia</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  inner: { padding: 16, paddingBottom: 40 },
  hint: { fontSize: 13, color: '#666', marginBottom: 16, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 16 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    maxWidth: '100%',
    marginRight: 8,
    marginBottom: 8,
  },
  chipOn: { backgroundColor: '#1a73e8', borderColor: '#1a73e8' },
  chipText: { fontSize: 13, color: '#333' },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    minHeight: 100,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#ddd',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#d84315',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
