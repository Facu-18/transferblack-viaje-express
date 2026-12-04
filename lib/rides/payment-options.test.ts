import { describe, expect, it } from 'vitest';

import { DEFAULT_PAYMENT_OPTION, PAYMENT_OPTIONS, paymentLabel, toPaymentType } from '@/lib/rides/payment-options';

describe('medios de pago del paso 3', () => {
  it('ofrece Efectivo, Mercado Pago y Tarjeta, en ese orden', () => {
    expect(PAYMENT_OPTIONS.map((option) => option.label)).toEqual(['Efectivo', 'Mercado Pago', 'Tarjeta']);
  });

  it('arranca con Efectivo elegido', () => {
    expect(DEFAULT_PAYMENT_OPTION).toBe('cash');
  });

  // Tarjeta va por el mismo checkout de Mercado Pago (el backend acepta credito, debito y
  // prepaga en `account_money`): mismo tipo, misma Idempotency-Key, nunca dos pagos.
  it('Tarjeta confirma igual que Mercado Pago (mismo link de pago)', () => {
    expect(toPaymentType('card')).toBe('account_money');
    expect(toPaymentType('mercado_pago')).toBe('account_money');
    expect(toPaymentType('cash')).toBe('cash');
  });

  it('nombre del medio en el resumen del viaje', () => {
    expect(paymentLabel('cash')).toBe('Efectivo');
    expect(paymentLabel('account_money')).toBe('Mercado Pago o tarjeta');
  });
});
