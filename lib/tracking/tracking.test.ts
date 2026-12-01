import { describe, expect, it } from 'vitest';

import { distanceMeters, formatEta, straightLineEta } from '@/lib/tracking/eta';
import { canPassengerCancel, liveTripPhase, showsBoardingPin } from '@/lib/tracking/trip-phase';

describe('formatEta (tarjeta "Conductor en camino")', () => {
  it('minutos y metros, como el mockup', () => {
    expect(formatEta(110, 794)).toBe('En 2 minutos · 794 m de distancia');
  });

  it('un minuto en singular', () => {
    expect(formatEta(40, 120)).toBe('En 1 minuto · 120 m de distancia');
  });

  it('kilometros con coma desde los 1000 m', () => {
    expect(formatEta(600, 3450)).toBe('En 10 minutos · 3,5 km de distancia');
  });

  it('menos de medio minuto: llegando', () => {
    expect(formatEta(20, 60)).toBe('Llegando · 60 m de distancia');
  });
});

describe('distanceMeters y estimacion en linea recta (respaldo sin ruta del backend)', () => {
  it('distancia aproximada entre dos puntos de Cordoba', () => {
    const meters = distanceMeters({ lat: -31.4201, lng: -64.1888 }, { lat: -31.4135, lng: -64.1811 });
    expect(meters).toBeGreaterThan(950);
    expect(meters).toBeLessThan(1100);
  });

  it('estima con el recorrido 30% mas largo que la linea recta, a 25 km/h, como la app', () => {
    const eta = straightLineEta({ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 });
    // ~1113 m en linea recta -> ~1447 m por calle -> ~208 s a 25 km/h
    expect(eta.distanceMeters).toBeGreaterThan(1400);
    expect(eta.distanceMeters).toBeLessThan(1500);
    expect(eta.durationSeconds).toBeGreaterThan(200);
    expect(eta.durationSeconds).toBeLessThan(216);
  });
});

describe('fase del viaje en vivo', () => {
  it.each([
    ['assigned', 'to_pickup'],
    ['driver_arriving', 'to_pickup'],
    ['driver_arrived', 'arrived'],
    ['in_progress', 'on_board'],
    ['completed', 'finished'],
    ['searching', null],
    ['cancelled', null],
  ] as const)('%s -> %s', (status, phase) => {
    expect(liveTripPhase(status)).toBe(phase);
  });

  // Decision de producto: una vez que arranca el viaje, el pasajero no puede cancelarlo desde
  // la web (el backend lo permitiria con cobro parcial).
  it.each([
    ['assigned', true],
    ['driver_arriving', true],
    ['driver_arrived', true],
    ['in_progress', false],
    ['completed', false],
  ] as const)('con el viaje en %s se ofrece cancelar: %s', (status, allowed) => {
    expect(canPassengerCancel(status)).toBe(allowed);
  });

  it('el PIN de abordaje se ve hasta que empieza el viaje', () => {
    expect(showsBoardingPin('assigned', '9173')).toBe(true);
    expect(showsBoardingPin('driver_arriving', '9173')).toBe(true);
    expect(showsBoardingPin('driver_arrived', '9173')).toBe(true);
    expect(showsBoardingPin('in_progress', '9173')).toBe(false);
    expect(showsBoardingPin('completed', '9173')).toBe(false);
    expect(showsBoardingPin('assigned', null)).toBe(false);
  });
});
