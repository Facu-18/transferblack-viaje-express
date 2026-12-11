import { describe, expect, it } from 'vitest';

import { ApiRequestError } from '@/lib/api/http';
import { validateFullName } from '@/lib/identity/full-name';
import { sendCodeError, verifyCodeError } from '@/lib/identity/otp-errors';
import { normalizeArgentineMobile } from '@/lib/identity/phone';
import { PIN_LENGTH, emptyPin, fillPin } from '@/lib/identity/pin';

function apiError(status: number, code: string, details?: unknown, retryAfterSeconds?: number) {
  return new ApiRequestError({ status, code, message: 'x', details, retryAfterSeconds });
}

describe('normalizeArgentineMobile (misma regla que la app)', () => {
  it.each([
    ['351 555 0192', '+5493515550192'],
    ['(351) 555-0192', '+5493515550192'],
    ['0351 5550192', '+5493515550192'],
    ['15 3515550192', '+5493515550192'],
    ['+54 9 351 555 0192', '+5493515550192'],
    ['54 351 555 0192', '+5493515550192'],
    ['11 2345 6789', '+5491123456789'],
  ])('%s -> %s', (raw, expected) => {
    expect(normalizeArgentineMobile(raw)).toBe(expected);
  });

  it.each(['', '351 555', '351 555 01922', 'abc'])('rechaza %j', (raw) => {
    expect(normalizeArgentineMobile(raw)).toBeNull();
  });
});

describe('validateFullName (nombre y apellido, como pide el backend)', () => {
  it('acepta nombre y apellido', () => {
    expect(validateFullName('  Lucía Gómez ')).toBeNull();
  });

  it('el nombre es obligatorio', () => {
    expect(validateFullName('   ')).toBe('Ingresá tu nombre y apellido.');
  });

  it('pide el apellido', () => {
    expect(validateFullName('Lucía')).toBe('Ingresá tu nombre y apellido.');
  });

  it('no pasa de 80 caracteres', () => {
    expect(validateFullName(`Ana ${'b'.repeat(80)}`)).toBe('El nombre no puede superar los 80 caracteres.');
  });
});

describe('PIN', () => {
  it('tiene las casillas del codigo del backend', () => {
    expect(PIN_LENGTH).toBe(6);
    expect(emptyPin()).toEqual(['', '', '', '', '', '']);
  });

  it('un digito llena la casilla y avanza a la siguiente', () => {
    expect(fillPin(emptyPin(), 0, '4')).toEqual({ pin: ['4', '', '', '', '', ''], focusIndex: 1 });
  });

  it('pegar el codigo completo llena todas las casillas desde la primera', () => {
    expect(fillPin(emptyPin(), 3, '123 456')).toEqual({ pin: ['1', '2', '3', '4', '5', '6'], focusIndex: 5 });
  });

  it('pegar un pedazo llena desde la casilla actual', () => {
    expect(fillPin(['1', '', '', '', '', ''], 1, '23')).toEqual({ pin: ['1', '2', '3', '', '', ''], focusIndex: 3 });
  });

  it('ignora lo que no es un digito', () => {
    expect(fillPin(emptyPin(), 0, 'a')).toEqual({ pin: emptyPin(), focusIndex: 0 });
  });

  it('borrar vacia la casilla y se queda en ella', () => {
    expect(fillPin(['1', '2', '', '', '', ''], 1, '')).toEqual({ pin: ['1', '', '', '', '', ''], focusIndex: 1 });
  });
});

describe('mensajes de error del codigo', () => {
  it('429 al enviar: espera con los segundos del backend', () => {
    expect(sendCodeError(apiError(429, 'RATE_LIMIT_EXCEEDED', undefined, 42))).toEqual({
      kind: 'rate_limited',
      retryAfterSeconds: 42,
    });
  });

  it('celular invalido segun el backend', () => {
    expect(sendCodeError(apiError(400, 'PHONE_INVALID'))).toEqual({
      kind: 'message',
      field: 'phone',
      message: 'Ese número no es un celular válido. Revisá el país y el número.',
    });
  });

  it('el proveedor no pudo mandar el codigo', () => {
    expect(sendCodeError(apiError(503, 'OTP_DELIVERY_FAILED'))).toEqual({
      kind: 'message',
      field: 'phone',
      message: 'No pudimos mandarte el SMS. Revisá que el número sea correcto y probá de nuevo en unos minutos.',
    });
  });

  // El backend ahora frena antes de mandar el SMS: antes la web mostraba un error generico.
  it('al enviar, el celular de un chofer o de administracion se explica junto al celular', () => {
    expect(sendCodeError(apiError(409, 'PHONE_BELONGS_TO_NON_PASSENGER'))).toEqual({
      kind: 'message',
      field: 'phone',
      message:
        'Ese celular está registrado como chofer o administrador. Para pedir un viaje usá otro número.',
    });
  });

  it('al enviar, la cuenta suspendida tiene su mensaje', () => {
    expect(sendCodeError(apiError(403, 'ACCOUNT_SUSPENDED'))).toEqual({
      kind: 'message',
      field: 'phone',
      message: 'La cuenta de este celular está suspendida. Escribinos para resolverlo.',
    });
  });

  it('al enviar, la cuenta inactiva tambien tiene su mensaje', () => {
    expect(sendCodeError(apiError(403, 'ACCOUNT_NOT_ACTIVE'))).toEqual({
      kind: 'message',
      field: 'phone',
      message: 'La cuenta de este celular no está activa. Escribinos para resolverlo.',
    });
  });

  it('el servidor tarda (Render dormido): lo dice, no "sin conexion"', () => {
    expect(sendCodeError(apiError(0, 'TIMEOUT'))).toMatchObject({
      message: 'El servidor está tardando en responder. Probá de nuevo en unos segundos.',
    });
  });

  it('un error del servidor sin codigo conocido no es "algo salio mal"', () => {
    expect(sendCodeError(apiError(500, 'INTERNAL_SERVER_ERROR'))).toMatchObject({
      message: 'Tuvimos un problema de nuestro lado. Probá de nuevo en unos minutos.',
    });
  });

  it('un rechazo sin codigo conocido al enviar pide revisar los datos', () => {
    expect(sendCodeError(apiError(400, 'VALIDATION_ERROR'))).toMatchObject({
      message: 'No pudimos enviar el código. Revisá tu nombre y tu celular.',
    });
  });

  it('sin conexion', () => {
    expect(sendCodeError(apiError(0, 'NETWORK_ERROR'))).toMatchObject({
      message: 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.',
    });
  });

  it('codigo invalido con los intentos que quedan', () => {
    expect(verifyCodeError(apiError(400, 'VERIFICATION_CODE_INVALID', { attempts_remaining: 2 }))).toEqual({
      kind: 'message',
      field: 'code',
      message: 'El código no es correcto. Te quedan 2 intentos.',
      clearCode: true,
    });
  });

  it('codigo invalido en el ultimo intento', () => {
    expect(verifyCodeError(apiError(400, 'VERIFICATION_CODE_INVALID', { attempts_remaining: 1 }))).toMatchObject({
      message: 'El código no es correcto. Te queda 1 intento.',
    });
  });

  it('codigo vencido', () => {
    expect(verifyCodeError(apiError(410, 'VERIFICATION_CODE_EXPIRED'))).toMatchObject({
      field: 'code',
      message: 'El código venció. Pedí uno nuevo.',
      clearCode: true,
    });
  });

  it('demasiados intentos con el mismo codigo', () => {
    expect(verifyCodeError(apiError(429, 'VERIFICATION_CODE_LOCKED'))).toMatchObject({
      field: 'code',
      message: 'Demasiados intentos con este código. Pedí uno nuevo.',
      clearCode: true,
    });
  });

  it('429 por limite de pedidos al validar', () => {
    expect(verifyCodeError(apiError(429, 'RATE_LIMIT_EXCEEDED', undefined, 30))).toEqual({
      kind: 'rate_limited',
      retryAfterSeconds: 30,
    });
  });

  it('telefono de una cuenta que no es de pasajero', () => {
    expect(verifyCodeError(apiError(409, 'PHONE_BELONGS_TO_NON_PASSENGER'))).toMatchObject({
      field: 'phone',
      message:
        'Ese celular está registrado como chofer o administrador. Para pedir un viaje usá otro número.',
    });
  });

  it('cuenta inactiva', () => {
    expect(verifyCodeError(apiError(403, 'ACCOUNT_NOT_ACTIVE'))).toMatchObject({
      message: 'La cuenta de este celular no está activa. Escribinos para resolverlo.',
    });
  });

  it('al validar, un error del servidor tampoco es generico', () => {
    expect(verifyCodeError(apiError(502, 'BAD_GATEWAY'))).toMatchObject({
      message: 'Tuvimos un problema de nuestro lado. Probá de nuevo en unos minutos.',
    });
  });
});
