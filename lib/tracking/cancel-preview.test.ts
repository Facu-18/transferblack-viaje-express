import { describe, expect, it } from 'vitest';

import { previewText } from '@/components/trip/CancelTrip';

const base = { cancellable: true, penaltyAmount: '0.00', refundAmount: '0.00', refundMode: 'none' as const };

describe('vista previa de la cancelacion (refund_mode)', () => {
  it('sin costo', () => {
    expect(previewText(base)).toBe('Cancelar no tiene costo.');
  });

  it('reintegro automatico', () => {
    expect(previewText({ ...base, refundAmount: '20700.00', refundMode: 'automatic' }).replace(/\s/g, ' ')).toBe(
      'Te devolvemos $ 20.700 automáticamente.',
    );
  });

  it('reintegro por reclamo', () => {
    expect(previewText({ ...base, refundAmount: '20700.00', refundMode: 'claim' }).replace(/\s/g, ' ')).toBe(
      'El reintegro de $ 20.700 se gestiona por reclamo.',
    );
  });

  it('penalidad con el chofer ya en la puerta', () => {
    expect(
      previewText({ ...base, penaltyAmount: '1500.00', refundAmount: '19200.00', refundMode: 'automatic' }).replace(/\s/g, ' '),
    ).toBe('Se cobra una penalidad de $ 1.500. Te devolvemos $ 19.200 automáticamente.');
  });

  it('no cancelable', () => {
    expect(previewText({ ...base, cancellable: false })).toBe('Este viaje ya no se puede cancelar.');
  });
});
