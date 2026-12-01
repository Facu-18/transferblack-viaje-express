import { ApiRequestError } from '@/lib/api/http';

/**
 * Mensajes del paso de identidad. Se deciden por `status` y `code`, nunca por
 * el texto del backend.
 */
export type CodeError =
  /** 429 por limite de pedidos: la pantalla muestra la cuenta regresiva. */
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  | {
      kind: 'message';
      /** Campo junto al que se muestra; sin campo, va debajo del boton. */
      field?: 'name' | 'phone' | 'email' | 'code';
      message: string;
      /** El codigo ya no sirve: se vacian las casillas. */
      clearCode?: boolean;
    };

const DEFAULT_RETRY_SECONDS = 60;
const NETWORK_MESSAGE = 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.';
const GENERIC_MESSAGE = 'Algo salió mal. Intentá de nuevo en unos segundos.';

function rateLimited(error: ApiRequestError): CodeError {
  return { kind: 'rate_limited', retryAfterSeconds: error.retryAfterSeconds ?? DEFAULT_RETRY_SECONDS };
}

function attemptsRemaining(details: unknown): number | null {
  if (typeof details === 'object' && details !== null && 'attempts_remaining' in details) {
    const value = (details as { attempts_remaining: unknown }).attempts_remaining;
    return typeof value === 'number' ? value : null;
  }
  return null;
}

/** `POST /express/otp/send` */
export function sendCodeError(error: unknown): CodeError {
  if (!(error instanceof ApiRequestError)) {
    return { kind: 'message', message: GENERIC_MESSAGE };
  }
  if (error.isNetwork) {
    return { kind: 'message', message: NETWORK_MESSAGE };
  }
  switch (error.code) {
    case 'RATE_LIMIT_EXCEEDED':
      return rateLimited(error);
    case 'PHONE_INVALID':
      return { kind: 'message', field: 'phone', message: 'Ese número no es un celular argentino válido.' };
    case 'OTP_DELIVERY_FAILED':
      return { kind: 'message', message: 'No pudimos enviar el código. Probá de nuevo en unos minutos.' };
    case 'EMAIL_REQUIRED':
      return { kind: 'message', field: 'email', message: 'Ingresá tu mail para recibir el código.' };
    default:
      return { kind: 'message', message: GENERIC_MESSAGE };
  }
}

/** `POST /express/otp/verify` */
export function verifyCodeError(error: unknown): CodeError {
  if (!(error instanceof ApiRequestError)) {
    return { kind: 'message', message: GENERIC_MESSAGE };
  }
  if (error.isNetwork) {
    return { kind: 'message', message: NETWORK_MESSAGE };
  }
  switch (error.code) {
    case 'RATE_LIMIT_EXCEEDED':
      return rateLimited(error);
    case 'VERIFICATION_CODE_INVALID': {
      const remaining = attemptsRemaining(error.details);
      const suffix =
        remaining === null ? '' : remaining === 1 ? ' Te queda 1 intento.' : ` Te quedan ${remaining} intentos.`;
      return { kind: 'message', field: 'code', message: `El código no es correcto.${suffix}`, clearCode: true };
    }
    case 'VERIFICATION_CODE_EXPIRED':
      return { kind: 'message', field: 'code', message: 'El código venció. Pedí uno nuevo.', clearCode: true };
    case 'VERIFICATION_CODE_LOCKED':
      return {
        kind: 'message',
        field: 'code',
        message: 'Demasiados intentos con este código. Pedí uno nuevo.',
        clearCode: true,
      };
    case 'PHONE_BELONGS_TO_NON_PASSENGER':
      return {
        kind: 'message',
        field: 'phone',
        message: 'Ese número está asociado a una cuenta de chofer o de administración. Usá otro celular.',
      };
    case 'EMAIL_ALREADY_REGISTERED':
      return {
        kind: 'message',
        field: 'email',
        message: 'Ese mail ya tiene una cuenta en la app. Entrá a la app con tu contraseña o usá otro mail.',
      };
    case 'EMAIL_BELONGS_TO_NON_PASSENGER':
      return {
        kind: 'message',
        field: 'email',
        message: 'Ese mail está asociado a una cuenta de chofer o de administración. Usá otro mail.',
      };
    case 'ACCOUNT_NOT_ACTIVE':
      return { kind: 'message', message: 'La cuenta de este número no está activa. Escribinos para resolverlo.' };
    default:
      return { kind: 'message', message: GENERIC_MESSAGE };
  }
}
