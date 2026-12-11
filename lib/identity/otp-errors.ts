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
      field?: 'name' | 'phone' | 'code';
      message: string;
      /** El codigo ya no sirve: se vacian las casillas. */
      clearCode?: boolean;
    };

const DEFAULT_RETRY_SECONDS = 60;
const NETWORK_MESSAGE = 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.';
const TIMEOUT_MESSAGE = 'El servidor está tardando en responder. Probá de nuevo en unos segundos.';
const SERVER_MESSAGE = 'Tuvimos un problema de nuestro lado. Probá de nuevo en unos minutos.';
const GENERIC_MESSAGE = 'Algo salió mal. Intentá de nuevo en unos segundos.';

/**
 * El celular no puede entrar: lo responde el backend al enviar (antes de pagar
 * el SMS) y tambien al validar. Va junto al campo del celular.
 */
function accountError(code: string): CodeError | null {
  switch (code) {
    case 'PHONE_BELONGS_TO_NON_PASSENGER':
      return {
        kind: 'message',
        field: 'phone',
        message: 'Ese celular está registrado como chofer o administrador. Para pedir un viaje usá otro número.',
      };
    case 'ACCOUNT_SUSPENDED':
      return {
        kind: 'message',
        field: 'phone',
        message: 'La cuenta de este celular está suspendida. Escribinos para resolverlo.',
      };
    case 'ACCOUNT_NOT_ACTIVE':
      return {
        kind: 'message',
        field: 'phone',
        message: 'La cuenta de este celular no está activa. Escribinos para resolverlo.',
      };
    default:
      return null;
  }
}

/** Sin respuesta, o una respuesta sin codigo conocido: se dice que paso, no "algo salio mal". */
function connectionOrServerError(error: ApiRequestError): CodeError | null {
  if (error.isNetwork) {
    return { kind: 'message', message: error.code === 'TIMEOUT' ? TIMEOUT_MESSAGE : NETWORK_MESSAGE };
  }
  if (error.status >= 500) {
    return { kind: 'message', message: SERVER_MESSAGE };
  }
  return null;
}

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
  switch (error.code) {
    case 'RATE_LIMIT_EXCEEDED':
      return rateLimited(error);
    case 'PHONE_INVALID':
      return { kind: 'message', field: 'phone', message: 'Ese número no es un celular válido. Revisá el país y el número.' };
    // Backend configurado con EXPRESS_OTP_CHANNEL=email: la web ya no pide mail, la persona no puede arreglarlo.
    case 'EMAIL_REQUIRED':
      return { kind: 'message', message: SERVER_MESSAGE };
    // Twilio no lo entrego (numero que no recibe SMS, proveedor caido).
    case 'OTP_DELIVERY_FAILED':
      return {
        kind: 'message',
        field: 'phone',
        message: 'No pudimos mandarte el SMS. Revisá que el número sea correcto y probá de nuevo en unos minutos.',
      };
  }
  return (
    accountError(error.code) ??
    connectionOrServerError(error) ?? {
      kind: 'message',
      message: 'No pudimos enviar el código. Revisá tu nombre y tu celular.',
    }
  );
}

/** `POST /express/otp/verify` */
export function verifyCodeError(error: unknown): CodeError {
  if (!(error instanceof ApiRequestError)) {
    return { kind: 'message', message: GENERIC_MESSAGE };
  }
  const known = accountError(error.code) ?? connectionOrServerError(error);
  if (known) {
    return known;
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
    default:
      return { kind: 'message', message: GENERIC_MESSAGE };
  }
}
