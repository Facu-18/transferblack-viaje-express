import { appStoreUrl, playStoreUrl } from '@/lib/config';
import { authorizedRequest } from '@/lib/session/express-session';

const DATE_TIME = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Cordoba',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "01/12/2026 10:05", en hora de Cordoba. */
export function formatTripDate(iso: string): string {
  return DATE_TIME.format(new Date(iso)).replace(',', '');
}

/**
 * Link de la tienda segun el sistema operativo. Un iPhone sin link de App Store
 * no recibe el de Play Store (no le serviria): `null` y no se muestra.
 */
export function storeLinkFor(userAgent: string, links: { android: string | null; ios: string | null }): string | null {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return links.ios;
  return links.android;
}

export function currentStoreLink(): string | null {
  if (typeof navigator === 'undefined') return null;
  return storeLinkFor(navigator.userAgent, { android: playStoreUrl(), ios: appStoreUrl() });
}

/** 1 a 5 estrellas con comentario opcional. 409 `RATING_ALREADY_EXISTS` si ya califico. */
export async function rateTrip(tripId: string, rating: number, comment: string | null): Promise<void> {
  await authorizedRequest(`/rides/${encodeURIComponent(tripId)}/ratings`, {
    method: 'POST',
    body: { rating, ...(comment ? { comment } : {}) },
  });
}

export type FeedbackCategory = 'complaint' | 'suggestion' | 'other';

/**
 * "Registro de reclamos y sugerencias" por API (cuando no hay formulario
 * externo, `complaints_url`). Hasta 5 por viaje: 409 `FEEDBACK_LIMIT_EXCEEDED`.
 */
export async function sendFeedback(tripId: string, category: FeedbackCategory, message: string): Promise<void> {
  await authorizedRequest(`/rides/${encodeURIComponent(tripId)}/feedback`, {
    method: 'POST',
    body: { category, message },
  });
}
