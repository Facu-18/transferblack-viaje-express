'use client';

import { useEffect, useState } from 'react';

import { formatElapsed, searchingSince, searchProgress, searchStageText } from '@/lib/searching/search-progress';

/**
 * Radar de "Buscando tu chofer": ondas que salen del centro, un haz que gira,
 * el tiempo que lleva buscando y un mensaje que cambia segun ese tiempo. Todo se
 * mueve, asi el pasajero ve que la busqueda sigue viva y no que la pagina se trabo.
 */
export function SearchingDriver({ tripId }: { tripId: string }) {
  const [since] = useState(() => searchingSince(tripId));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const elapsed = Math.max(0, Math.floor((now - since) / 1000));
  const progress = searchProgress(elapsed);

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex h-48 w-48 items-center justify-center" aria-hidden="true">
        <span className="radar-wave absolute inset-0 rounded-full border border-gold/50" />
        <span className="radar-wave absolute inset-0 rounded-full border border-gold/50 [animation-delay:0.9s]" />
        <span className="radar-wave absolute inset-0 rounded-full border border-gold/50 [animation-delay:1.8s]" />
        <span className="absolute inset-0 rounded-full border border-charcoal" />
        <span className="absolute inset-6 rounded-full border border-charcoal" />
        <span className="absolute inset-14 rounded-full border border-charcoal" />
        <span className="radar-sweep absolute inset-0 rounded-full" />
        <span className="relative flex h-14 w-14 items-center justify-center rounded-full electrum shadow-[0_0_24px_rgba(223,190,106,0.45)]">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
            <path
              d="M5 16v2m14-2v2M4 16h16v-4l-2-5H6l-2 5v4Zm3-2h.01M17 14h.01M4 12h16"
              stroke="#0a090c"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>

      <div className="flex w-full flex-col items-center gap-3">
        <p className="min-h-10 text-center text-sm text-platinum" aria-live="polite">
          {searchStageText(elapsed)}
        </p>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-charcoal"
          role="progressbar"
          aria-label="Tiempo de búsqueda"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div
            className="relative h-full overflow-hidden rounded-full electrum transition-[width] duration-1000 ease-linear"
            style={{ width: `${Math.max(4, progress * 100)}%` }}
          >
            <span className="search-shimmer absolute inset-0" />
          </div>
        </div>
        <p className="text-xs tabular-nums text-ash">Buscando hace {formatElapsed(elapsed)}</p>
      </div>
    </div>
  );
}
