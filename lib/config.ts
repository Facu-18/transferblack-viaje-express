/**
 * Variables publicas de la web expres. Quedan escritas en el bundle del
 * navegador (nada secreto) y se leen con acceso literal a `process.env` para
 * que Next las reemplace al compilar.
 */

/** Origen del backend, sin `/api/v1` ni barra final. */
export function apiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
}

/** Terminos y condiciones: viven en el area publica del panel, como en la app. */
export function termsUrl(): string {
  return process.env.NEXT_PUBLIC_TERMS_URL || 'https://transferblack-admin.vercel.app/terminos';
}

/** Aviso de privacidad (Ley 25.326). */
export function privacyUrl(): string {
  return process.env.NEXT_PUBLIC_PRIVACY_URL || 'https://transferblack-admin.vercel.app/privacidad';
}

/** Key de navegador de Google Maps JS, restringida por dominio. */
export function googleMapsKey(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
}
