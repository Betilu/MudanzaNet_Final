import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import SignatureCanvas from 'react-native-signature-canvas';
import { servicioService } from '../services/servicio';

export default function FirmaScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const { servicio } = route.params;
  const signatureRef = useRef(null);
  const [firmaCaptured, setFirmaCaptured] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const handleSignature = (signature) => {
    setFirmaCaptured(true);
  };

  const handleClear = () => {
    signatureRef.current?.clearSignature();
    setFirmaCaptured(false);
  };

  const handleConfirm = async () => {
    if (!firmaCaptured) {
      Alert.alert('Error', 'Por favor capture la firma del cliente');
      return;
    }

    signatureRef.current?.readSignature();
  };

  const handleData = async (base64Data) => {
    Alert.alert(
      'Confirmar',
      '¿Confirmar firma y completar el servicio?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            setGuardando(true);

            // Primero guardar la firma
            const resultFirma = await servicioService.confirmarEntrega(
              servicio.id,
              base64Data
            );

            if (!resultFirma.success) {
              setGuardando(false);
              Alert.alert('Error', resultFirma.error);
              return;
            }

            // Luego cambiar estado a completado
            const resultEstado = await servicioService.cambiarEstado(
              servicio.id,
              'completado'
            );

            setGuardando(false);

            if (resultEstado.success) {
              Alert.alert(
                'Éxito',
                'Servicio completado correctamente',
                [
                  {
                    text: 'OK',
                    onPress: () => {
                      // Volver a la lista de servicios
                      navigation.navigate('Servicios');
                    },
                  },
                ]
              );
            } else {
              Alert.alert('Error', resultEstado.error);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Firma del Cliente</Text>
        <Text style={styles.subtitle}>
          Solicite al cliente que firme en el espacio de abajo
        </Text>
      </View>

      <View style={styles.signatureContainer}>
        <SignatureCanvas
          ref={signatureRef}
          onOK={handleData}
          onEnd={handleSignature}
          descriptionText="Firme aquí"
          clearText="Limpiar"
          confirmText="Confirmar"
          webStyle={`.m-signature-pad {
            box-shadow: none;
            border: 2px dashed #ccc;
            border-radius: 8px;
          }
          .m-signature-pad--body {
            border: none;
          }
          .m-signature-pad--footer {
            display: none;
          }`}
        />
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, styles.buttonSecondary]}
          onPress={handleClear}
          disabled={guardando}
        >
          <Text style={styles.buttonSecondaryText}>🗑️ Limpiar</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.button,
            styles.buttonPrimary,
            (!firmaCaptured || guardando) && styles.buttonDisabled,
          ]}
          onPress={handleConfirm}
          disabled={!firmaCaptured || guardando}
        >
          {guardando ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              ✅ Confirmar y Completar
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#1a73e8',
    padding: 20,
    paddingTop: 60,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#e3f2fd',
  },
  signatureContainer: {
    flex: 1,
    margin: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  footer: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: {
    backgroundColor: '#1a73e8',
  },
  buttonSecondary: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#1a73e8',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonSecondaryText: {
    color: '#1a73e8',
    fontSize: 16,
    fontWeight: '600',
  },
});
