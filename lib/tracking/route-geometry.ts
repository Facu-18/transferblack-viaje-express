import type { LatLng } from '@/lib/geo/lat-lng';
import { distanceMeters, type Eta } from '@/lib/tracking/eta';

/**
 * Geometria del seguimiento, igual que en la app del pasajero
 * (`src/presentation/utils/geo.ts` y `useDriverEta`): rumbo del auto,
 * interpolacion para animarlo y recorte de la ruta desde donde va.
 */

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/** Rumbo de `from` a `to` en grados, 0 = norte y en sentido horario. */
export function bearingDegrees(from: LatLng, to: LatLng): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/** Punto intermedio entre `from` y `to`; `ratio` va de 0 a 1. */
export function interpolate(from: LatLng, to: LatLng, ratio: number): LatLng {
  return { lat: from.lat + (to.lat - from.lat) * ratio, lng: from.lng + (to.lng - from.lng) * ratio };
}

/**
 * Punto mas cercano a `point` sobre el segmento `a`-`b`. A la escala de una
 * ruta urbana alcanza con proyectar a un plano corrigiendo la longitud por el
 * coseno de la latitud.
 */
function nearestPointOnSegment(point: LatLng, a: LatLng, b: LatLng): { point: LatLng; distance: number } {
  const latScale = Math.cos(toRadians(a.lat)) || 1;
  const ax = a.lng * latScale;
  const bx = b.lng * latScale;
  const px = point.lng * latScale;
  const dx = bx - ax;
  const dy = b.lat - a.lat;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (point.lat - a.lat) * dy) / lengthSquared));
  const projected = { lat: a.lat + dy * t, lng: (ax + dx * t) / latScale };
  return { point: projected, distance: distanceMeters(point, projected) };
}

/** A esta distancia de un tramo, el auto se considera sobre ese tramo. */
const ON_ROUTE_METERS = 60;

/**
 * Recorta la ruta desde donde esta el auto: lo ya recorrido no se dibuja ni
 * se cuenta. Busca hacia adelante desde `fromSegment` (el ultimo tramo
 * alcanzado) y se queda con el primero que pasa cerca del auto; si ninguno pasa
 * cerca (se desvio), usa el mas cercano de los que quedan.
 */
export function trimRouteAhead(route: LatLng[], position: LatLng, fromSegment = 0): { points: LatLng[]; segment: number } {
  if (route.length < 2) return { points: route, segment: 0 };

  const start = Math.min(Math.max(0, fromSegment), route.length - 2);
  let bestDistance = Infinity;
  let bestSegment = start;
  let bestPoint = route[start]!;

  for (let i = start; i < route.length - 1; i++) {
    const candidate = nearestPointOnSegment(position, route[i]!, route[i + 1]!);
    if (candidate.distance <= ON_ROUTE_METERS) {
      bestSegment = i;
      bestPoint = candidate.point;
      break;
    }
    if (candidate.distance < bestDistance) {
      bestDistance = candidate.distance;
      bestSegment = i;
      bestPoint = candidate.point;
    }
  }

  return { points: [bestPoint, ...route.slice(bestSegment + 1)], segment: bestSegment };
}

export function pathMeters(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMeters(points[i - 1]!, points[i]!);
  return total;
}

/**
 * Lo que falta desde `position` hasta el final de la ruta. El tiempo es la
 * parte proporcional del que calculo el backend para la ruta entera.
 */
export function remainingEta(route: LatLng[], position: LatLng, total: { durationSeconds: number }, fromSegment = 0): Eta {
  const remaining = pathMeters(trimRouteAhead(route, position, fromSegment).points);
  const routeMeters = pathMeters(route) || 1;
  return { distanceMeters: remaining, durationSeconds: (total.durationSeconds * remaining) / routeMeters };
}
