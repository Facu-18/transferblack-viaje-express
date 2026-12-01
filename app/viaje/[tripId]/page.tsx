import type { Metadata } from 'next';
import { Suspense } from 'react';

import { TripStep } from '@/components/trip/TripStep';
import { Spinner } from '@/components/ui/Spinner';

export const metadata: Metadata = {
  title: 'Tu viaje — Transfer Black',
};

/** Viaje confirmado; también es la vuelta de Mercado Pago (`/viaje/{tripId}?status=…`). */
export default async function ViajePage({ params }: PageProps<'/viaje/[tripId]'>) {
  const { tripId } = await params;
  return (
    // `useSearchParams` necesita un borde de Suspense para no forzar todo el render en el cliente.
    <Suspense
      fallback={
        <main className="flex h-dvh items-center justify-center bg-obsidian">
          <Spinner label="Cargando tu viaje…" />
        </main>
      }
    >
      <TripStep tripId={tripId} />
    </Suspense>
  );
}
