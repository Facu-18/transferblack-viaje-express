'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiRequestError } from '@/lib/api/http';
import { getTrip, type TripDetail, type TripStatus } from '@/lib/rides/rides-api';

/**
 * Cada cuanto se re-consulta el viaje. Mientras esta en `draft` (esperando que
 * Mercado Pago acredite por webhook) se consulta seguido; buscando chofer, un
 * poco menos. El seguimiento en vivo por socket es del ticket siguiente.
 */
function pollDelay(status: TripStatus | null): number | null {
  if (status === 'completed' || status === 'cancelled') return null;
  if (status === 'draft' || status === null) return 4_000;
  if (status === 'searching') return 8_000;
  return 15_000;
}

export type TripLoadError = 'not_found' | 'session' | 'network';

function toLoadError(error: unknown): TripLoadError {
  if (error instanceof ApiRequestError) {
    if (error.status === 401 || error.code === 'SESSION_EXPIRED') return 'session';
    if (error.status === 403 || error.status === 404) return 'not_found';
  }
  return 'network';
}

/** Estado del viaje por REST (la fuente de verdad), consultado hasta que termina. */
export function useTripStatus(tripId: string) {
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [error, setError] = useState<TripLoadError | null>(null);
  const [tick, setTick] = useState(0);
  const statusRef = useRef<TripStatus | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    getTrip(tripId, controller.signal)
      .then((detail) => {
        statusRef.current = detail.status;
        setTrip(detail);
        setError(null);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        const kind = toLoadError(failure);
        setError(kind);
        // Un viaje ajeno o sin sesion no se arregla reintentando.
        if (kind !== 'network') statusRef.current = 'cancelled';
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        const delay = pollDelay(statusRef.current);
        if (delay !== null) timer = setTimeout(() => setTick((value) => value + 1), delay);
      });

    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [tripId, tick]);

  // Al volver de otra pestana o de Mercado Pago se consulta enseguida.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setTick((value) => value + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  return { trip, error, refresh, setTrip };
}
