import { describe, expect, it } from 'vitest';

import { toRideQuote } from '@/lib/rides/rides-api';

const root = { distance_km: 9.8, duration_minutes: 18, polyline: 'raiz' };

function dto(quotes: unknown[]) {
  return {
    draft: { id: 'trip-1', status: 'draft', expires_at: '2026-12-21T12:00:00.000Z' },
    route: root,
    quotes,
  } as Parameters<typeof toRideQuote>[0];
}

const estandar = {
  id: 'q-1',
  service_type: { code: 'estandar', name: 'Estándar' },
  route: { distance_km: 8.4, duration_minutes: 22, polyline: 'corta' },
  pricing: { total_amount: '9000.00' },
  currency: 'ARS',
  expires_at: '2026-12-21T12:00:00.000Z',
  total_with_debt: '9000.00',
};
const prioridad = {
  ...estandar,
  id: 'q-2',
  service_type: { code: 'prioridad', name: 'Prioridad' },
  route: { distance_km: 9.8, duration_minutes: 18, polyline: 'raiz' },
  pricing: { total_amount: '11000.00' },
  total_with_debt: '11000.00',
};

describe('cotizacion: cada tarifa con su propia ruta', () => {
  it('toma distancia, duracion y recorrido de cada tarifa', () => {
    const quote = toRideQuote(dto([estandar, prioridad]));

    expect(quote.fares.map((fare) => [fare.serviceCode, fare.distanceKm, fare.durationMinutes, fare.polyline])).toEqual([
      ['estandar', 8.4, 22, 'corta'],
      ['prioridad', 9.8, 18, 'raiz'],
    ]);
  });

  it('sin ruta propia (backend anterior a Estandar) usa la ruta general', () => {
    const quote = toRideQuote(dto([{ ...estandar, route: undefined }]));

    expect(quote.fares[0]).toMatchObject({ distanceKm: 9.8, durationMinutes: 18, polyline: 'raiz' });
  });

  it('el total sigue sumando la deuda si la hay', () => {
    const quote = toRideQuote(dto([{ ...estandar, total_with_debt: '9500.00' }]));

    expect(quote.fares[0].totalAmount).toBe('9500.00');
  });
});
