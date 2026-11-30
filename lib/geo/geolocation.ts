import type { LatLng } from '@/lib/geo/lat-lng';

/** Mas de 100 m de error: se pide al pasajero que confirme el pin. */
export const LOW_ACCURACY_METERS = 100;
export const GEOLOCATION_TIMEOUT_MS = 15_000;

export type GeolocationFailureKind = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export class GeolocationFailure extends Error {
  public constructor(public readonly kind: GeolocationFailureKind) {
    super(`Geolocalizacion: ${kind}`);
    this.name = 'GeolocationFailure';
  }
}

export interface DetectedPosition extends LatLng {
  accuracyMeters: number;
}

// Codigos de GeolocationPositionError (las constantes no existen fuera del navegador).
const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

function toFailureKind(code: number): GeolocationFailureKind {
  if (code === PERMISSION_DENIED) return 'denied';
  if (code === TIMEOUT) return 'timeout';
  return 'unavailable';
}

/**
 * Ubicacion del navegador con alta precision. Solo funciona en un contexto
 * seguro (HTTPS o localhost): por HTTP el navegador la niega como `denied`.
 */
export function getCurrentPosition(): Promise<DetectedPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new GeolocationFailure('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
        }),
      (error) => reject(new GeolocationFailure(toFailureKind(error.code))),
      { enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: 30_000 },
    );
  });
}

export function isLowAccuracy(position: DetectedPosition): boolean {
  return position.accuracyMeters > LOW_ACCURACY_METERS;
}

/**
 * Estado del permiso sin disparar el pedido. `unknown` cuando el navegador no
 * tiene Permissions API (Safari viejo): en ese caso se explica antes de pedir.
 */
export async function readPermissionState(): Promise<PermissionState | 'unknown'> {
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state;
  } catch {
    return 'unknown';
  }
}
