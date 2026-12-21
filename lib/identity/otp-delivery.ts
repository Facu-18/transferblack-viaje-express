/**
 * Avance (0 a 1) del aviso "tu codigo esta en camino": se llena durante la
 * espera minima entre dos envios. Al llenarse, se ofrece reenviarlo.
 */
export function otpDeliveryProgress(remainingSeconds: number, totalSeconds: number): number {
  if (totalSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingSeconds / totalSeconds));
}
