import { afterEach, describe, expect, it, vi } from 'vitest';

import { GEOLOCATION_TIMEOUT_MS, getCurrentPosition, isLowAccuracy } from '@/lib/geo/geolocation';

function stubGeolocation(getCurrentPositionImpl: Geolocation['getCurrentPosition']) {
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getCurrentPositionImpl } });
}

describe('getCurrentPosition', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('pide alta precision con timeout y devuelve la posicion con su precision', async () => {
    const impl = vi.fn<Geolocation['getCurrentPosition']>((success) =>
      success({ coords: { latitude: -31.4, longitude: -64.2, accuracy: 12 } } as GeolocationPosition),
    );
    stubGeolocation(impl);

    await expect(getCurrentPosition()).resolves.toEqual({ lat: -31.4, lng: -64.2, accuracyMeters: 12 });
    expect(impl.mock.calls[0]![2]).toMatchObject({ enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS });
  });

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ])('el codigo %i del navegador se traduce a %s', async (code, kind) => {
    stubGeolocation((_success, failure) => failure?.({ code } as GeolocationPositionError));

    await expect(getCurrentPosition()).rejects.toMatchObject({ name: 'GeolocationFailure', kind });
  });

  it('sin geolocalizacion en el navegador es unsupported', async () => {
    vi.stubGlobal('navigator', {});

    await expect(getCurrentPosition()).rejects.toMatchObject({ kind: 'unsupported' });
  });

  it('marca como baja precision un error mayor a 100 m', () => {
    expect(isLowAccuracy({ lat: 0, lng: 0, accuracyMeters: 100 })).toBe(false);
    expect(isLowAccuracy({ lat: 0, lng: 0, accuracyMeters: 101 })).toBe(true);
  });
});
