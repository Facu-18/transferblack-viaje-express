import { describe, expect, it } from 'vitest';

import { ApiRequestError } from '@/lib/api/http';
import { convertErrorMessage, validatePassword } from '@/lib/arrival/conversion';
import { formatTripDate, storeLinkFor } from '@/lib/arrival/receipt';

describe('validatePassword (mismas reglas que el registro de la app)', () => {
  it('acepta una clave con 8+ caracteres, mayuscula, minuscula y numero', () => {
    expect(validatePassword('ClaveSegura1')).toBeNull();
  });

  it.each([
    ['Corta1', 'La clave debe tener al menos 8 caracteres.'],
    ['sinmayuscula1', 'La clave debe incluir una mayúscula.'],
    ['SINMINUSCULA1', 'La clave debe incluir una minúscula.'],
    ['SinNumeroAca', 'La clave debe incluir un número.'],
  ])('%s -> %s', (password, message) => {
    expect(validatePassword(password)).toBe(message);
  });
});

describe('errores de "Creá tu clave"', () => {
  function apiError(status: number, code: string) {
    return new ApiRequestError({ status, code, message: 'x' });
  }

  it.each([
    ['EMAIL_ALREADY_EXISTS', 409, 'Ese mail ya tiene otra cuenta. Usá otro mail.'],
    ['ACCOUNT_EMAIL_MISMATCH', 409, 'Usá el mismo mail con el que verificaste tu cuenta.'],
    ['ACCOUNT_ALREADY_REGISTERED', 409, 'Tu cuenta ya tiene clave: entrá a la app con tu mail.'],
    ['RATE_LIMIT_EXCEEDED', 429, 'Demasiados intentos. Esperá un momento y probá de nuevo.'],
  ])('%s', (code, status, message) => {
    expect(convertErrorMessage(apiError(status, code))).toBe(message);
  });
});

describe('link de la app segun el sistema operativo', () => {
  const links = { android: 'https://play.example/app', ios: 'https://apps.example/app' };

  it('Android va a Play Store', () => {
    expect(storeLinkFor('Mozilla/5.0 (Linux; Android 14; Pixel 8)', links)).toBe(links.android);
  });

  it('iPhone y iPad van a App Store', () => {
    expect(storeLinkFor('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', links)).toBe(links.ios);
    expect(storeLinkFor('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', links)).toBe(links.ios);
  });

  it('sin link de App Store, un iPhone no recibe uno de Android', () => {
    expect(storeLinkFor('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', { android: links.android, ios: null })).toBeNull();
  });

  it('en una computadora se ofrece Play Store', () => {
    expect(storeLinkFor('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', links)).toBe(links.android);
  });
});

describe('formatTripDate', () => {
  it('fecha y hora del viaje en Argentina', () => {
    expect(formatTripDate('2026-12-01T13:05:00.000Z')).toBe('01/12/2026 10:05');
  });
});
