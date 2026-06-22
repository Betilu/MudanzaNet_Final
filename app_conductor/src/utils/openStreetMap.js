/**
 * Navegación basada en datos OpenStreetMap sin depender de openstreetmap.org/directions
 * (ese endpoint suele responder 503 “No healthy backends” por saturación).
 */

import { Platform } from 'react-native';

/**
 * Ruta en coche A→B vía GraphHopper (cartografía OSM). Más estable que el router público de osm.org.
 */
export function buildGraphHopperDirectionsUrl(oLat, oLon, dLat, dLon) {
  const a = Number(oLat);
  const b = Number(oLon);
  const c = Number(dLat);
  const e = Number(dLon);
  if (![a, b, c, e].every(Number.isFinite)) return null;
  const p1 = encodeURIComponent(`${a},${b}`);
  const p2 = encodeURIComponent(`${c},${e}`);
  return `https://graphhopper.com/maps/?point=${p1}&point=${p2}&profile=car`;
}

/** Un solo punto en GraphHopper (destino u origen del tramo). */
export function buildGraphHopperSinglePointUrl(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  return `https://graphhopper.com/maps/?point=${encodeURIComponent(`${la},${lo}`)}&profile=car`;
}

/**
 * Vista estática OSM (zoom) sin pasar por el backend de direcciones — suele cargar aunque /directions falle.
 */
export function buildOsmHashMapUrl(lat, lon, zoom = 16) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  return `https://www.openstreetmap.org/#map=${zoom}/${la}/${lo}`;
}

/** Abre la app de mapas del sistema (Google Maps / Apple Maps / OsmAnd si está por defecto). */
export function buildNativeGeoUrl(lat, lon, label = '') {
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  if (Platform.OS === 'ios') {
    const q = label ? `&q=${encodeURIComponent(label.slice(0, 80))}` : '';
    return `http://maps.apple.com/?daddr=${la},${lo}${q}`;
  }
  return `geo:${la},${lo}?q=${encodeURIComponent(`${la},${lo}${label ? `(${label})` : ''}`)}`;
}

/**
 * Ruta completa origen→destino cuando hay coordenadas; si no, búsqueda por texto en OSM.
 */
export function buildOsmDirectionsUrl(cotizacion) {
  if (!cotizacion) return null;

  const {
    latitud_origen: oLat,
    longitud_origen: oLon,
    latitud_destino: dLat,
    longitud_destino: dLon,
    direccion_origen: dirO,
    direccion_destino: dirD,
  } = cotizacion;

  const hasCoords =
    oLat != null &&
    oLon != null &&
    dLat != null &&
    dLon != null &&
    Number.isFinite(Number(oLat)) &&
    Number.isFinite(Number(oLon)) &&
    Number.isFinite(Number(dLat)) &&
    Number.isFinite(Number(dLon));

  if (hasCoords) {
    const gh = buildGraphHopperDirectionsUrl(oLat, oLon, dLat, dLon);
    if (gh) return gh;
  }

  const tryAddr = (addr) =>
    addr && String(addr).trim()
      ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(String(addr).trim())}`
      : null;

  return tryAddr(dirO) || tryAddr(dirD);
}

/**
 * Tramo actual hacia origen o destino según estado del servicio (Fase 6).
 */
export function buildOsmNavigateStepUrl(cotizacion, servicioEstado) {
  if (!cotizacion) return null;
  const towardOrigin = ['asignado', 'en_camino', 'en_origen', 'cargando'].includes(servicioEstado);
  const lat = towardOrigin ? cotizacion.latitud_origen : cotizacion.latitud_destino;
  const lon = towardOrigin ? cotizacion.longitud_origen : cotizacion.longitud_destino;

  if (
    lat != null &&
    lon != null &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lon))
  ) {
    const gh = buildGraphHopperSinglePointUrl(lat, lon);
    if (gh) return gh;
    return buildOsmHashMapUrl(lat, lon);
  }

  const addr = towardOrigin ? cotizacion.direccion_origen : cotizacion.direccion_destino;
  if (addr && String(addr).trim()) {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(String(addr).trim())}`;
  }

  return null;
}
