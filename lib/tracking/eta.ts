import type { LatLng } from '@/lib/geo/lat-lng';

const EARTH_RADIUS_METERS = 6_371_000;
// Respaldo cuando el backend no da la ruta: mismo criterio que la app
// (recorrido por calle ~30% mas largo que la linea recta, a 25 km/h).
const STREET_FACTOR = 1.3;
const CITY_SPEED_MPS = 25_000 / 3600;

/** Distancia en metros entre dos puntos (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

export interface Eta {
  distanceMeters: number;
  durationSeconds: number;
}

export function straightLineEta(from: LatLng, to: LatLng): Eta {
  const meters = distanceMeters(from, to) * STREET_FACTOR;
  return { distanceMeters: meters, durationSeconds: meters / CITY_SPEED_MPS };
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

/** "En 2 minutos · 794 m de distancia". */
export function formatEta(durationSeconds: number, meters: number): string {
  const distance = `${formatDistance(meters)} de distancia`;
  if (durationSeconds < 30) return `Llegando · ${distance}`;
  const minutes = Math.max(1, Math.round(durationSeconds / 60));
  return `En ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'} · ${distance}`;
}
