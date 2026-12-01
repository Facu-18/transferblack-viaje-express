import { describe, expect, it } from 'vitest';

import { bearingDegrees, interpolate, pathMeters, remainingEta, trimRouteAhead } from '@/lib/tracking/route-geometry';

// Una calle recta de oeste a este (~1,1 km entre puntos) y despues hacia el norte.
const ROUTE = [
  { lat: -31.42, lng: -64.2 },
  { lat: -31.42, lng: -64.19 },
  { lat: -31.41, lng: -64.19 },
];

describe('bearingDegrees', () => {
  it('norte 0, este 90, sur 180, oeste 270', () => {
    expect(Math.round(bearingDegrees({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }))).toBe(0);
    expect(Math.round(bearingDegrees({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }))).toBe(90);
    expect(Math.round(bearingDegrees({ lat: 1, lng: 0 }, { lat: 0, lng: 0 }))).toBe(180);
    expect(Math.round(bearingDegrees({ lat: 0, lng: 1 }, { lat: 0, lng: 0 }))).toBe(270);
  });
});

describe('interpolate', () => {
  it('punto intermedio segun la proporcion', () => {
    expect(interpolate({ lat: 0, lng: 0 }, { lat: 2, lng: 4 }, 0.5)).toEqual({ lat: 1, lng: 2 });
  });
});

describe('trimRouteAhead (la ruta se recorta desde donde va el auto)', () => {
  it('el auto a mitad del primer tramo: la ruta arranca en el auto y sigue igual', () => {
    const trimmed = trimRouteAhead(ROUTE, { lat: -31.4201, lng: -64.195 });

    expect(trimmed.segment).toBe(0);
    expect(trimmed.points[0]!.lat).toBeCloseTo(-31.42, 4);
    expect(trimmed.points[0]!.lng).toBeCloseTo(-64.195, 4);
    expect(trimmed.points.slice(1)).toEqual(ROUTE.slice(1));
  });

  it('el auto ya en el segundo tramo: el primero desaparece', () => {
    const trimmed = trimRouteAhead(ROUTE, { lat: -31.415, lng: -64.1901 });

    expect(trimmed.segment).toBe(1);
    expect(trimmed.points).toHaveLength(2);
    expect(trimmed.points[1]).toEqual(ROUTE[2]);
  });

  it('no vuelve atras: busca desde el ultimo tramo alcanzado', () => {
    expect(trimRouteAhead(ROUTE, { lat: -31.4201, lng: -64.195 }, 1).segment).toBe(1);
  });

  it('con menos de dos puntos devuelve la ruta igual', () => {
    expect(trimRouteAhead([ROUTE[0]!], ROUTE[0]!)).toEqual({ points: [ROUTE[0]], segment: 0 });
  });
});

describe('remainingEta (tiempo proporcional a lo que falta de la ruta, como la app)', () => {
  it('a mitad de camino quedan la mitad de los metros y del tiempo', () => {
    const total = pathMeters(ROUTE);
    const half = remainingEta(ROUTE, { lat: -31.42, lng: -64.19 }, { durationSeconds: 600 });

    expect(half.distanceMeters).toBeCloseTo(pathMeters(ROUTE.slice(1)), 0);
    expect(half.durationSeconds).toBeCloseTo((600 * pathMeters(ROUTE.slice(1))) / total, 0);
  });
});
