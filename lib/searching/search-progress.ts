/**
 * Que mostrar mientras el viaje busca chofer. El backend ofrece el viaje a los
 * choferes cercanos cada 10 s y, si a los `TRIP_SEARCH_TIMEOUT_MINUTES` (10 por
 * defecto) nadie acepto, lo cancela con `no_driver_found`. Sin esto la pantalla
 * mostraba un punto quieto y parecia trabada.
 */

/** Mismo valor por defecto que `TRIP_SEARCH_TIMEOUT_MINUTES` del backend. */
export const SEARCH_TIMEOUT_SECONDS = 10 * 60;

const STAGES: { from: number; text: string }[] = [
  { from: 0, text: 'Avisando a los choferes más cercanos…' },
  { from: 20, text: 'Esperando que un chofer acepte tu viaje…' },
  { from: 60, text: 'Ampliando la búsqueda a más choferes…' },
  { from: 180, text: 'Seguimos buscando. En horarios con mucha demanda puede tardar unos minutos más.' },
];

/** Mensaje segun cuanto lleva buscando: cambia, asi se ve que la busqueda avanza. */
export function searchStageText(elapsedSeconds: number): string {
  let text = STAGES[0].text;
  for (const stage of STAGES) {
    if (elapsedSeconds >= stage.from) text = stage.text;
  }
  return text;
}

/** Avance hacia el corte del backend, entre 0 y 1. */
export function searchProgress(elapsedSeconds: number): number {
  return Math.min(1, Math.max(0, elapsedSeconds / SEARCH_TIMEOUT_SECONDS));
}

/** "0:07", "2:35", "10:00". */
export function formatElapsed(elapsedSeconds: number): string {
  const total = Math.max(0, Math.floor(elapsedSeconds));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

const SINCE_KEY_PREFIX = 'tb-express:searching-since:';

/**
 * Cuando empezo a buscar este viaje, en ms. Se recuerda por pestana: recargar
 * la pagina no vuelve el contador a cero.
 */
export function searchingSince(tripId: string, now: number = Date.now()): number {
  const key = `${SINCE_KEY_PREFIX}${tripId}`;
  try {
    const saved = Number(sessionStorage.getItem(key));
    if (Number.isFinite(saved) && saved > 0 && saved <= now) return saved;
    sessionStorage.setItem(key, String(now));
  } catch {
    // Sin almacenamiento: cuenta desde que se abrio la pagina.
  }
  return now;
}
