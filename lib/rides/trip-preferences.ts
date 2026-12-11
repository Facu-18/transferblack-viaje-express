/**
 * Preferencias del viaje expres, del catalogo del backend (`TRIP_PREFERENCE_CODES`).
 * La cuenta expres no tiene pantalla para configurarlas, asi que se eligen en el
 * mismo pedido y viajan en el confirm.
 *
 * No incluye `female_driver`: es solo para pasajeras con genero femenino y la
 * cuenta expres no tiene genero cargado, asi que el backend la rechaza (422
 * `FEMALE_DRIVER_PREFERENCE_NOT_ALLOWED`).
 */
export type ExpressToggle = 'air_conditioning' | 'pet';
export type Conversation = 'chatty' | 'quiet';
export type ExpressTripPreference = ExpressToggle | Conversation;
export type ConversationChoice = 'any' | Conversation;

/** Seleccion multiple, en el orden en que se muestran y se mandan. */
export const EXPRESS_TRIP_PREFERENCES: { code: ExpressToggle; label: string }[] = [
  { code: 'air_conditioning', label: 'Aire acondicionado' },
  { code: 'pet', label: 'Viajo con mascota' },
];

/** Charla y silencio son excluyentes (el backend rechaza las dos juntas): una sola opcion. */
export const CONVERSATION_OPTIONS: { value: ConversationChoice; label: string }[] = [
  { value: 'any', label: 'Indistinto' },
  { value: 'chatty', label: 'Me gusta charlar' },
  { value: 'quiet', label: 'Viaje en silencio' },
];

/** Orden estable: primero los chips en el orden del catalogo, al final la charla. */
function ordered(selected: readonly ExpressTripPreference[]): ExpressTripPreference[] {
  const toggles = EXPRESS_TRIP_PREFERENCES.map((option) => option.code).filter((code) => selected.includes(code));
  const conversation = conversationOf(selected);
  return conversation === 'any' ? toggles : [...toggles, conversation];
}

/** Activa o desactiva un chip; conserva la charla elegida. */
export function toggleTripPreference(
  selected: readonly ExpressTripPreference[],
  code: ExpressToggle,
): ExpressTripPreference[] {
  return ordered(selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code]);
}

export function conversationOf(selected: readonly ExpressTripPreference[]): ConversationChoice {
  if (selected.includes('chatty')) return 'chatty';
  if (selected.includes('quiet')) return 'quiet';
  return 'any';
}

/** Reemplaza la charla elegida (o la quita con `any`) y conserva los chips. */
export function withConversation(
  selected: readonly ExpressTripPreference[],
  choice: ConversationChoice,
): ExpressTripPreference[] {
  const rest = selected.filter((item) => item !== 'chatty' && item !== 'quiet');
  return ordered(choice === 'any' ? rest : [...rest, choice]);
}

/**
 * Parte de la `Idempotency-Key`: si el pasajero cambia las preferencias, es otro
 * intento y no puede reutilizar la respuesta del anterior.
 */
export function preferencesKey(selected: readonly ExpressTripPreference[]): string {
  return selected.join(',');
}
