import type { TripStatus } from '@/lib/rides/rides-api';

/**
 * Reglas para no terminar con dos viajes pagos. El backend no impide que un
 * pasajero tenga dos viajes a la vez: la web no cotiza uno nuevo mientras el
 * anterior siga en curso.
 */

/** Viaje que todavia puede cobrarse o estar en marcha (incluye el borrador con pago pendiente). */
export function isTripLive(status: TripStatus): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

/**
 * Tras un error al confirmar (timeout, `INVALID_TRIP_TRANSITION`): si el viaje
 * ya salio de `draft` y no se cancelo, el backend lo confirmo igual. Recotizar
 * crearia un segundo viaje: hay que ir al viaje existente.
 */
export function mustNotRequote(status: TripStatus): boolean {
  return status !== 'draft' && status !== 'cancelled';
}
