import { apiBaseUrl } from '@/lib/config';

/**
 * El backend vive en Render Free: la primera solicitud despues de un rato sin
 * trafico puede tardar ~1 minuto en despertarlo.
 */
export const API_TIMEOUT_MS = 60_000;

export const NETWORK_ERROR = 'NETWORK_ERROR';
export const TIMEOUT = 'TIMEOUT';

interface ApiRequestErrorInit {
  status: number;
  code: string;
  message: string;
  details?: unknown;
  retryAfterSeconds?: number | null;
}

/**
 * Todo fallo de la API llega como este error. El mensaje para el usuario se
 * decide por `status` y `code`, nunca por el texto del backend.
 */
export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: unknown;
  public readonly retryAfterSeconds: number | null;

  public constructor(init: ApiRequestErrorInit) {
    super(init.message);
    this.name = 'ApiRequestError';
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }

  /** No hubo respuesta: sin conexion, servidor caido o timeout. */
  public get isNetwork(): boolean {
    return this.code === NETWORK_ERROR || this.code === TIMEOUT;
  }
}

type QueryValue = string | number | undefined;

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  query?: Record<string, QueryValue>;
  body?: unknown;
  token?: string | null;
  /** Encabezados extra, por ejemplo `Idempotency-Key`. */
  headers?: Record<string, string>;
  /**
   * `false`: devuelve el cuerpo tal cual. Algunas rutas (el chat) no usan el
   * sobre `{ data }` en todas sus respuestas.
   */
  envelope?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** Cancelacion pedida por quien llamo (no es un error para mostrar). */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

export function buildApiUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(`${apiBaseUrl()}/api/v1${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** Llama a la API y devuelve el `data` del sobre `{ data }`. */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? API_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  if (options.signal?.aborted) {
    controller.abort();
  } else {
    options.signal?.addEventListener('abort', forwardAbort, { once: true });
  }

  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      throw new ApiRequestError({ status: 0, code: TIMEOUT, message: 'La solicitud tardo demasiado' });
    }
    if (options.signal?.aborted) {
      throw error;
    }
    throw new ApiRequestError({ status: 0, code: NETWORK_ERROR, message: 'No hubo respuesta del servidor' });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', forwardAbort);
  }

  const payload = await readJson(response);
  if (!response.ok) {
    throw toApiError(response, payload);
  }
  if (options.envelope === false) {
    return payload as T;
  }
  return (isRecord(payload) ? payload.data : undefined) as T;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toApiError(response: Response, payload: unknown): ApiRequestError {
  // Sobre comun `{ error: {...} }`; algunas respuestas (el 429 del chat) vienen sin sobre.
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : isRecord(payload) ? payload : {};
  const details = error.details;

  // `Retry-After` no es un encabezado que CORS deje leer por defecto, asi que
  // en el navegador suele llegar solo `details.retry_after_seconds`.
  const header = Number(response.headers.get('Retry-After'));
  const fromDetails =
    isRecord(details) && typeof details.retry_after_seconds === 'number' ? details.retry_after_seconds : null;

  return new ApiRequestError({
    status: response.status,
    code: typeof error.code === 'string' ? error.code : `HTTP_${response.status}`,
    message: typeof error.message === 'string' ? error.message : 'Error del servidor',
    details,
    retryAfterSeconds: Number.isFinite(header) && header > 0 ? header : fromDetails,
  });
}
