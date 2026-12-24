import { formatArs } from '@/lib/rides/money';
import type { FareBreakdown, TollsStatus } from '@/lib/rides/rides-api';

/** "Ya sumado al total · Peajes: $ 1.500": aclara que el total ya lo trae. `null` sin peaje. */
export function tollIncludedLabel(tollsAmount: string): string | null {
  return Number(tollsAmount) > 0 ? `Ya sumado al total · Peajes: ${formatArs(tollsAmount)}` : null;
}

/** Aviso cuando la ruta pasa por un peaje cuyo precio el backend no conoce; `null` si no hace falta. */
export function tollWarning(status: TollsStatus): string | null {
  return status === 'unknown' ? 'La ruta puede tener un peaje no incluido en este precio' : null;
}

/** Lineas del desglose del recibo. Son informativas: el total viene aparte y ya las incluye. */
export function fareBreakdownRows(breakdown: FareBreakdown | null): { label: string; value: string }[] {
  if (!breakdown) return [];
  const rows = [
    { label: 'Tarifa base', value: formatArs(breakdown.base) },
    { label: 'Distancia', value: formatArs(breakdown.distance) },
    { label: 'Tiempo', value: formatArs(breakdown.time) },
  ];
  if (Number(breakdown.discount) > 0) rows.push({ label: 'Descuento', value: `- ${formatArs(breakdown.discount)}` });
  if (Number(breakdown.fees) > 0) rows.push({ label: 'Cargos', value: formatArs(breakdown.fees) });
  if (Number(breakdown.tolls ?? 0) > 0) rows.push({ label: 'Peaje', value: formatArs(breakdown.tolls ?? '0') });
  return rows;
}
