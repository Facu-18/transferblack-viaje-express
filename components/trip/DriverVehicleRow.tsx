'use client';

import { useState } from 'react';

import type { TripDriver, TripVehicle } from '@/lib/rides/rides-api';

interface DriverVehicleRowProps {
  driver: TripDriver;
  vehicle: TripVehicle | null;
}

/**
 * Chofer y auto asignado en una sola fila, plana sobre el panel (mismo diseño
 * que la app, Figma `Trip/Driver & Vehicle` · Compacto): la foto del auto con
 * el avatar del chofer encima de la parte de atras y, al lado, la patente, el
 * modelo y el chofer. Sin foto (o si no descarga) queda solo el avatar.
 */
export function DriverVehicleRow({ driver, vehicle }: DriverVehicleRowProps) {
  // Se guarda la URL que fallo: si llega otra foto, se vuelve a intentar.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoUrl = vehicle?.imageUrl ?? null;
  const showPhoto = photoUrl !== null && failedUrl !== photoUrl;
  const vehicleLine = vehicle ? [vehicle.model, vehicle.color].filter(Boolean).join(' · ') : '';

  return (
    <div className="flex items-center gap-3.5 border-t border-charcoal pt-4">
      {showPhoto ? (
        <div className="relative h-[76px] w-[140px] shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- foto externa del backend (S3/CDN), sin optimizar. */}
          <img
            src={photoUrl}
            alt={vehicleLine ? `${vehicleLine}` : 'Vehículo asignado'}
            width={124}
            height={53}
            loading="eager"
            decoding="async"
            onError={() => setFailedUrl(photoUrl)}
            className="absolute top-1 left-0 h-[53px] w-[124px] object-contain"
          />
          <div className="absolute right-0 bottom-0">
            <DriverAvatar driver={driver} size={48} />
          </div>
        </div>
      ) : (
        <DriverAvatar driver={driver} size={52} />
      )}

      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        {vehicle?.plate && (
          <span className="flex flex-col items-center rounded-md border border-charcoal bg-obsidian px-3 py-1" aria-label={`Patente ${vehicle.plate}`}>
            <span className="text-[10px] tracking-widest text-ash">ARG</span>
            <span className="font-mono text-sm font-semibold tracking-widest text-platinum">{vehicle.plate}</span>
          </span>
        )}
        {vehicleLine && <p className="max-w-full truncate text-xs font-semibold text-platinum">{vehicleLine}</p>}
        <p className="flex max-w-full items-center gap-1.5 text-xs">
          <span className="truncate text-platinum">{driver.name}</span>
          <span className="shrink-0 text-ash">
            <span className="text-gold" aria-hidden="true">★</span>{' '}
            {driver.ratingAverage !== null && driver.ratingCount > 0
              ? driver.ratingAverage.toFixed(2).replace('.', ',')
              : 'Chofer nuevo'}
          </span>
        </p>
      </div>
    </div>
  );
}

function DriverAvatar({ driver, size }: { driver: TripDriver; size: number }) {
  const style = { width: size, height: size };
  if (driver.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar externo del backend, sin optimizar.
      <img src={driver.avatarUrl} alt="" style={style} className="rounded-full border-2 border-gold/60 bg-obsidian object-cover" />
    );
  }
  return (
    <span
      style={style}
      className="flex items-center justify-center rounded-full border-2 border-gold/60 bg-obsidian text-base font-semibold text-gold"
      aria-hidden="true"
    >
      {driver.name.charAt(0)}
    </span>
  );
}
