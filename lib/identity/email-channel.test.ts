import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiRequestError } from '@/lib/api/http';
import { normalizeEmail, validateEmail } from '@/lib/identity/email';
import { channelLabel, sendExpressOtp } from '@/lib/identity/express-identity-api';
import { sendCodeError } from '@/lib/identity/otp-errors';

/**
 * La web expres verifica por SMS (el modo mail se saco de la web). El mail
 * queda solo para "Crea tu clave" del paso 5.
 */

describe('envio del codigo por SMS', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.com');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: { sent: true, phone_e164: '+5493515550192', channel: 'sms', expires_in: 300 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('manda solo nombre y celular (sin mail)', async () => {
    await sendExpressOtp('Lucía Gómez', '+5493515550192');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/express/otp/send');
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Lucía Gómez', phone: '+5493515550192' });
  });

  it('no consulta el canal al backend', async () => {
    await sendExpressOtp('Lucía Gómez', '+5493515550192');

    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContainEqual(expect.stringContaining('/express/otp/channel'));
  });
});

describe('textos del canal', () => {
  it('SMS o WhatsApp', () => {
    expect(channelLabel('sms')).toBe('SMS');
    expect(channelLabel('whatsapp')).toBe('WhatsApp');
  });

  it('un EMAIL_REQUIRED (backend todavia en modo mail) es un problema nuestro, sin pedir mail', () => {
    expect(sendCodeError(new ApiRequestError({ status: 400, code: 'EMAIL_REQUIRED', message: 'x' }))).toEqual({
      kind: 'message',
      message: 'Tuvimos un problema de nuestro lado. Probá de nuevo en unos minutos.',
    });
  });
});

describe('mail de "Creá tu clave" (paso 5)', () => {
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
