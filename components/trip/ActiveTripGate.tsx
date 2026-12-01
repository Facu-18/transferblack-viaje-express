'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';

import { Spinner } from '@/components/ui/Spinner';
import { ApiRequestError } from '@/lib/api/http';
import { tripPath } from '@/lib/express-flow';
import { getTrip } from '@/lib/rides/rides-api';
import { isTripLive } from '@/lib/rides/trip-guard';
import { hasSession } from '@/lib/session/express-session';
import { readActiveTrip, saveActiveTrip } from '@/lib/trip/trip-storage';

const subscribeNothing = () => () => {};

/** Viaje guardado como en curso, solo si hay sesion para consultarlo. En el servidor no hay nada. */
function storedActiveTrip(): string | null {
  return hasSession() ? readActiveTrip() : null;
}

/**
 * Si el pasajero tiene un viaje en curso (incluido un borrador con el pago
 * pendiente), lo lleva a ese viaje en lugar de mostrar `children`:
 * - en `/` (la URL del QR): cerro la pestana y volvio a escanear o a abrir el link;
 * - en `/destino`: evita cotizar un segundo viaje que tambien se podria pagar.
 * Sin viaje guardado, `children` se muestra de inmediato.
 */
export function ActiveTripGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  // `localStorage` solo existe en el cliente: el servidor renderiza `children`.
  const storedId = useSyncExternalStore(subscribeNothing, storedActiveTrip, () => null);
  const [resolved, setResolved] = useState<{ id: string; outcome: 'clear' | 'failed' } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!storedId) return;
    let cancelled = false;
    getTrip(storedId)
      .then((trip) => {
        if (cancelled) return;
        if (isTripLive(trip.status)) {
          router.replace(tripPath(trip.id));
          return;
        }
        saveActiveTrip(null);
        setResolved({ id: storedId, outcome: 'clear' });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Un viaje que no es de esta sesion (o ya no existe) no bloquea.
        if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403 || error.status === 404)) {
          saveActiveTrip(null);
          setResolved({ id: storedId, outcome: 'clear' });
          return;
        }
        setResolved({ id: storedId, outcome: 'failed' });
      });
    return () => {
      cancelled = true;
    };
  }, [storedId, attempt, router]);

  if (!storedId || (resolved?.id === storedId && resolved.outcome === 'clear')) {
    return <>{children}</>;
  }

  if (resolved?.id === storedId && resolved.outcome === 'failed') {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-obsidian px-8 text-center">
        <p className="text-sm text-ash">No pudimos revisar tu viaje en curso. Revisá tu conexión.</p>
        <button
          type="button"
          onClick={() => {
            setResolved(null);
            setAttempt((value) => value + 1);
          }}
          className="text-sm font-semibold text-gold"
        >
          Reintentar
        </button>
      </main>
    );
  }

  return (
    <main className="flex h-dvh items-center justify-center bg-obsidian">
      <Spinner label="Buscando tu viaje en curso…" />
    </main>
  );
}
