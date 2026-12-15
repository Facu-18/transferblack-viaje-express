'use client';

import { useCallback, useEffect, useState } from 'react';

import { isAbortError } from '@/lib/api/http';
import type { Place } from '@/lib/places/places-api';
import { quoteErrorState, type QuoteErrorState } from '@/lib/rides/ride-errors';
import { quoteRide, type RideQuote } from '@/lib/rides/rides-api';

/** Se recotiza un poco antes de que venza, para no confirmar una tarifa vencida. */
const REQUOTE_MARGIN_MS = 15_000;

export type QuoteState =
  | { status: 'idle' }
  | { status: 'quoting' }
  | { status: 'ready'; quote: RideQuote }
  | { status: 'error'; error: QuoteErrorState };

function pointKey(place: Place | null): string {
  return place ? `${place.lat.toFixed(6)},${place.lng.toFixed(6)}` : '-';
}

/**
 * Cotiza partida, paradas y destino (`POST /rides/quote`, que crea el borrador).
 * Cambiar cualquier punto recotiza; mientras tanto el estado es `quoting` y no se
 * puede confirmar. Tambien recotiza solo antes de que venza la tarifa.
 */
export function useRideQuote(
  origin: Place | null,
  stops: Place[],
  destination: Place | null,
  options: { paused?: boolean } = {},
) {
  const paused = options.paused ?? false;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; state: QuoteState } | null>(null);
  const stopsKey = stops.map(pointKey).join('>');
  const key = origin && destination ? `${pointKey(origin)}|${stopsKey}|${pointKey(destination)}|${attempt}` : null;

  useEffect(() => {
    // En pausa no se crea ningun borrador nuevo (ver useConfirmRide: resultado incierto).
    if (!origin || !destination || !key || paused) return;
    const controller = new AbortController();
    quoteRide(origin, stops, destination, controller.signal)
      .then((quote) => setResult({ key, state: { status: 'ready', quote } }))
      .catch((error: unknown) => {
        if (!isAbortError(error)) setResult({ key, state: { status: 'error', error: quoteErrorState(error) } });
      });
    return () => controller.abort();
    // `key` resume origen, paradas, destino e intento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, paused]);

  const state: QuoteState = !key ? { status: 'idle' } : result?.key === key ? result.state : { status: 'quoting' };

  // Recotiza antes de que venza la tarifa.
  const expiresAt = state.status === 'ready' ? state.quote.expiresAt : null;
  useEffect(() => {
    if (!expiresAt || paused) return;
    const delay = Math.max(1_000, new Date(expiresAt).getTime() - Date.now() - REQUOTE_MARGIN_MS);
    const timer = setTimeout(() => setAttempt((value) => value + 1), delay);
    return () => clearTimeout(timer);
  }, [expiresAt, paused]);

  const requote = useCallback(() => setAttempt((value) => value + 1), []);

  return { state, requote };
}
