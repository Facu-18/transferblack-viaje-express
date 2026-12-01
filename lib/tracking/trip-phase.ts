import type { TripStatus } from '@/lib/rides/rides-api';

/** Fase que muestra el seguimiento en vivo; `null` si el viaje todavia no tiene chofer o ya se cancelo. */
export type LiveTripPhase = 'to_pickup' | 'arrived' | 'on_board' | 'finished';

export function liveTripPhase(status: TripStatus): LiveTripPhase | null {
  switch (status) {
    case 'assigned':
    case 'driver_arriving':
      return 'to_pickup';
    case 'driver_arrived':
      return 'arrived';
    case 'in_progress':
      return 'on_board';
    case 'completed':
      return 'finished';
    default:
      return null;
  }
}

/** El PIN de abordaje se ve desde que hay chofer hasta que empieza el viaje. */
export function showsBoardingPin(status: TripStatus, pin: string | null): boolean {
  return Boolean(pin) && (status === 'assigned' || status === 'driver_arriving' || status === 'driver_arrived');
}
