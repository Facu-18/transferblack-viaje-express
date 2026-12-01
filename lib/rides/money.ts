const ARS = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** "20700.00" (decimal del backend) -> "$ 20.700". */
export function formatArs(amount: string): string {
  return ARS.format(Number(amount));
}
