import type { Place } from '@/lib/places/places-api';

/**
 * Lo que el viaje en armado necesita sobrevivir a una recarga o a la ida y
 * vuelta por Mercado Pago. Va en `sessionStorage`: dura lo que la pestana.
 */
const DESTINATION_KEY = 'tb-express:destination';
const STOPS_KEY = 'tb-express:stops';
const ACTIVE_TRIP_KEY = 'tb-express:active-trip';

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento: al recargar se vuelve a elegir el destino.
  }
}

export function saveDestination(place: Place | null): void {
  write(DESTINATION_KEY, place);
}

export function readDestination(): Place | null {
  return read<Place>(DESTINATION_KEY);
}

/** Paradas intermedias del viaje en armado, en orden. */
export function saveStops(stops: Place[]): void {
  write(STOPS_KEY, stops.length > 0 ? stops : null);
}

export function readStops(): Place[] {
  const stops = read<Place[]>(STOPS_KEY);
  return Array.isArray(stops) ? stops : [];
}

/**
 * Viaje confirmado (o con el pago de Mercado Pago pendiente). Mientras siga en
 * curso, el paso 3 no cotiza otro: vuelve a este. Sin esto, volver atras desde
 * Mercado Pago creaba un segundo viaje que tambien se podia pagar.
 *
 * Va en `localStorage`, como la sesion: asi tambien lo ve otra pestana, un
 * nuevo escaneo del QR o la pestana a la que vuelve la app de Mercado Pago.
 */
export function saveActiveTrip(tripId: string | null): void {
  try {
    if (tripId) localStorage.setItem(ACTIVE_TRIP_KEY, tripId);
    else localStorage.removeItem(ACTIVE_TRIP_KEY);
  } catch {
    // Sin almacenamiento: queda la proteccion de la pestana actual.
  }
}

export function readActiveTrip(): string | null {
  try {
    return localStorage.getItem(ACTIVE_TRIP_KEY);
  } catch {
    return null;
  }
}
