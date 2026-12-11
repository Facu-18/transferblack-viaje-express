import { ApiRequestError } from '@/lib/api/http';

/** Lo que muestra la pantalla cuando la cotizacion falla. Se decide por `code`, nunca por el texto. */
export type QuoteErrorState =
  | { kind: 'out_of_coverage'; message: string }
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  /** El pasajero ya tiene un viaje en curso: hay que ir a ese, no pedir otro. */
  | { kind: 'active_trip'; tripId: string }
  | { kind: 'retry'; message: string };

/**
 * 409 `ACTIVE_TRIP_EXISTS`: el backend permite un solo viaje expres vivo por
 * pasajero (otra pestana u otro dispositivo pudo haber pedido uno). Devuelve
 * ese viaje, o `null` si el error es otro.
 */
export function activeTripIdOf(error: unknown): string | null {
  if (!(error instanceof ApiRequestError) || error.code !== 'ACTIVE_TRIP_EXISTS') return null;
  const details = error.details;
  if (typeof details === 'object' && details !== null && 'trip_id' in details) {
    const tripId = (details as { trip_id: unknown }).trip_id;
    return typeof tripId === 'string' && tripId.length > 0 ? tripId : null;
  }
  return null;
}

export function quoteErrorState(error: unknown): QuoteErrorState {
  const activeTripId = activeTripIdOf(error);
  if (activeTripId) {
    return { kind: 'active_trip', tripId: activeTripId };
  }
  if (error instanceof ApiRequestError) {
    if (error.code === 'OUT_OF_COVERAGE') {
      return {
        kind: 'out_of_coverage',
        message: 'Todavía no llegamos a tu zona: el punto de partida tiene que estar en la provincia de Córdoba.',
      };
    }
    if (error.code === 'RATE_LIMIT_EXCEEDED') {
      return { kind: 'rate_limited', retryAfterSeconds: error.retryAfterSeconds ?? 60 };
    }
    if (error.status === 400) {
      return { kind: 'retry', message: 'No pudimos calcular la ruta. Revisá la partida y el destino.' };
    }
  }
  return { kind: 'retry', message: 'No pudimos calcular la tarifa. Revisá tu conexión e intentá de nuevo.' };
}

const MP_UNAVAILABLE = 'Mercado Pago no está disponible ahora. Podés pagar en efectivo.';

/** Mensaje para un error de `POST /rides/:id/confirm`. */
export function confirmErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.isNetwork) {
      return 'No pudimos confirmar el viaje. Revisá tu conexión e intentá de nuevo.';
    }
    switch (error.code) {
      case 'FARE_QUOTE_EXPIRED':
        return 'La tarifa venció y la actualizamos. Revisala y confirmá de nuevo.';
      case 'PAYMENT_REJECTED':
        return 'El pago fue rechazado. Probá de nuevo o elegí efectivo.';
      case 'PAYMENT_PROVIDER_UNAVAILABLE':
      case 'EXPRESS_WEB_NOT_CONFIGURED':
        return MP_UNAVAILABLE;
      case 'PAYMENT_METHOD_NOT_ALLOWED':
        return 'Ese medio de pago no está disponible. Elegí Mercado Pago o efectivo.';
      case 'ACCOUNT_SUSPENDED':
        return 'Tu cuenta está suspendida. Escribinos por WhatsApp para resolverlo.';
      case 'INVALID_TRIP_TRANSITION':
      case 'FARE_QUOTE_NOT_FOUND':
      case 'TRIP_NOT_FOUND':
        return 'Esta cotización ya no se puede confirmar. La actualizamos: confirmá de nuevo.';
      default:
        break;
    }
  }
  return 'No pudimos confirmar el viaje. Intentá de nuevo en unos segundos.';
}

/** Errores de confirmacion que se resuelven cotizando de nuevo (borrador nuevo). */
export function confirmNeedsRequote(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    ['FARE_QUOTE_EXPIRED', 'INVALID_TRIP_TRANSITION', 'FARE_QUOTE_NOT_FOUND', 'TRIP_NOT_FOUND'].includes(error.code)
  );
}

/** La sesion expres ya no sirve: hay que volver a identificarse. */
export function isSessionError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.status === 401 || error.code === 'PHONE_NOT_VERIFIED' || error.code === 'SESSION_EXPIRED')
  );
}
