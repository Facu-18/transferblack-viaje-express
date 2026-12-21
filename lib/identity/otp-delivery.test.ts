import { describe, expect, it } from 'vitest';

import { otpDeliveryProgress } from '@/lib/identity/otp-delivery';

describe('aviso de que el codigo esta en camino', () => {
  it('arranca vacio recien enviado y se llena al terminar la espera del reenvio', () => {
    expect(otpDeliveryProgress(60, 60)).toBe(0);
    expect(otpDeliveryProgress(45, 60)).toBe(0.25);
    expect(otpDeliveryProgress(0, 60)).toBe(1);
  });

  it('nunca sale de 0 a 1, ni con una espera invalida', () => {
    expect(otpDeliveryProgress(90, 60)).toBe(0);
    expect(otpDeliveryProgress(-5, 60)).toBe(1);
    expect(otpDeliveryProgress(10, 0)).toBe(1);
  });
});
