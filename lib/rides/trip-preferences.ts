/**
 * Preferencias del viaje expres: las mas caracteristicas del catalogo del
 * backend (`TRIP_PREFERENCE_CODES`). La cuenta expres no tiene pantalla para
 * configurarlas, asi que se eligen en el mismo pedido y viajan en el confirm.
 */
export type ExpressTripPreference = 'female_driver' | 'pet' | 'air_conditioning';

/** En el orden en que se muestran, que es tambien el orden en que se mandan. */
export const EXPRESS_TRIP_PREFERENCES: { code: ExpressTripPreference; label: string }[] = [
  { code: 'female_driver', label: 'Chofer mujer' },
  { code: 'pet', label: 'Viajo con mascota' },
  { code: 'air_conditioning', label: 'Aire acondicionado' },
];

/** Activa o desactiva un chip; el resultado sigue el orden del catalogo. */
export function toggleTripPreference(
  selected: readonly ExpressTripPreference[],
  code: ExpressTripPreference,
): ExpressTripPreference[] {
  const next = selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code];
  return EXPRESS_TRIP_PREFERENCES.map((option) => option.code).filter((item) => next.includes(item));
}

/**
 * Parte de la `Idempotency-Key`: si el pasajero cambia las preferencias, es otro
 * intento y no puede reutilizar la respuesta del anterior.
 */
export function preferencesKey(selected: readonly ExpressTripPreference[]): string {
  return selected.join(',');
}
