import { describe, expect, it } from 'vitest';

import { confirmRideBody } from '@/lib/rides/rides-api';
import {
  CONVERSATION_OPTIONS,
  EXPRESS_TRIP_PREFERENCES,
  conversationOf,
  preferencesKey,
  toggleTripPreference,
  withConversation,
} from '@/lib/rides/trip-preferences';

describe('preferencias del viaje expres', () => {
  it('no ofrece chofer mujer: la cuenta expres no tiene genero y el backend la rechaza', () => {
    expect(EXPRESS_TRIP_PREFERENCES.map((option) => option.code)).not.toContain('female_driver');
  });

  it('ofrece aire acondicionado y mascota como seleccion multiple, en ese orden', () => {
    expect(EXPRESS_TRIP_PREFERENCES.map((option) => [option.code, option.label])).toEqual([
      ['air_conditioning', 'Aire acondicionado'],
      ['pet', 'Viajo con mascota'],
    ]);
  });

  it('charla: indistinto, charlar o silencio (una sola opcion)', () => {
    expect(CONVERSATION_OPTIONS.map((option) => [option.value, option.label])).toEqual([
      ['any', 'Indistinto'],
      ['chatty', 'Me gusta charlar'],
      ['quiet', 'Viaje en silencio'],
    ]);
  });

  it('un chip se activa y se desactiva', () => {
    const on = toggleTripPreference([], 'pet');
    expect(on).toEqual(['pet']);
    expect(toggleTripPreference(on, 'pet')).toEqual([]);
  });

  it('mantiene el orden del catalogo sin importar el orden en que se tocan', () => {
    const selected = toggleTripPreference(toggleTripPreference([], 'pet'), 'air_conditioning');
    expect(selected).toEqual(['air_conditioning', 'pet']);
  });

  it('elegir charla o silencio reemplaza la anterior y conserva el resto', () => {
    const chatty = withConversation(['pet'], 'chatty');
    expect(chatty).toEqual(['pet', 'chatty']);
    const quiet = withConversation(chatty, 'quiet');
    expect(quiet).toEqual(['pet', 'quiet']);
    expect(conversationOf(quiet)).toBe('quiet');
    expect(withConversation(quiet, 'any')).toEqual(['pet']);
    expect(conversationOf(['pet'])).toBe('any');
  });

  it('tocar un chip conserva la charla elegida al final', () => {
    expect(toggleTripPreference(['quiet'], 'air_conditioning')).toEqual(['air_conditioning', 'quiet']);
  });

  it('la clave de idempotencia cambia si cambian las preferencias', () => {
    expect(preferencesKey([])).toBe('');
    expect(preferencesKey(['pet', 'quiet'])).toBe('pet,quiet');
  });
});

describe('cuerpo del confirm', () => {
  it('sin preferencias el confirm no cambia (no manda preferences)', () => {
    expect(confirmRideBody('fq-1', 'cash', [])).toEqual({ fare_quote_id: 'fq-1', payment: { type: 'cash' } });
  });

  it('con preferencias viajan en preferences', () => {
    expect(confirmRideBody('fq-1', 'account_money', ['air_conditioning', 'chatty'])).toEqual({
      fare_quote_id: 'fq-1',
      payment: { type: 'account_money' },
      preferences: ['air_conditioning', 'chatty'],
    });
  });
});
