import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

/**
 * Mapa embebido con tiles OpenStreetMap (Leaflet vía CDN).
 * No requiere react-native-maps ni API keys.
 */
export default function OsmMapPreview({
  latitudOrigen,
  longitudOrigen,
  latitudDestino,
  longitudDestino,
  height = 220,
  /** Ocupa todo el espacio disponible (modal pantalla completa) */
  fullscreen = false,
}) {
  const html = useMemo(() => {
    const oLat = latitudOrigen != null ? Number(latitudOrigen) : null;
    const oLon = longitudOrigen != null ? Number(longitudOrigen) : null;
    const dLat = latitudDestino != null ? Number(latitudDestino) : null;
    const dLon = longitudDestino != null ? Number(longitudDestino) : null;

    const hasO = oLat != null && oLon != null && !Number.isNaN(oLat) && !Number.isNaN(oLon);
    const hasD = dLat != null && dLon != null && !Number.isNaN(dLat) && !Number.isNaN(dLon);

    if (!hasO && !hasD) {
      return null;
    }

    const centerLat = hasO ? oLat : dLat;
    const centerLon = hasO ? oLon : dLon;
    const zoom = hasO && hasD ? 12 : 14;

    const markersJs =
      hasO && hasD
        ? `
      L.marker([${oLat}, ${oLon}]).addTo(map).bindPopup('Origen');
      L.marker([${dLat}, ${dLon}]).addTo(map).bindPopup('Destino');
      L.polyline([[${oLat}, ${oLon}], [${dLat}, ${dLon}]], { color: '#1a73e8', weight: 4, opacity: 0.75 }).addTo(map);
      map.fitBounds([[${oLat}, ${oLon}], [${dLat}, ${dLon}]], { padding: [28, 28] });
    `
        : `
      L.marker([${centerLat}, ${centerLon}]).addTo(map).bindPopup('${hasO ? 'Origen' : 'Destino'}');
      map.setView([${centerLat}, ${centerLon}], ${zoom});
    `;

    return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="anonymous"/>
<style>html,body,#map{height:100%;margin:0;padding:0}</style>
</head><body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin="anonymous"></script>
<script>
  var map = L.map('map').setView([${centerLat}, ${centerLon}], ${zoom});
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>',
    maxZoom: 19
  }).addTo(map);
  ${markersJs}
</script>
</body></html>`;
  }, [latitudOrigen, longitudOrigen, latitudDestino, longitudDestino]);

  if (!html) {
    return (
      <View style={[styles.fallback, fullscreen ? styles.fallbackFlex : { minHeight: height }]}>
        <Text style={styles.fallbackText}>
          No hay coordenadas GPS en la cotización. Indica origen/destino con mapa en el portal o usa «Abrir
          ruta en OSM» por dirección.
        </Text>
      </View>
    );
  }

  return (
    <WebView
      originWhitelist={['*']}
      source={{ html }}
      style={fullscreen ? styles.webFullscreen : [styles.web, { height }]}
      scrollEnabled={false}
      androidLayerType="hardware"
    />
  );
}

const styles = StyleSheet.create({
  web: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#e3f2fd',
  },
  webFullscreen: {
    flex: 1,
    width: '100%',
    backgroundColor: '#0d47a1',
  },
  fallbackFlex: {
    flex: 1,
    justifyContent: 'center',
  },
  fallback: {
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  fallbackText: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
});
