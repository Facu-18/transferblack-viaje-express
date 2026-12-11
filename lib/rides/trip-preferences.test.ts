import { describe, expect, it } from 'vitest';

import { confirmRideBody } from '@/lib/rides/rides-api';
import {
  EXPRESS_TRIP_PREFERENCES,
  preferencesKey,
  toggleTripPreference,
} from '@/lib/rides/trip-preferences';

describe('preferencias del viaje expres', () => {
  it('ofrece chofer mujer, mascota y aire acondicionado, en ese orden', () => {
    expect(EXPRESS_TRIP_PREFERENCES.map((option) => [option.code, option.label])).toEqual([
      ['female_driver', 'Chofer mujer'],
      ['pet', 'Viajo con mascota'],
      ['air_conditioning', 'Aire acondicionado'],
    ]);
  });

  it('un chip se activa y se desactiva', () => {
    const on = toggleTripPreference([], 'pet');
    expect(on).toEqual(['pet']);
    expect(toggleTripPreference(on, 'pet')).toEqual([]);
  });

  it('mantiene el orden del catalogo sin importar el orden en que se tocan', () => {
    const selected = toggleTripPreference(toggleTripPreference([], 'air_conditioning'), 'female_driver');
    expect(selected).toEqual(['female_driver', 'air_conditioning']);
  });

  it('la clave de idempotencia cambia si cambian las preferencias', () => {
    expect(preferencesKey([])).toBe('');
    expect(preferencesKey(['female_driver', 'pet'])).toBe('female_driver,pet');
  });
});

describe('cuerpo del confirm', () => {
  it('sin chips activados el confirm no cambia (no manda preferences)', () => {
    expect(confirmRideBody('fq-1', 'cash', [])).toEqual({ fare_quote_id: 'fq-1', payment: { type: 'cash' } });
  });

  it('con chips activados viajan en preferences', () => {
    expect(confirmRideBody('fq-1', 'account_money', ['female_driver', 'air_conditioning'])).toEqual({
      fare_quote_id: 'fq-1',
      payment: { type: 'account_money' },
      preferences: ['female_driver', 'air_conditioning'],
    });
  });
});
