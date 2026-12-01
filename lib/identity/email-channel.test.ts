import { describe, expect, it } from 'vitest';

import { ApiRequestError } from '@/lib/api/http';
import { normalizeEmail, validateEmail } from '@/lib/identity/email';
import { channelLabel } from '@/lib/identity/express-identity-api';
import { sendCodeError, verifyCodeError } from '@/lib/identity/otp-errors';

function apiError(status: number, code: string) {
  return new ApiRequestError({ status, code, message: 'x' });
}

describe('mail del pasajero (codigo por mail)', () => {
  it('normaliza como el backend: sin espacios y en minusculas', () => {
    expect(normalizeEmail('  Lucia@Mail.COM ')).toBe('lucia@mail.com');
  });

  it('acepta un mail valido', () => {
    expect(validateEmail('lucia@mail.com')).toBeNull();
  });

  it.each(['', '   ', 'lucia', 'lucia@', 'lucia@mail', '@mail.com', 'lu cia@mail.com'])('rechaza %j', (value) => {
    expect(validateEmail(value)).toBe('Ingresá un mail válido, ej. lucia@mail.com.');
  });
});

describe('canal del codigo', () => {
  it('nombra el canal para el usuario', () => {
    expect(channelLabel('email')).toBe('mail');
    expect(channelLabel('sms')).toBe('SMS');
    expect(channelLabel('whatsapp')).toBe('WhatsApp');
  });
});

describe('errores del codigo por mail', () => {
  it('el backend pide el mail', () => {
    expect(sendCodeError(apiError(400, 'EMAIL_REQUIRED'))).toEqual({
      kind: 'message',
      field: 'email',
      message: 'Ingresá tu mail para recibir el código.',
    });
  });

  it('el mail ya tiene una cuenta de la app (con contrasena): no se entra por la web', () => {
    expect(verifyCodeError(apiError(409, 'EMAIL_ALREADY_REGISTERED'))).toEqual({
      kind: 'message',
      field: 'email',
      message: 'Ese mail ya tiene una cuenta en la app. Entrá a la app con tu contraseña o usá otro mail.',
    });
  });

  it('el mail es de una cuenta de chofer o de administracion', () => {
    expect(verifyCodeError(apiError(409, 'EMAIL_BELONGS_TO_NON_PASSENGER'))).toEqual({
      kind: 'message',
      field: 'email',
      message: 'Ese mail está asociado a una cuenta de chofer o de administración. Usá otro mail.',
    });
  });
});
