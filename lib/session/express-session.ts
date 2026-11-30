import { ApiRequestError, apiRequest, type ApiRequestOptions } from '@/lib/api/http';

/**
 * Sesion expres: el access token vive solo en memoria y el refresh en
 * `localStorage`, asi la sesion sobrevive a una recarga de la pagina durante
 * el viaje. La abre `POST /express/otp/verify` (paso de identidad).
 */

const REFRESH_STORAGE_KEY = 'tb-express:refresh-token';
const REFRESH_LOCK = 'tb-express:refresh';
// Se renueva un poco antes de que venza, para no mandar un token por vencer.
const EXPIRY_MARGIN_MS = 30_000;

export interface SessionTokensDto {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

let accessToken: string | null = null;
let accessExpiresAt = 0;
let pendingRefresh: Promise<string | null> | null = null;

function readStoredRefresh(): string | null {
  try {
    return localStorage.getItem(REFRESH_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeRefresh(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(REFRESH_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(REFRESH_STORAGE_KEY);
    }
  } catch {
    // Sin almacenamiento (modo privado estricto): la sesion dura lo que la pestana.
  }
}

export function startSession(tokens: SessionTokensDto): void {
  accessToken = tokens.access_token;
  accessExpiresAt = Date.now() + tokens.expires_in * 1000;
  storeRefresh(tokens.refresh_token);
}

export function endSession(): void {
  accessToken = null;
  accessExpiresAt = 0;
  storeRefresh(null);
}

export function hasSession(): boolean {
  return accessToken !== null || readStoredRefresh() !== null;
}

/** Access token vigente, renovandolo si hace falta. `null` si no hay sesion. */
export async function getAccessToken(): Promise<string | null> {
  if (accessToken && Date.now() < accessExpiresAt - EXPIRY_MARGIN_MS) {
    return accessToken;
  }
  return refreshAccessToken();
}

/**
 * Una sola renovacion a la vez: el refresh rota en cada uso y mandar dos
 * veces el mismo cierra la sesion. Entre pestanas lo ordena un Web Lock.
 */
export function refreshAccessToken(): Promise<string | null> {
  pendingRefresh ??= runExclusive(renew).finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}

function runExclusive(task: () => Promise<string | null>): Promise<string | null> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  // `request` resuelve con lo que resuelve la tarea; el tipo de lib.dom no lo desenvuelve.
  return locks ? (locks.request(REFRESH_LOCK, task) as unknown as Promise<string | null>) : task();
}

async function renew(): Promise<string | null> {
  // Se lee dentro del lock: otra pestana pudo haberlo rotado mientras tanto.
  const refreshToken = readStoredRefresh();
  if (!refreshToken) {
    accessToken = null;
    return null;
  }

  try {
    const data = await apiRequest<{ tokens: SessionTokensDto }>('/auth/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken },
    });
    startSession(data.tokens);
    return data.tokens.access_token;
  } catch (error) {
    // Refresh vencido, revocado o ya usado: la sesion termino. Un error de red
    // no la cierra: el refresh sigue guardado para reintentar.
    if (error instanceof ApiRequestError && (error.status === 400 || error.status === 401)) {
      endSession();
      return null;
    }
    throw error;
  }
}

function sessionExpired(): ApiRequestError {
  return new ApiRequestError({ status: 401, code: 'SESSION_EXPIRED', message: 'No hay una sesion activa' });
}

/** Solicitud con el token expres; ante un 401 renueva una vez y reintenta. */
export async function authorizedRequest<T>(
  path: string,
  options: Omit<ApiRequestOptions, 'token'> = {},
): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw sessionExpired();
  }

  try {
    return await apiRequest<T>(path, { ...options, token });
  } catch (error) {
    if (!(error instanceof ApiRequestError) || error.status !== 401) {
      throw error;
    }
    const renewed = await refreshAccessToken();
    if (!renewed) {
      throw sessionExpired();
    }
    return apiRequest<T>(path, { ...options, token: renewed });
  }
}
