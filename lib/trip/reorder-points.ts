import type { Place } from '@/lib/places/places-api';

/** Mueve el elemento `from` a la posicion `to`, sin tocar la lista original. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from === to || from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/**
 * Reordena el recorrido despues de la partida, igual que la app: paradas y
 * destino forman una sola lista y el ultimo punto pasa a ser el destino. La
 * partida queda fija (es donde el chofer pasa a buscarte).
 */
export function reorderPoints(
  stops: readonly Place[],
  destination: Place,
  from: number,
  to: number,
): { stops: Place[]; destination: Place } {
  const points = moveItem([...stops, destination], from, to);
  return { stops: points.slice(0, -1), destination: points[points.length - 1] as Place };
}
