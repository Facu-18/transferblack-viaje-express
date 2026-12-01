/** Prefijo fijo del campo de celular: el pasajero escribe solo el numero local. */
export const ARGENTINE_MOBILE_PREFIX = '+54 9';

/**
 * Celular argentino escrito como numero local (codigo de area + numero), al
 * E.164 que espera el backend: `+549` + 10 digitos. Misma regla que la app del
 * pasajero (`src/presentation/utils/phone.ts`).
 *
 * Se descartan espacios, guiones y parentesis; si viene pegado con `+54 9` o
 * `54` se saca (ningun codigo de area empieza con 54); despues se saca el `0`
 * de larga distancia y el `15` de celular. Tiene que quedar exactamente 10
 * digitos.
 */
export function normalizeArgentineMobile(rawLocalNumber: string): string | null {
  let digits = rawLocalNumber.replace(/[\s()-]/g, '').replace(/^\+/, '');

  if (digits.startsWith('549')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('54')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.startsWith('15')) {
    digits = digits.slice(2);
  }

  return /^\d{10}$/.test(digits) ? `+549${digits}` : null;
}
