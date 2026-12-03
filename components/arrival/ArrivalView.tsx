'use client';

import Link from 'next/link';

import { ComplaintsCard } from '@/components/arrival/ComplaintsCard';
import { ConversionCard } from '@/components/arrival/ConversionCard';
import { RatingCard } from '@/components/arrival/RatingCard';
import { ReceiptCard } from '@/components/arrival/ReceiptCard';
import { STEP_PATHS } from '@/lib/express-flow';
import type { TripDetail } from '@/lib/rides/rides-api';

/**
 * Paso 5, llegada a destino: calificacion, recibo, reclamos y la tarjeta
 * opcional para crear la clave y descargar la app.
 */
export function ArrivalView({ trip }: { trip: TripDetail }) {
  const driverFirstName = trip.driver?.name.split(' ')[0] ?? null;

  return (
    <main className="min-h-dvh bg-obsidian px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <header className="flex justify-center">
        <span className="text-xs font-semibold tracking-[0.3em] text-gold">TRANSFER BLACK</span>
      </header>
      <div className="mx-auto mt-6 flex max-w-md flex-col gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-platinum">Llegaste a destino</h1>
          <p className="mt-1 text-sm text-ash">¡Gracias por viajar con Transfer Black!</p>
        </div>
        <RatingCard tripId={trip.id} driverFirstName={driverFirstName} existingRating={trip.rating} />
        <ReceiptCard trip={trip} />
        <ComplaintsCard tripId={trip.id} complaintsUrl={trip.complaintsUrl} />
        <ConversionCard />
        <Link href={STEP_PATHS.pickup} className="py-2 text-center text-sm font-semibold text-gold">
          Pedir otro viaje
        </Link>
      </div>
    </main>
  );
}
