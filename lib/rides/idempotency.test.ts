import { describe, expect, it } from 'vitest';

import { createIdempotencyKeys } from '@/lib/rides/idempotency';
import { isTripLive, mustNotRequote } from '@/lib/rides/trip-guard';

function sequence() {
  let n = 0;
  return () => `key-${++n}`;
}

describe('Idempotency-Key por intento de confirmacion', () => {
  it('reintentar el mismo intento (corte de red) reusa la clave', () => {
    const keys = createIdempotencyKeys(sequence());

    expect(keys.keyFor('trip-1|fare-1|cash')).toBe('key-1');
    expect(keys.keyFor('trip-1|fare-1|cash')).toBe('key-1');
  });

  it('otro medio de pago, tarifa o borrador es otro intento y lleva otra clave', () => {
    const keys = createIdempotencyKeys(sequence());

    expect(keys.keyFor('trip-1|fare-1|cash')).toBe('key-1');
    expect(keys.keyFor('trip-1|fare-1|account_money')).toBe('key-2');
    expect(keys.keyFor('trip-2|fare-9|account_money')).toBe('key-3');
  });

  // Verificador (W3): con un solo lugar, ir de Mercado Pago a efectivo y volver generaba
  // una clave nueva para un intento que quizas ya habia creado el pago.
  it('volver a un intento anterior del mismo borrador reusa su clave', () => {
    const keys = createIdempotencyKeys(sequence());

    keys.keyFor('trip-1|fare-1|account_money');
    keys.keyFor('trip-1|fare-1|cash');

    expect(keys.keyFor('trip-1|fare-1|account_money')).toBe('key-1');
  });

  it('despues de confirmar (o de recotizar) el mismo intento arranca con clave nueva', () => {
    const keys = createIdempotencyKeys(sequence());

    keys.keyFor('trip-1|fare-1|cash');
    keys.reset();

    expect(keys.keyFor('trip-1|fare-1|cash')).toBe('key-2');
  });
});

describe('viaje en curso (evitar dos viajes pagos)', () => {
  it.each([
    ['draft', true],
    ['searching', true],
    ['assigned', true],
    ['driver_arriving', true],
    ['driver_arrived', true],
    ['in_progress', true],
    ['scheduled', true],
    ['completed', false],
    ['cancelled', false],
  ] as const)('%s cuenta como viaje en curso: %s', (status, live) => {
    expect(isTripLive(status)).toBe(live);
  });

  // Verificador (W2): tras un timeout el backend pudo haber confirmado; si el borrador ya
  // no esta en draft, recotizar crearia un segundo viaje.
  it.each([
    ['draft', false],
    ['cancelled', false],
    ['searching', true],
    ['assigned', true],
    ['in_progress', true],
    ['completed', true],
  ] as const)('tras un error al confirmar, con el viaje en %s no se recotiza: %s', (status, blocked) => {
    expect(mustNotRequote(status)).toBe(blocked);
  });
});
