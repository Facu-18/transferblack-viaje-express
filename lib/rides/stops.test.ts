import { beforeEach, describe, expect, it, vi } from 'vitest';

const authorizedRequest = vi.fn();
vi.mock('@/lib/session/express-session', () => ({ authorizedRequest: (...args: unknown[]) => authorizedRequest(...args) }));

const { buildQuoteBody, getTrip, MAX_STOPS } = await import('@/lib/rides/rides-api');

const origin = { placeId: 'o', address: 'Partida', lat: -31.41, lng: -64.18 };
const destination = { placeId: 'd', address: 'Destino', lat: -31.43, lng: -64.2 };
const stop = (n: number) => ({ placeId: `s${n}`, address: `Parada ${n}`, lat: -31.42 - n / 1000, lng: -64.19 });

describe('buildQuoteBody (paradas en la cotizacion)', () => {
  it('sin paradas no manda `stops`, igual que antes', () => {
    expect(buildQuoteBody(origin, [], destination)).not.toHaveProperty('stops');
  });

  it('manda las paradas en orden, entre partida y destino', () => {
    const body = buildQuoteBody(origin, [stop(1), stop(2)], destination);
    expect(body.stops?.map((point) => point.place_id)).toEqual(['s1', 's2']);
    expect(body.origin.place_id).toBe('o');
    expect(body.destination.place_id).toBe('d');
  });

  it('nunca manda mas paradas de las que acepta el backend', () => {
    expect(MAX_STOPS).toBe(2);
    expect(buildQuoteBody(origin, [stop(1), stop(2), stop(3)], destination).stops).toHaveLength(2);
  });
});

describe('getTrip (paradas del detalle)', () => {
  const base = {
    id: 't1',
    status: 'searching',
    payment_method: 'cash',
    payment_status: null,
    estimated_fare: '1000.00',
    cancellation_reason_code: null,
    pickup: { address: 'Partida', latitude: -31.41, longitude: -64.18 },
    dropoff: { address: 'Destino', latitude: -31.43, longitude: -64.2 },
    driver: null,
    vehicle: null,
  };

  beforeEach(() => authorizedRequest.mockReset());

  it('mapea las paradas en orden', async () => {
    authorizedRequest.mockResolvedValue({ ...base, stops: [{ address: 'Parada 1', latitude: -31.42, longitude: -64.19 }] });
    const trip = await getTrip('t1');
    expect(trip.stops).toEqual([{ address: 'Parada 1', lat: -31.42, lng: -64.19 }]);
  });

  it('un viaje directo, o un backend que no manda `stops`, no tiene paradas', async () => {
    authorizedRequest.mockResolvedValue(base);
    expect((await getTrip('t1')).stops).toEqual([]);
  });
});
