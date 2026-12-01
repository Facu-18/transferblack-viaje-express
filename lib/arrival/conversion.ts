import { ApiRequestError } from '@/lib/api/http';
import { authorizedRequest } from '@/lib/session/express-session';

/**
 * "Crea tu clave y descarga la App": la cuenta expres suma contrasena (y mail,
 * si no lo tenia) con `POST /express/convert`. Es la misma cuenta: sus viajes
 * siguen ahi y despues entra a la app con mail y clave.
 */

/** Mismas reglas que `passwordSchema` del backend (registro de la app). */
export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'La clave debe tener al menos 8 caracteres.';
  if (password.length > 128) return 'La clave no puede superar los 128 caracteres.';
  if (!/[A-Z]/.test(password)) return 'La clave debe incluir una mayúscula.';
  if (!/[a-z]/.test(password)) return 'La clave debe incluir una minúscula.';
  if (!/[0-9]/.test(password)) return 'La clave debe incluir un número.';
  return null;
}

export function convertErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    switch (error.code) {
      case 'EMAIL_ALREADY_EXISTS':
        return 'Ese mail ya tiene otra cuenta. Usá otro mail.';
      case 'ACCOUNT_EMAIL_MISMATCH':
        return 'Usá el mismo mail con el que verificaste tu cuenta.';
      case 'ACCOUNT_ALREADY_REGISTERED':
        return 'Tu cuenta ya tiene clave: entrá a la app con tu mail.';
      case 'RATE_LIMIT_EXCEEDED':
        return 'Demasiados intentos. Esperá un momento y probá de nuevo.';
      default:
        if (error.isNetwork) return 'No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.';
    }
  }
  return 'No pudimos crear tu clave. Intentá de nuevo en unos segundos.';
}

export interface ConvertedAccount {
  email: string;
  /** `null`: el mail todavia no esta verificado (le llega un codigo por correo). */
  emailVerifiedAt: string | null;
}

export async function convertExpressAccount(email: string, password: string): Promise<ConvertedAccount> {
  const dto = await authorizedRequest<{ profile: { email: string; email_verified_at: string | null } }>(
    '/express/convert',
    { method: 'POST', body: { email, password } },
  );
  return { email: dto.profile.email, emailVerifiedAt: dto.profile.email_verified_at };
}

/** Mail de la cuenta (verificado si se creo con el codigo por mail), para precargar el formulario. */
export async function getAccountEmail(): Promise<{ email: string | null; verified: boolean }> {
  const dto = await authorizedRequest<{ email: string | null; email_verified_at: string | null }>('/users/me');
  return { email: dto.email, verified: Boolean(dto.email_verified_at) };
}
