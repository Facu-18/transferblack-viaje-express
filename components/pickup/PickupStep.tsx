'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { AddressSearch } from '@/components/pickup/AddressSearch';
import { PickupMap } from '@/components/pickup/PickupMap';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useCountdown } from '@/hooks/useCountdown';
import { usePickupLocation, type PickupState } from '@/hooks/usePickupLocation';
import { STEP_PATHS } from '@/lib/express-flow';
import { savePickup } from '@/lib/pickup/pickup-storage';
import type { Place } from '@/lib/places/places-api';

/** Paso siguiente: identidad del pasajero. */
const NEXT_STEP_PATH = STEP_PATHS.identity;

/**
 * Paso 1 de la web expres (la URL del QR): detecta el punto de retiro con la
 * ubicacion del navegador y deja ajustarlo moviendo el pin o buscando a mano.
 */
export function PickupStep() {
  const router = useRouter();
  const { state, mapCenter, locate, movePin, selectPlace, retry } = usePickupLocation();
  const [searching, setSearching] = useState(false);

  function requestRide(pickup: Place) {
    savePickup(pickup);
    router.push(NEXT_STEP_PATH);
  }

  return (
    <main className="flex h-dvh flex-col bg-obsidian">
      <header className="absolute inset-x-0 top-0 z-10 flex justify-center pt-[max(env(safe-area-inset-top),1rem)]">
        <span className="rounded-full bg-obsidian/80 px-4 py-2 text-xs font-semibold tracking-[0.3em] text-gold backdrop-blur">
          TRANSFER BLACK
        </span>
      </header>

      <section className="relative min-h-0 flex-1">
        <PickupMap center={mapCenter} onPinMoved={movePin} />
      </section>

      <section
        className="relative z-10 -mt-6 rounded-t-3xl border-t border-charcoal bg-surface px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1.25rem)]"
        aria-live="polite"
      >
        <PickupPanel
          state={state}
          onLocate={() => void locate()}
          onSearch={() => setSearching(true)}
          onRetry={retry}
          onRequestRide={requestRide}
        />
      </section>

      {searching && (
        <AddressSearch
          near={mapCenter}
          onClose={() => setSearching(false)}
          onSelect={(place) => {
            setSearching(false);
            selectPlace(place);
          }}
        />
      )}
    </main>
  );
}

interface PickupPanelProps {
  state: PickupState;
  onLocate: () => void;
  onSearch: () => void;
  onRetry: () => void;
  onRequestRide: (pickup: Place) => void;
}

function PickupPanel({ state, onLocate, onSearch, onRetry, onRequestRide }: PickupPanelProps) {
  switch (state.status) {
    case 'checking':
    case 'locating':
      return (
        <PanelBody>
          <Spinner label="Buscando tu ubicación…" />
          <SearchLink onSearch={onSearch} />
        </PanelBody>
      );

    case 'explain':
      return (
        <PanelBody>
          <Title>¿Dónde te buscamos?</Title>
          <Text>
            Usamos tu ubicación para marcar el punto de retiro en el mapa, así tu chofer sabe dónde buscarte. Tu
            navegador te va a pedir permiso.
          </Text>
          <Button onClick={onLocate}>Usar mi ubicación</Button>
          <Button variant="secondary" onClick={onSearch}>
            Buscar la dirección a mano
          </Button>
        </PanelBody>
      );

    case 'no_location':
      return (
        <PanelBody>
          <Title>{state.reason === 'denied' ? 'Sin permiso de ubicación' : 'No pudimos ubicarte'}</Title>
          <Text>
            {state.reason === 'denied'
              ? 'Buscá la dirección de partida o mové el mapa hasta dejar el pin donde estás. Si querés usar tu ubicación, habilitala en la configuración del navegador.'
              : 'Tu ubicación no está disponible. Buscá la dirección de partida o mové el mapa hasta dejar el pin donde estás.'}
          </Text>
          <Button onClick={onSearch}>Buscar dirección</Button>
          {state.reason === 'unavailable' && (
            <Button variant="secondary" onClick={onLocate}>
              Volver a intentar
            </Button>
          )}
        </PanelBody>
      );

    case 'resolving':
      return (
        <PanelBody>
          <Spinner label="Buscando la dirección…" />
        </PanelBody>
      );

    case 'ready':
      return (
        <PanelBody>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gold">
              {state.source === 'gps' ? 'Punto de retiro detectado' : 'Punto de retiro'}
            </p>
            <p className="mt-2 text-lg font-semibold leading-snug text-platinum">{state.pickup.address}</p>
            <p className="mt-1 text-sm text-ash">Tu chofer ya sabe dónde buscarte</p>
          </div>
          {state.lowAccuracy && (
            <p className="rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-platinum">
              Tu ubicación es aproximada. Confirmá que el pin esté donde estás o mové el mapa para ajustarlo.
            </p>
          )}
          <Button onClick={() => onRequestRide(state.pickup)}>Pedir viaje ahora</Button>
          <div className="flex items-center justify-between">
            <p className="text-xs text-ash">Sin descargar la app</p>
            <button type="button" onClick={onSearch} className="text-sm font-semibold text-gold">
              Cambiar dirección
            </button>
          </div>
        </PanelBody>
      );

    case 'out_of_coverage':
      return (
        <PanelBody>
          <Title>Todavía no llegamos a tu zona</Title>
          <Text>Por ahora viajamos dentro de la provincia de Córdoba. Si estás en otro lugar, buscá la dirección de partida.</Text>
          <Button onClick={onSearch}>Buscar otra dirección</Button>
        </PanelBody>
      );

    case 'error':
      return state.kind === 'rate_limited' ? (
        <RateLimitedPanel seconds={state.retryAfterSeconds ?? 60} onRetry={onRetry} />
      ) : (
        <PanelBody>
          <Title>No pudimos conectarnos</Title>
          <Text>Revisá tu conexión e intentá de nuevo. La primera consulta puede tardar hasta un minuto.</Text>
          <Button onClick={onRetry}>Reintentar</Button>
          <SearchLink onSearch={onSearch} />
        </PanelBody>
      );
  }
}

function RateLimitedPanel({ seconds, onRetry }: { seconds: number; onRetry: () => void }) {
  const remaining = useCountdown(seconds);
  return (
    <PanelBody>
      <Title>Demasiados intentos</Title>
      <Text>{remaining > 0 ? `Esperá ${remaining}s para reintentar.` : 'Ya podés reintentar.'}</Text>
      <Button onClick={onRetry} disabled={remaining > 0}>
        Reintentar
      </Button>
    </PanelBody>
  );
}

function PanelBody({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="text-xl font-semibold text-platinum">{children}</h1>;
}

function Text({ children }: { children: React.ReactNode }) {
  return <p className="text-sm leading-relaxed text-ash">{children}</p>;
}

function SearchLink({ onSearch }: { onSearch: () => void }) {
  return (
    <button type="button" onClick={onSearch} className="self-start text-sm font-semibold text-gold">
      Buscar la dirección a mano
    </button>
  );
}
