'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { AddressSearch } from '@/components/pickup/AddressSearch';
import { RouteMap } from '@/components/trip/RouteMap';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useConfirmRide } from '@/hooks/useConfirmRide';
import { useCountdown } from '@/hooks/useCountdown';
import { useRideQuote, type QuoteState } from '@/hooks/useRideQuote';
import { ApiRequestError } from '@/lib/api/http';
import { termsUrl } from '@/lib/config';
import { STEP_PATHS, tripPath } from '@/lib/express-flow';
import { readPickup, savePickup } from '@/lib/pickup/pickup-storage';
import { sessionPlacesSearcher, type Place, type SearchedPlace } from '@/lib/places/places-api';
import { formatArs } from '@/lib/rides/money';
import { getTrip, type FareOption, type PaymentType } from '@/lib/rides/rides-api';
import { isTripLive } from '@/lib/rides/trip-guard';
import { hasSession } from '@/lib/session/express-session';
import { readActiveTrip, readDestination, saveActiveTrip, saveDestination } from '@/lib/trip/trip-storage';

type Access = 'pending' | 'no_pickup' | 'no_session' | 'open';

const subscribeNothing = () => () => {};

/**
 * Paso 3 de la web expres: destino, ruta, tarifa estimada, forma de pago y
 * confirmacion. Necesita el punto de retiro del paso 1 y la sesion del paso 2.
 */
export function DestinationStep() {
  const router = useRouter();
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const access: Access = !isClient ? 'pending' : !readPickup() ? 'no_pickup' : !hasSession() ? 'no_session' : 'open';

  useEffect(() => {
    if (access === 'no_pickup') router.replace(STEP_PATHS.pickup);
    if (access === 'no_session') router.replace(STEP_PATHS.identity);
  }, [access, router]);

  if (access !== 'open') {
    return <Loading />;
  }
  return <ActiveTripGate />;
}

function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <main className="flex h-dvh items-center justify-center bg-obsidian">
      <Spinner label={label} />
    </main>
  );
}

/**
 * Antes de cotizar, mira el ultimo viaje confirmado. Si sigue en curso (incluido
 * un borrador con el pago de Mercado Pago pendiente) vuelve a el: cotizar otro
 * dejaria dos viajes que se pueden pagar, por ejemplo al tocar "atras" desde
 * Mercado Pago.
 */
function ActiveTripGate() {
  const router = useRouter();
  const [activeTripId] = useState(() => readActiveTrip());
  const [check, setCheck] = useState<'checking' | 'clear' | 'failed'>(() => (activeTripId ? 'checking' : 'clear'));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!activeTripId) return;
    let cancelled = false;
    getTrip(activeTripId)
      .then((trip) => {
        if (cancelled) return;
        if (isTripLive(trip.status)) {
          router.replace(tripPath(trip.id));
          return;
        }
        saveActiveTrip(null);
        setCheck('clear');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Un viaje que no es de esta sesion (o ya no existe) no bloquea.
        if (error instanceof ApiRequestError && (error.status === 403 || error.status === 404)) {
          saveActiveTrip(null);
          setCheck('clear');
          return;
        }
        setCheck('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [activeTripId, attempt, router]);

  if (check === 'checking') return <Loading label="Revisando tu viaje…" />;
  if (check === 'failed') {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-obsidian px-8 text-center">
        <p className="text-sm text-ash">No pudimos revisar tu viaje anterior. Revisá tu conexión.</p>
        <button
          type="button"
          onClick={() => {
            setCheck('checking');
            setAttempt((value) => value + 1);
          }}
          className="text-sm font-semibold text-gold"
        >
          Reintentar
        </button>
      </main>
    );
  }
  return <TripPlanner />;
}

type Editing = 'origin' | 'destination' | null;

const PAYMENT_OPTIONS: { value: PaymentType; label: string }[] = [
  { value: 'account_money', label: 'Mercado Pago' },
  { value: 'cash', label: 'Efectivo' },
];

/** Solo se monta en el cliente: lee del almacenamiento del navegador al arrancar. */
function TripPlanner() {
  const [origin, setOrigin] = useState<Place | null>(() => readPickup());
  const [destination, setDestination] = useState<Place | null>(() => readDestination());
  const [editing, setEditing] = useState<Editing>(() => (readDestination() ? null : 'destination'));
  const [serviceCode, setServiceCode] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentType>('account_money');

  // `useConfirmRide` necesita `requote` y `useRideQuote` necesita saber si la confirmacion quedo
  // incierta: el requote se pasa por ref para romper la dependencia circular.
  const requoteRef = useRef<() => void>(() => {});
  const { confirm, confirming, error: confirmError, uncertain, clearError } = useConfirmRide(() => requoteRef.current());
  // Sin saber si el viaje quedo confirmado no se crea otro borrador: ni recotizar ni cambiar puntos.
  const { state: quoteState, requote } = useRideQuote(origin, destination, { paused: uncertain });
  useEffect(() => {
    requoteRef.current = requote;
  }, [requote]);

  // El backend dice que ya hay un viaje expres en curso (otra pestana u otro dispositivo).
  const router = useRouter();
  const activeTripId =
    quoteState.status === 'error' && quoteState.error.kind === 'active_trip' ? quoteState.error.tripId : null;
  useEffect(() => {
    if (!activeTripId) return;
    saveActiveTrip(activeTripId);
    router.replace(tripPath(activeTripId));
  }, [activeTripId, router]);

  const quote = quoteState.status === 'ready' ? quoteState.quote : null;
  // La eleccion se recuerda por codigo de servicio: los ids cambian en cada cotizacion.
  const fare: FareOption | null = quote ? (quote.fares.find((f) => f.serviceCode === serviceCode) ?? quote.fares[0] ?? null) : null;

  function selectPlace(place: SearchedPlace) {
    const value: Place = { placeId: place.placeId, address: place.address, lat: place.lat, lng: place.lng };
    clearError();
    if (editing === 'origin') {
      setOrigin(value);
      savePickup(value);
    } else {
      setDestination(value);
      saveDestination(value);
    }
    setEditing(null);
  }

  return (
    <main className="flex h-dvh flex-col bg-obsidian">
      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <Link
          href={STEP_PATHS.pickup}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-obsidian/80 text-platinum backdrop-blur"
          aria-label="Volver al punto de retiro"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" className="stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <span className="rounded-full bg-obsidian/80 px-4 py-2 text-xs font-semibold tracking-[0.3em] text-gold backdrop-blur">
          TRANSFER BLACK
        </span>
        <span className="w-11" aria-hidden="true" />
      </header>

      <section className="relative min-h-0 flex-1">
        <RouteMap origin={origin} destination={destination} polyline={quote?.polyline ?? null} />
      </section>

      <section className="relative z-10 -mt-6 flex flex-col gap-4 rounded-t-3xl border-t border-charcoal bg-surface px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        <div className="flex flex-col divide-y divide-charcoal rounded-2xl bg-field">
          <PointRow
            label="Partida"
            value={origin?.address ?? null}
            disabled={uncertain}
            onChange={() => setEditing('origin')}
          />
          <PointRow
            label="Destino"
            value={destination?.address ?? null}
            placeholder="¿A dónde vas?"
            disabled={uncertain}
            onChange={() => setEditing('destination')}
          />
        </div>

        <FareBlock
          state={quoteState}
          fare={fare}
          onSelectService={setServiceCode}
          onRetry={requote}
          onChangeOrigin={() => setEditing('origin')}
        />

        {quote && (
          <div className="flex gap-2" role="radiogroup" aria-label="Forma de pago">
            {PAYMENT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={payment === option.value}
                onClick={() => {
                  clearError();
                  setPayment(option.value);
                }}
                className={`h-11 flex-1 rounded-xl border text-sm font-semibold transition ${
                  payment === option.value ? 'border-gold bg-gold/10 text-gold' : 'border-charcoal text-ash'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        {confirmError && (
          <p role="alert" className="text-sm text-danger">
            {confirmError}
          </p>
        )}

        <Button
          disabled={!quote || !fare || confirming}
          onClick={() => quote && fare && void confirm(quote.tripId, fare, payment)}
        >
          {confirming ? 'Confirmando…' : 'Confirmar viaje'}
        </Button>

        <p className="text-center text-xs text-ash">
          Tarifa según Ord. 13.549 ·{' '}
          <a href={termsUrl()} target="_blank" rel="noopener noreferrer" className="underline">
            Condiciones (Ley 24.240)
          </a>
        </p>
      </section>

      {editing && (
        <AddressSearch
          near={origin}
          searcher={sessionPlacesSearcher}
          label={editing === 'origin' ? 'Dirección de partida' : 'Destino'}
          placeholder={editing === 'origin' ? '¿Dónde te buscamos?' : '¿A dónde vas?'}
          onSelect={selectPlace}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  );
}

function PointRow({
  label,
  value,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  value: string | null;
  placeholder?: string;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      className="flex items-center gap-3 px-4 py-3 text-left disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-widest text-gold">{label}</span>
        <span className={`block truncate text-sm ${value ? 'text-platinum' : 'text-ash'}`}>{value ?? placeholder}</span>
      </span>
      <span className="text-xs font-semibold text-gold">{value ? 'Cambiar' : 'Elegir'}</span>
    </button>
  );
}

interface FareBlockProps {
  state: QuoteState;
  fare: FareOption | null;
  onSelectService: (code: string) => void;
  onRetry: () => void;
  onChangeOrigin: () => void;
}

function FareBlock({ state, fare, onSelectService, onRetry, onChangeOrigin }: FareBlockProps) {
  switch (state.status) {
    case 'idle':
      return null;
    case 'quoting':
      return <Spinner label="Calculando la tarifa…" />;
    case 'error':
      if (state.error.kind === 'active_trip') {
        return <Spinner label="Ya tenés un viaje en curso: te llevamos a él…" />;
      }
      if (state.error.kind === 'rate_limited') {
        return <QuoteRateLimited key={state.error.retryAfterSeconds} seconds={state.error.retryAfterSeconds} onRetry={onRetry} />;
      }
      return (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-sm text-danger">
            {state.error.message}
          </p>
          <button
            type="button"
            onClick={state.error.kind === 'out_of_coverage' ? onChangeOrigin : onRetry}
            className="text-sm font-semibold text-gold"
          >
            {state.error.kind === 'out_of_coverage' ? 'Cambiar la partida' : 'Reintentar'}
          </button>
        </div>
      );
    case 'ready': {
      const { quote } = state;
      return (
        <div className="flex flex-col gap-3">
          {quote.fares.length > 1 && (
            <div className="flex gap-2 overflow-x-auto" role="radiogroup" aria-label="Tipo de servicio">
              {quote.fares.map((option) => (
                <button
                  key={option.serviceCode}
                  type="button"
                  role="radio"
                  aria-checked={fare?.serviceCode === option.serviceCode}
                  onClick={() => onSelectService(option.serviceCode)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold ${
                    fare?.serviceCode === option.serviceCode ? 'border-gold text-gold' : 'border-charcoal text-ash'
                  }`}
                >
                  {option.serviceName}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs text-ash">Tarifa estimada</p>
              <p className="text-2xl font-semibold text-platinum">{fare ? formatArs(fare.totalAmount) : '—'}</p>
            </div>
            <p className="text-xs text-ash">
              {quote.distanceKm.toFixed(1).replace('.', ',')} km · {Math.round(quote.durationMinutes)} min
            </p>
          </div>
        </div>
      );
    }
  }
}

function QuoteRateLimited({ seconds, onRetry }: { seconds: number; onRetry: () => void }) {
  const remaining = useCountdown(seconds);
  return (
    <div className="flex flex-col items-start gap-2">
      <p role="alert" className="text-sm text-danger">
        {remaining > 0 ? `Demasiados intentos. Esperá ${remaining}s para reintentar.` : 'Ya podés reintentar.'}
      </p>
      <button type="button" disabled={remaining > 0} onClick={onRetry} className="text-sm font-semibold text-gold disabled:text-ash">
        Reintentar
      </button>
    </div>
  );
}
