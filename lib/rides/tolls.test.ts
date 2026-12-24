import { beforeEach, describe, expect, it, vi } from 'vitest';

const authorizedRequest = vi.fn();
vi.mock('@/lib/session/express-session', () => ({ authorizedRequest: (...args: unknown[]) => authorizedRequest(...args) }));

const { getTrip, toRideQuote } = await import('@/lib/rides/rides-api');
const { fareBreakdownRows, tollIncludedLabel, tollWarning } = await import('@/lib/rides/tolls');

/** `Intl` separa el signo con un espacio duro: "$ 1.500". */
const plain = (text: string | null) => text?.replace(/\s+/g, ' ') ?? null;

function fares(...pricings: object[]) {
  return toRideQuote({
    draft: { id: 'trip-1', status: 'draft', expires_at: '2026-12-24T12:00:00.000Z' },
    route: { distance_km: 40, duration_minutes: 45, polyline: '' },
    quotes: pricings.map((pricing, index) => ({
      id: `q-${index}`,
      service_type: { code: `c${index}`, name: `Tarifa ${index}` },
      pricing,
      currency: 'ARS',
      expires_at: '2026-12-24T12:00:00.000Z',
      total_with_debt: (pricing as { total_amount: string }).total_amount,
    })),
  } as Parameters<typeof toRideQuote>[0]).fares;
}

describe('peaje en la cotizacion', () => {
  it('conocido: avisa que esta incluido y no duplica el total', () => {
    const [fare] = fares({ total_amount: '21500.00', tolls_amount: '1500.00', tolls_status: 'known' });

    expect(plain(tollIncludedLabel(fare.tollsAmount))).toBe('Ya sumado al total · Peajes: $ 1.500');
    expect(tollWarning(fare.tollsStatus)).toBeNull();
    expect(fare.totalAmount).toBe('21500.00');
  });

  it('sin precio conocido: solo la advertencia', () => {
    const [fare] = fares({ total_amount: '20000.00', tolls_amount: '0.00', tolls_status: 'unknown' });

    expect(tollIncludedLabel(fare.tollsAmount)).toBeNull();
    expect(tollWarning(fare.tollsStatus)).toBe('La ruta puede tener un peaje no incluido en este precio');
    expect(fare.totalAmount).toBe('20000.00');
  });

  it('cada tarifa trae el peaje de su propia ruta', () => {
    const [estandar, prioridad] = fares(
      { total_amount: '18000.00', tolls_amount: '0.00', tolls_status: 'none' },
      { total_amount: '21500.00', tolls_amount: '1500.00', tolls_status: 'known' },
    );

    expect([estandar.tollsAmount, prioridad.tollsAmount]).toEqual(['0.00', '1500.00']);
  });

  it('backend anterior sin peaje: ni monto ni advertencia', () => {
    const [fare] = fares({ total_amount: '20000.00' });

    expect(fare).toMatchObject({ totalAmount: '20000.00', tollsAmount: '0', tollsStatus: 'none' });
    expect(tollIncludedLabel(fare.tollsAmount)).toBeNull();
    expect(tollWarning(fare.tollsStatus)).toBeNull();
  });
});

describe('peaje en el recibo', () => {
  const breakdown = { base: '5000.00', distance: '10000.00', time: '5000.00', discount: '0.00', fees: '0.00', total: '21500.00' };
  const detail = (fareBreakdown: object | null) => ({
    id: 't1',
    status: 'completed',
    payment_method: 'cash',
    payment_status: null,
    estimated_fare: '21500.00',
    final_fare: '21500.00',
    cancellation_reason_code: null,
    pickup: null,
    dropoff: null,
    driver: null,
    vehicle: null,
    fare_breakdown: fareBreakdown,
  });

  beforeEach(() => authorizedRequest.mockReset());

  it('muestra la linea "Peaje" y el total queda igual', async () => {
    authorizedRequest.mockResolvedValue(detail({ ...breakdown, tolls: '1500.00' }));
    const trip = await getTrip('t1');
    const rows = fareBreakdownRows(trip.fareBreakdown).map((row) => [row.label, plain(row.value)]);

    expect(rows).toEqual([
      ['Tarifa base', '$ 5.000'],
      ['Distancia', '$ 10.000'],
      ['Tiempo', '$ 5.000'],
      ['Peaje', '$ 1.500'],
    ]);
    expect(trip.finalFare).toBe('21500.00');
  });

  it('sin peaje, con un backend anterior o sin desglose no hay linea', async () => {
    for (const value of [{ ...breakdown, tolls: '0.00' }, breakdown, null]) {
      authorizedRequest.mockResolvedValue(detail(value));
      const trip = await getTrip('t1');
      expect(fareBreakdownRows(trip.fareBreakdown).map((row) => row.label)).not.toContain('Peaje');
    }
  });
});
