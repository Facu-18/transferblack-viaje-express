import { describe, expect, it } from 'vitest';

import { ApiRequestError } from '@/lib/api/http';
import { formatArs } from '@/lib/rides/money';
import { decodePolyline } from '@/lib/rides/polyline';
import { activeTripIdOf, confirmErrorMessage, quoteErrorState } from '@/lib/rides/ride-errors';
import { toRoutePoint } from '@/lib/rides/rides-api';

function apiError(status: number, code: string, retryAfterSeconds?: number) {
  return new ApiRequestError({ status, code, message: 'x', retryAfterSeconds });
}

describe('decodePolyline (formato de Google)', () => {
  it('decodifica el ejemplo de la documentacion de Google', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });

  it('una ruta vacia no tiene puntos', () => {
    expect(decodePolyline('')).toEqual([]);
  });
});

describe('formatArs', () => {
  it('muestra la tarifa en pesos sin centavos, como el mockup', () => {
    expect(formatArs('20700.00').replace(/\s/g, ' ')).toBe('$ 20.700');
  });

  it('redondea los centavos', () => {
    expect(formatArs('1234.60').replace(/\s/g, ' ')).toBe('$ 1.235');
  });
});

describe('toRoutePoint', () => {
  it('usa el place_id del lugar', () => {
    expect(toRoutePoint({ placeId: 'ChIJabc', address: 'Av. Colón 1234', lat: -31.41, lng: -64.19 })).toEqual({
      address_text: 'Av. Colón 1234',
      place_id: 'ChIJabc',
      latitude: -31.41,
      longitude: -64.19,
    });
  });

  it('sin place_id (direccion del GPS) usa las coordenadas, igual que la app', () => {
    expect(toRoutePoint({ placeId: null, address: 'x', lat: -31.4201234, lng: -64.1888 }).place_id).toBe(
      'coords:-31.420123,-64.188800',
    );
  });

  it('corta la direccion en 500 caracteres', () => {
    expect(toRoutePoint({ placeId: 'p', address: 'a'.repeat(600), lat: 0, lng: 0 }).address_text).toHaveLength(500);
  });
});

describe('viaje expres ya en curso (409 ACTIVE_TRIP_EXISTS del backend)', () => {
  function activeTrip(details: unknown) {
    return new ApiRequestError({ status: 409, code: 'ACTIVE_TRIP_EXISTS', message: 'x', details });
  }

  it('la cotizacion lleva al viaje existente', () => {
    expect(quoteErrorState(activeTrip({ trip_id: 'trip-0' }))).toEqual({ kind: 'active_trip', tripId: 'trip-0' });
  });

  it('activeTripIdOf devuelve el viaje del error', () => {
    expect(activeTripIdOf(activeTrip({ trip_id: 'trip-0' }))).toBe('trip-0');
  });

  it('sin trip_id o con otro error no hay viaje', () => {
    expect(activeTripIdOf(activeTrip(null))).toBeNull();
    expect(activeTripIdOf(apiError(409, 'FARE_QUOTE_EXPIRED'))).toBeNull();
  });
});

describe('errores de la cotizacion', () => {
  it('fuera de cobertura', () => {
    expect(quoteErrorState(apiError(422, 'OUT_OF_COVERAGE'))).toEqual({
      kind: 'out_of_coverage',
      message: 'Todavía no llegamos a tu zona: el punto de partida tiene que estar en la provincia de Córdoba.',
    });
  });

  it('429 de cotizacion con su espera', () => {
    expect(quoteErrorState(apiError(429, 'RATE_LIMIT_EXCEEDED', 30))).toEqual({
      kind: 'rate_limited',
      retryAfterSeconds: 30,
    });
  });

  it('sin conexion', () => {
    expect(quoteErrorState(apiError(0, 'NETWORK_ERROR'))).toMatchObject({ kind: 'retry' });
  });

  it('ruta que no se puede calcular', () => {
    expect(quoteErrorState(apiError(400, 'VALIDATION_ERROR'))).toEqual({
      kind: 'retry',
      message: 'No pudimos calcular la ruta. Revisá la partida y el destino.',
    });
  });
});

describe('errores al confirmar', () => {
  it.each([
    ['FARE_QUOTE_EXPIRED', 409, 'La tarifa venció y la actualizamos. Revisala y confirmá de nuevo.'],
    ['PAYMENT_REJECTED', 422, 'El pago fue rechazado. Probá de nuevo o elegí efectivo.'],
    ['PAYMENT_PROVIDER_UNAVAILABLE', 503, 'Mercado Pago no está disponible ahora. Podés pagar en efectivo.'],
    ['EXPRESS_WEB_NOT_CONFIGURED', 503, 'Mercado Pago no está disponible ahora. Podés pagar en efectivo.'],
    ['PAYMENT_METHOD_NOT_ALLOWED', 422, 'Ese medio de pago no está disponible. Elegí Mercado Pago o efectivo.'],
    ['INVALID_TRIP_TRANSITION', 409, 'Esta cotización ya no se puede confirmar. La actualizamos: confirmá de nuevo.'],
  ])('%s', (code, status, message) => {
    expect(confirmErrorMessage(apiError(status, code))).toBe(message);
  });

  it('cuenta suspendida (403 ACCOUNT_SUSPENDED) tiene su propio mensaje', () => {
    expect(confirmErrorMessage(apiError(403, 'ACCOUNT_SUSPENDED'))).toBe(
      'Tu cuenta está suspendida. Escribinos por WhatsApp para resolverlo.',
    );
  });

  it('sin conexion pide reintentar', () => {
    expect(confirmErrorMessage(apiError(0, 'TIMEOUT'))).toBe(
      'No pudimos confirmar el viaje. Revisá tu conexión e intentá de nuevo.',
    );
  });
});
