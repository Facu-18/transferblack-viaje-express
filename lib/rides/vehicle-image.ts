/**
 * Foto del vehiculo asignado (modelo y color reales, S3/CDN). El backend la
 * manda en `vehicle.imageUrl`; `image_url` se acepta por compatibilidad. Solo
 * una URL http(s): cualquier otra cosa no se pone en un `<img>`.
 */
export function vehicleImageUrl(dto: { imageUrl?: string | null; image_url?: string | null }): string | null {
  const trimmed = (dto.imageUrl ?? dto.image_url ?? null)?.trim();
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : null;
}
