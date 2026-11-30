import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type SessionModule = typeof import('@/lib/session/express-session');

const REFRESH_KEY = 'tb-express:refresh-token';

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => Array.from(store.keys())[index] ?? null,
    removeItem: (key) => void store.delete(key),
    setItem: (key, value) => void store.set(key, value),
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function tokens(n: number) {
  return { access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: 900 };
}

describe('sesion expres', () => {
  const fetchMock = vi.fn();
  let storage: Storage;
  let session: SessionModule;

  beforeEach(async () => {
    vi.resetModules();
    storage = memoryStorage();
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.example.com');
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', storage);
    session = await import('@/lib/session/express-session');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('guarda el refresh en el navegador y el access solo en memoria', async () => {
    session.startSession(tokens(1));

    expect(storage.getItem(REFRESH_KEY)).toBe('refresh-1');
    expect(JSON.stringify([...Array(storage.length).keys()].map((i) => storage.getItem(storage.key(i)!)))).not.toContain(
      'access-1',
    );
    await expect(session.getAccessToken()).resolves.toBe('access-1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tras una recarga (memoria vacia) renueva con el refresh guardado y guarda el rotado', async () => {
    storage.setItem(REFRESH_KEY, 'refresh-1');
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { tokens: tokens(2) } }));

    await expect(session.getAccessToken()).resolves.toBe('access-2');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/api/v1/auth/refresh');
    expect(init.body).toBe('{"refresh_token":"refresh-1"}');
    expect(storage.getItem(REFRESH_KEY)).toBe('refresh-2');
  });

  it('dos pedidos simultaneos comparten una sola renovacion (el refresh rota)', async () => {
    storage.setItem(REFRESH_KEY, 'refresh-1');
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { tokens: tokens(2) } }));

    const [a, b] = await Promise.all([session.getAccessToken(), session.getAccessToken()]);

    expect(a).toBe('access-2');
    expect(b).toBe('access-2');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('un refresh rechazado cierra la sesion', async () => {
    storage.setItem(REFRESH_KEY, 'refresh-1');
    fetchMock.mockResolvedValue(jsonResponse(401, { error: { code: 'INVALID_REFRESH_TOKEN', message: 'x' } }));

    await expect(session.getAccessToken()).resolves.toBeNull();
    expect(storage.getItem(REFRESH_KEY)).toBeNull();
    expect(session.hasSession()).toBe(false);
  });

  it('un error de red no cierra la sesion', async () => {
    storage.setItem(REFRESH_KEY, 'refresh-1');
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(session.getAccessToken()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(storage.getItem(REFRESH_KEY)).toBe('refresh-1');
  });

  it('authorizedRequest renueva una vez ante un 401 y reintenta', async () => {
    session.startSession(tokens(1));
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'x' } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: { tokens: tokens(2) } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: { ok: true } }));

    await expect(session.authorizedRequest('/rides/1')).resolves.toEqual({ ok: true });

    const authHeaders = fetchMock.mock.calls
      .map(([, init]) => (init as RequestInit).headers as Record<string, string>)
      .map((headers) => headers.Authorization);
    expect(authHeaders).toEqual(['Bearer access-1', undefined, 'Bearer access-2']);
  });

  it('sin sesion authorizedRequest falla con SESSION_EXPIRED sin llamar a la API', async () => {
    await expect(session.authorizedRequest('/rides/1')).rejects.toMatchObject({ status: 401, code: 'SESSION_EXPIRED' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
