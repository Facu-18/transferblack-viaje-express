import { describe, expect, it } from 'vitest';

import { COUNTRIES, DEFAULT_COUNTRY, countryFlag, filterCountries, findCountry } from '@/lib/identity/countries';
import {
  composePhoneInput,
  formatPhoneE164,
  normalizeArgentineMobile,
  normalizeInternationalPhone,
} from '@/lib/identity/phone';

const co = findCountry('CO')!;
const us = findCountry('US')!;

describe('paises', () => {
  it('Argentina es el pais por defecto y va primera', () => {
    expect(DEFAULT_COUNTRY.iso).toBe('AR');
    expect(COUNTRIES[0].iso).toBe('AR');
  });

  it('no repite codigos ISO y el resto va ordenado por nombre', () => {
    const isos = COUNTRIES.map((c) => c.iso);
    expect(new Set(isos).size).toBe(isos.length);
    const names = COUNTRIES.slice(1).map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
  });

  it('la bandera sale del codigo ISO', () => {
    expect(countryFlag('AR')).toBe('🇦🇷');
    expect(countryFlag('ES')).toBe('🇪🇸');
  });

  it('filtra por nombre (sin tildes ni mayusculas) y por codigo de marcado', () => {
    expect(filterCountries('colom').map((c) => c.iso)).toContain('CO');
    expect(filterCountries('MEXICO').map((c) => c.iso)).toContain('MX');
    expect(filterCountries('+57').map((c) => c.iso)).toContain('CO');
    expect(filterCountries('57').map((c) => c.iso)).toContain('CO');
    expect(filterCountries('zzzz')).toEqual([]);
    expect(filterCountries('  ')).toHaveLength(COUNTRIES.length);
  });
});

describe('normalizeInternationalPhone', () => {
  it.each([
    [co, '300 123 4567', '+573001234567'],
    [co, '(300) 123-4567', '+573001234567'],
    [us, '415 555 2671', '+14155552671'],
    [findCountry('ES')!, '612345678', '+34612345678'],
    [findCountry('GB')!, '07911 123456', '+447911123456'],
  ])('%s %s -> %s', (country, raw, expected) => {
    expect(normalizeInternationalPhone(country, raw)).toBe(expected);
  });

  it.each(['', '123', 'abc', '1'.repeat(15), '0', '000'])('rechaza %j', (raw) => {
    expect(normalizeInternationalPhone(co, raw)).toBeNull();
  });

  it('el total (codigo + numero) tiene que ser de 8 a 15 digitos', () => {
    expect(normalizeInternationalPhone(us, '123456')).toBeNull(); // +1 + 6 = 7
    expect(normalizeInternationalPhone(us, '1234567')).toBe('+11234567'); // 8
    expect(normalizeInternationalPhone(co, '1'.repeat(13))).toBe(`+57${'1'.repeat(13)}`); // 15
    expect(normalizeInternationalPhone(co, '1'.repeat(14))).toBeNull(); // 16
  });

  it('Argentina conserva la regla de siempre', () => {
    expect(normalizeInternationalPhone(DEFAULT_COUNTRY, '351 555 0192')).toBe('+5493515550192');
    expect(normalizeInternationalPhone(DEFAULT_COUNTRY, '351 555')).toBeNull();
  });
});

describe('normalizeArgentineMobile con el numero tal como lo arma el campo', () => {
  it('un numero local sigue igual', () => {
    expect(normalizeArgentineMobile('351 555 0192')).toBe('+5493515550192');
  });

  it('acepta un numero internacional con +', () => {
    expect(normalizeArgentineMobile(composePhoneInput(co, '300 123 4567'))).toBe('+573001234567');
    expect(normalizeArgentineMobile('+14155552671')).toBe('+14155552671');
  });

  it('rechaza un internacional invalido', () => {
    expect(normalizeArgentineMobile('+57 123')).toBeNull();
    expect(normalizeArgentineMobile('+0123456789')).toBeNull();
    expect(normalizeArgentineMobile('+57')).toBeNull();
  });
});

describe('composePhoneInput', () => {
  it('Argentina deja el numero local', () => {
    expect(composePhoneInput(DEFAULT_COUNTRY, '351 555 0192')).toBe('351 555 0192');
  });

  it('otro pais antepone + y el codigo, sin el 0 inicial', () => {
    expect(composePhoneInput(co, '300 123 4567')).toBe('+573001234567');
    expect(composePhoneInput(findCountry('GB')!, '07911 123456')).toBe('+447911123456');
  });

  it('sin numero queda vacio', () => {
    expect(composePhoneInput(co, '')).toBe('');
  });
});

describe('formatPhoneE164', () => {
  it('un celular argentino', () => {
    expect(formatPhoneE164('+5493515550192')).toBe('+54 9 351 555 0192');
  });

  it('otro pais: + codigo + numero', () => {
    expect(formatPhoneE164('+573001234567')).toBe('+57 300 123 4567');
    expect(formatPhoneE164('+14155552671')).toBe('+1 415 555 2671');
  });

  it('un codigo desconocido se muestra tal cual', () => {
    expect(formatPhoneE164('+99912345678')).toBe('+99912345678');
  });
});
