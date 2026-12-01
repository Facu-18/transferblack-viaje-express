/** Largo del codigo que genera el backend (`VERIFICATION_CODE_LENGTH`). */
export const PIN_LENGTH = 6;

export function emptyPin(): string[] {
  return Array.from({ length: PIN_LENGTH }, () => '');
}

/**
 * Aplica lo que se escribio o pego en la casilla `index`.
 *
 * - Un digito llena la casilla y pasa a la siguiente.
 * - Varios digitos (pegado, o el autocompletado del SMS) llenan desde la
 *   casilla actual; si son el codigo completo, desde la primera.
 * - Vacio borra la casilla y se queda en ella. Lo que no es digito se ignora.
 */
export function fillPin(pin: string[], index: number, raw: string): { pin: string[]; focusIndex: number } {
  const next = [...pin];

  if (raw === '') {
    next[index] = '';
    return { pin: next, focusIndex: index };
  }

  const digits = raw.replace(/\D/g, '');
  if (digits === '') {
    return { pin: next, focusIndex: index };
  }

  const start = digits.length >= PIN_LENGTH ? 0 : index;
  const chars = digits.slice(0, PIN_LENGTH - start).split('');
  chars.forEach((digit, offset) => {
    next[start + offset] = digit;
  });

  return { pin: next, focusIndex: Math.min(start + chars.length, PIN_LENGTH - 1) };
}

export function isPinComplete(pin: string[]): boolean {
  return pin.every((digit) => digit !== '');
}
