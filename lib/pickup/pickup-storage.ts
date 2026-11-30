import type { Place } from '@/lib/places/places-api';

/**
 * Punto de retiro elegido en el paso 1, para los pasos siguientes. Va en
 * `sessionStorage`: dura lo que la pestana del QR y sobrevive a una recarga.
 */
const PICKUP_STORAGE_KEY = 'tb-express:pickup';

export function savePickup(pickup: Place): void {
  try {
    sessionStorage.setItem(PICKUP_STORAGE_KEY, JSON.stringify(pickup));
  } catch {
    // Sin almacenamiento: el paso siguiente vuelve a pedir el punto de retiro.
  }
}

export function readPickup(): Place | null {
  try {
    const raw = sessionStorage.getItem(PICKUP_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Place) : null;
  } catch {
    return null;
  }
}
