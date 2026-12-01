/** Rutas de los pasos de la web expres. */
export const STEP_PATHS = {
  pickup: '/',
  identity: '/identificacion',
  destination: '/destino',
} as const;

/**
 * Pantalla del viaje ya confirmado. Mercado Pago vuelve a esta misma ruta: el
 * backend arma la vuelta como `${EXPRESS_WEB_URL}/viaje/{tripId}`.
 */
export function tripPath(tripId: string): string {
  return `/viaje/${encodeURIComponent(tripId)}`;
}
