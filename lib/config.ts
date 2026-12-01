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

export interface SupportLine {
  /** "351 926-0326" */
  label: string;
  /** Formato internacional para wa.me: "5493519260326". */
  whatsapp: string;
}

const DEFAULT_SUPPORT_LINES = '5493519260326,5493515901798';

/**
 * Lineas de atencion (soporte VIP y SOS). El backend no expone un contacto: por
 * defecto, las dos lineas de WhatsApp que ya usa la app del pasajero.
 * `NEXT_PUBLIC_SUPPORT_WHATSAPP`: numeros internacionales separados por coma.
 */
export function supportLines(): SupportLine[] {
  const raw = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || DEFAULT_SUPPORT_LINES;
  return raw
    .split(',')
    .map((value) => value.replace(/\D/g, ''))
    .filter((value) => value.length >= 10)
    .map((whatsapp) => {
      const local = whatsapp.replace(/^549/, '');
      return { whatsapp, label: `${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6)}` };
    });
}

/** App del pasajero en Play Store (paquete `com.transferblack.passenger`). */
export function playStoreUrl(): string {
  return (
    process.env.NEXT_PUBLIC_PLAY_STORE_URL ||
    'https://play.google.com/store/apps/details?id=com.transferblack.passenger'
  );
}

/**
 * App del pasajero en App Store. El link lleva un id numerico que solo da App
 * Store Connect: sin `NEXT_PUBLIC_APP_STORE_URL`, en iPhone no se ofrece descarga.
 */
export function appStoreUrl(): string | null {
  return process.env.NEXT_PUBLIC_APP_STORE_URL || null;
}

/** Key de navegador de Google Maps JS, restringida por dominio. */
export function googleMapsKey(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
}
