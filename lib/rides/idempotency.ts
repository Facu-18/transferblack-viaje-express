import { newSearchSessionToken } from '@/lib/places/places-api';

/**
 * Claves `Idempotency-Key` para `POST /rides/:id/confirm`: una por intento de
 * confirmacion. El intento lo identifica quien llama (borrador, tarifa y medio
 * de pago). Se recuerda cada intento durante la vida del borrador: repetir uno,
 * aunque en el medio se haya probado otro medio de pago, reusa su clave, asi un
 * reintento tras un corte de red no crea un segundo pago.
 */
export function createIdempotencyKeys(generate: () => string = newSearchSessionToken) {
  const keys = new Map<string, string>();

  return {
    keyFor(attempt: string): string {
      let key = keys.get(attempt);
      if (!key) {
        key = generate();
        keys.set(attempt, key);
      }
      return key;
    },
    /** Despues de confirmar o de recotizar (borrador nuevo): los intentos viejos no aplican. */
    reset(): void {
      keys.clear();
    },
  };
}
