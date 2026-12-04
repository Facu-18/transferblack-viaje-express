import type { PaymentType } from '@/lib/rides/rides-api';

/** Lo que elige el pasajero en el paso 3. */
export type PaymentOption = 'mercado_pago' | 'card' | 'cash';

/** En el orden en que se muestran. */
export const PAYMENT_OPTIONS: { value: PaymentOption; label: string }[] = [
  { value: 'cash', label: 'Efectivo' },
  { value: 'mercado_pago', label: 'Mercado Pago' },
  { value: 'card', label: 'Tarjeta' },
];

/** Medio elegido al entrar al paso 3. */
export const DEFAULT_PAYMENT_OPTION: PaymentOption = 'cash';

/**
 * Tipo que va al backend. Tarjeta usa el mismo checkout de Mercado Pago
 * (`account_money`): el backend acepta credito, debito y prepaga ahi
 * (`provider-payment-types.ts`). Al compartir el tipo, comparte tambien la
 * `Idempotency-Key`: cambiar entre Mercado Pago y Tarjeta nunca crea dos pagos.
 */
export function toPaymentType(option: PaymentOption): PaymentType {
  return option === 'cash' ? 'cash' : 'account_money';
}

/** Nombre del medio en el resumen del viaje (`payment_method` del backend). */
export function paymentLabel(paymentMethod: string | null): string {
  return paymentMethod === 'cash' ? 'Efectivo' : 'Mercado Pago o tarjeta';
}
