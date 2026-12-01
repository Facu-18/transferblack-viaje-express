import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiRequestError, apiRequest, buildApiUrl } from '@/lib/api/http';

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

describe('apiRequest', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.com/');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('arma la URL bajo /api/v1 sin parametros vacios', () => {
    expect(buildApiUrl('/express/places/reverse', { lat: -31.4, lng: -64.2, extra: undefined })).toBe(
      'https://api.example.com/api/v1/express/places/reverse?lat=-31.4&lng=-64.2',
    );
  });

  it('devuelve el data del sobre y manda el token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { ok: true } }));

    const data = await apiRequest<{ ok: boolean }>('/x', { method: 'POST', body: { a: 1 }, token: 'tok' });

    expect(data).toEqual({ ok: true });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ Authorization: 'Bearer tok', 'Content-Type': 'application/json' });
    expect(init.body).toBe('{"a":1}');
  });

  it('manda los encabezados extra, como Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: {} }));

    await apiRequest('/x', { method: 'POST', body: {}, token: 'tok', headers: { 'Idempotency-Key': 'k-1' } });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'k-1', Authorization: 'Bearer tok' });
  });

  it('convierte el sobre de error en ApiRequestError con status, code y details', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, { error: { code: 'OUT_OF_COVERAGE', message: 'Fuera', details: { a: 1 } } }),
    );

    const error = await apiRequest('/x').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 422, code: 'OUT_OF_COVERAGE', details: { a: 1 }, isNetwork: false });
  });

  it('toma retry_after_seconds de details cuando CORS no deja leer Retry-After', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(429, { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'x', details: { retry_after_seconds: 42 } } }),
    );

    await expect(apiRequest('/x')).rejects.toMatchObject({ code: 'RATE_LIMIT_EXCEEDED', retryAfterSeconds: 42 });
  });

  it('prefiere el encabezado Retry-After si se puede leer', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        429,
        { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'x', details: { retry_after_seconds: 42 } } },
        { 'Retry-After': '7' },
      ),
    );

    await expect(apiRequest('/x')).rejects.toMatchObject({ retryAfterSeconds: 7 });
  });

  it('con envelope: false devuelve el cuerpo sin desenvolver (respuestas del chat)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { id: 'm-1', content: 'hola' }));

    await expect(apiRequest('/x', { envelope: false })).resolves.toEqual({ id: 'm-1', content: 'hola' });
  });

  it('entiende un error sin sobre ({ code, message }), como el 429 del chat', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429, { code: 'RATE_LIMIT_EXCEEDED', message: 'x' }));

    await expect(apiRequest('/x')).rejects.toMatchObject({ status: 429, code: 'RATE_LIMIT_EXCEEDED' });
  });

  it('sin respuesta lanza NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiRequest('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR', isNetwork: true });
  });

  it('corta por timeout con TIMEOUT', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );

    await expect(apiRequest('/x', { timeoutMs: 10 })).rejects.toMatchObject({ code: 'TIMEOUT', isNetwork: true });
  });

  it('una cancelacion de quien llama no se disfraza de error de red', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const controller = new AbortController();

    const pending = apiRequest('/x', { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
