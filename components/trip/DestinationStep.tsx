'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

import { AddressSearch } from '@/components/pickup/AddressSearch';
import { ActiveTripGate } from '@/components/trip/ActiveTripGate';
import { ReorderableRows } from '@/components/trip/ReorderableRows';
import { RouteMap } from '@/components/trip/RouteMap';
import { TripPreferencesPicker } from '@/components/trip/TripPreferencesPicker';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useConfirmRide } from '@/hooks/useConfirmRide';
import { useCountdown } from '@/hooks/useCountdown';
import { useRideQuote, type QuoteState } from '@/hooks/useRideQuote';
import { termsUrl } from '@/lib/config';
import { STEP_PATHS, tripPath } from '@/lib/express-flow';
import { readPickup, savePickup } from '@/lib/pickup/pickup-storage';
import { sessionPlacesSearcher, type Place, type SearchedPlace } from '@/lib/places/places-api';
import { formatArs } from '@/lib/rides/money';
import { MAX_STOPS, type FareOption } from '@/lib/rides/rides-api';
import { tollIncludedLabel, tollWarning } from '@/lib/rides/tolls';
import type { ExpressTripPreference } from '@/lib/rides/trip-preferences';
import { DEFAULT_PAYMENT_OPTION, PAYMENT_OPTIONS, toPaymentType, type PaymentOption } from '@/lib/rides/payment-options';
import { hasSession } from '@/lib/session/express-session';
import { reorderPoints } from '@/lib/trip/reorder-points';
import { readDestination, readStops, saveActiveTrip, saveDestination, saveStops } from '@/lib/trip/trip-storage';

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
  return (
    <ActiveTripGate>
      <TripPlanner />
    </ActiveTripGate>
  );
}

function Loading({ label = 'Cargando…' }: { label?: string }) {
  return (
    <main className="flex h-dvh items-center justify-center bg-obsidian">
      <Spinner label={label} />
    </main>
  );
}


/** Un numero es el indice de la parada que se edita; `stops.length` agrega una nueva. */
type Editing = 'origin' | 'destination' | number | null;

/** Solo se monta en el cliente: lee del almacenamiento del navegador al arrancar. */
function TripPlanner() {
  const [origin, setOrigin] = useState<Place | null>(() => readPickup());
  const [destination, setDestination] = useState<Place | null>(() => readDestination());
  const [stops, setStops] = useState<Place[]>(() => readStops());
  const [editing, setEditing] = useState<Editing>(() => (readDestination() ? null : 'destination'));
  const [serviceCode, setServiceCode] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentOption>(DEFAULT_PAYMENT_OPTION);
  const [preferences, setPreferences] = useState<ExpressTripPreference[]>([]);
  // La hoja se puede bajar para ver el mapa entero; el boton de confirmar queda siempre a mano.
  const [sheetOpen, setSheetOpen] = useState(true);

  // `useConfirmRide` necesita `requote` y `useRideQuote` necesita saber si la confirmacion quedo
  // incierta: el requote se pasa por ref para romper la dependencia circular.
  const requoteRef = useRef<() => void>(() => {});
  const { confirm, confirming, error: confirmError, uncertain, clearError } = useConfirmRide(() => requoteRef.current());
  // Sin saber si el viaje quedo confirmado no se crea otro borrador: ni recotizar ni cambiar puntos.
  const { state: quoteState, requote } = useRideQuote(origin, stops, destination, { paused: uncertain });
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

  // El peaje depende de la ruta: se avisa el de la tarifa elegida.
  const tollIncluded = fare ? tollIncludedLabel(fare.tollsAmount) : null;
  const tollNotice = fare ? tollWarning(fare.tollsStatus) : null;

  function selectPlace(place: SearchedPlace) {
    const value: Place = { placeId: place.placeId, address: place.address, lat: place.lat, lng: place.lng };
    clearError();
    if (typeof editing === 'number') {
      const next = [...stops];
      next[editing] = value;
      setStops(next);
      saveStops(next);
    } else if (editing === 'origin') {
      setOrigin(value);
      savePickup(value);
    } else {
      setDestination(value);
      saveDestination(value);
    }
    setEditing(null);
  }

  /** Paradas y destino forman una lista (la partida queda fija); el ultimo punto es el destino. */
  function movePoint(from: number, to: number) {
    if (!destination) return;
    clearError();
    const next = reorderPoints(stops, destination, from, to);
    setStops(next.stops);
    saveStops(next.stops);
    setDestination(next.destination);
    saveDestination(next.destination);
  }

  function removeStop(index: number) {
    clearError();
    const next = stops.filter((_, i) => i !== index);
    setStops(next);
    saveStops(next);
  }

  const searchLabel =
    typeof editing === 'number' ? `Parada ${editing + 1}` : editing === 'origin' ? 'Dirección de partida' : 'Destino';
  const searchPlaceholder =
    typeof editing === 'number' ? '¿Dónde parás?' : editing === 'origin' ? '¿Dónde te buscamos?' : '¿A dónde vas?';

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
        <RouteMap origin={origin} stops={stops} destination={destination} polyline={fare?.polyline ?? quote?.polyline ?? null} />
      </section>

      <section className="relative z-10 -mt-6 flex max-h-[70dvh] flex-col rounded-t-3xl surface-sheet pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        <SheetHandle open={sheetOpen} onChange={setSheetOpen} />

        {!sheetOpen && (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="mx-5 flex items-center gap-3 rounded-2xl surface-card px-4 py-3 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold uppercase tracking-widest text-gold">
                {stops.length > 0 ? `Destino · ${stops.length} ${stops.length === 1 ? 'parada' : 'paradas'}` : 'Destino'}
              </span>
              <span className="block truncate text-sm text-platinum">{destination?.address ?? '¿A dónde vas?'}</span>
            </span>
            {fare && (
              <span className="flex shrink-0 flex-col items-end">
                <span className="font-display text-lg font-bold text-platinum">{formatArs(fare.totalAmount)}</span>
                {tollIncluded && <span className="text-xs text-ash">{tollIncluded}</span>}
              </span>
            )}
          </button>
        )}

        <div
          className={`min-h-0 min-w-0 flex-col gap-4 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-1 ${sheetOpen ? 'flex' : 'hidden'}`}
        >
          <div className="flex flex-col divide-y divide-charcoal rounded-2xl surface-card">
            <PointRow
              label="Partida"
              value={origin?.address ?? null}
              disabled={uncertain}
              onChange={() => setEditing('origin')}
            />
            {/* Con paradas, paradas y destino se reordenan arrastrando la manija, como en la app. */}
            <ReorderableRows
              count={stops.length + 1}
              enabled={destination !== null && stops.length > 0 && !uncertain}
              labelOf={(index) => (index < stops.length ? `Parada ${index + 1}` : 'Destino')}
              onMove={movePoint}
              renderRow={(index, handle) =>
                index < stops.length ? (
                  <PointRow
                    label={`Parada ${index + 1}`}
                    value={stops[index]?.address ?? null}
                    disabled={uncertain}
                    handle={handle}
                    onChange={() => setEditing(index)}
                    onRemove={() => removeStop(index)}
                  />
                ) : (
                  <PointRow
                    label="Destino"
                    value={destination?.address ?? null}
                    placeholder="¿A dónde vas?"
                    disabled={uncertain}
                    handle={handle}
                    onChange={() => setEditing('destination')}
                  />
                )
              }
            />
            {destination && stops.length < MAX_STOPS && (
              <button
                type="button"
                disabled={uncertain}
                onClick={() => setEditing(stops.length)}
                className="flex items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-gold disabled:opacity-60"
              >
                <span aria-hidden="true" className="text-lg leading-none">+</span>
                Agregar parada
              </button>
            )}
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
                  className={`min-h-12 flex-1 rounded-2xl border text-sm font-semibold transition ${
                    payment === option.value ? 'border-gold bg-gold/15 text-gold' : 'border-charcoal bg-field text-ash'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}

          {quote && (
            <TripPreferencesPicker
              value={preferences}
              onChange={(next) => {
                clearError();
                setPreferences(next);
              }}
            />
          )}

          {confirmError && (
            <p role="alert" className="text-sm text-danger">
              {confirmError}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 px-5 pt-3">
          {/* Fuera del scroll: se ve antes de confirmar aunque la hoja este baja. */}
          {tollNotice && (
            <p role="status" className="rounded-2xl border border-gold/30 bg-gold/10 px-4 py-2.5 text-sm text-platinum">
              {tollNotice}
            </p>
          )}
          <Button
            disabled={!quote || !fare || confirming}
            onClick={() => quote && fare && void confirm(quote.tripId, fare, toPaymentType(payment), preferences)}
          >
            {confirming ? 'Confirmando…' : 'Confirmar viaje'}
          </Button>

          {sheetOpen && (
            <p className="text-center text-xs text-ash">
              Tarifa según Ord. 13.549 ·{' '}
              <a href={termsUrl()} target="_blank" rel="noopener noreferrer" className="underline">
                Condiciones (Ley 24.240)
              </a>
            </p>
          )}
        </div>
      </section>

      {/* `editing` puede ser 0 (la primera parada): `editing && ...` dibujaba un "0" y no abria el buscador. */}
      {editing !== null && (
        <AddressSearch
          near={origin}
          searcher={sessionPlacesSearcher}
          label={searchLabel}
          placeholder={searchPlaceholder}
          onSelect={selectPlace}
          onClose={() => setEditing(null)}
        />
      )}
    </main>
  );
}

/**
 * Manija de la hoja: tocarla la abre o la baja; tambien se arrastra hacia
 * abajo (bajar) o hacia arriba (abrir), como una hoja nativa del celular.
 */
function SheetHandle({ open, onChange }: { open: boolean; onChange: (open: boolean) => void }) {
  const startY = useRef<number | null>(null);
  const dragged = useRef(false);

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={open ? 'Bajar el resumen para ver el mapa' : 'Abrir el resumen del viaje'}
      onPointerDown={(event) => {
        startY.current = event.clientY;
        dragged.current = false;
        // Sin esto, al arrastrar el dedo fuera de la manija no llega el `pointerup`.
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        startY.current = null;
      }}
      onPointerUp={(event) => {
        if (startY.current === null) return;
        const dy = event.clientY - startY.current;
        startY.current = null;
        if (Math.abs(dy) < 24) return;
        dragged.current = true;
        onChange(dy < 0);
      }}
      onClick={() => {
        if (dragged.current) {
          dragged.current = false;
          return;
        }
        onChange(!open);
      }}
      className="flex h-9 w-full shrink-0 touch-none items-center justify-center"
    >
      <span className="h-1.5 w-12 rounded-full bg-charcoal" aria-hidden="true" />
    </button>
  );
}

function PointRow({
  label,
  value,
  placeholder,
  disabled,
  handle,
  onChange,
  onRemove,
}: {
  label: string;
  value: string | null;
  placeholder?: string;
  disabled?: boolean;
  /** Manija para reordenar; solo con paradas. */
  handle?: ReactNode;
  onChange: () => void;
  /** Solo las paradas se pueden quitar. */
  onRemove?: () => void;
}) {
  return (
    <div className={`flex items-center ${handle ? 'pl-2' : ''}`}>
      {handle}
      <button
        type="button"
        onClick={onChange}
        disabled={disabled}
        className={`flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left disabled:opacity-60 ${handle ? 'pl-1' : 'pl-4'}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-widest text-gold">{label}</span>
          <span className={`block truncate text-sm ${value ? 'text-platinum' : 'text-ash'}`}>{value ?? placeholder}</span>
        </span>
        <span className="text-xs font-semibold text-gold">{value ? 'Cambiar' : 'Elegir'}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Quitar ${label.toLowerCase()}`}
          className="mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ash disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" className="stroke-current" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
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
          <p className="field-label">{quote.fares.length > 1 ? 'Elegí tu tarifa' : 'Tarifa estimada'}</p>
          <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Tarifa">
            {quote.fares.map((option) => (
              <FareCard
                key={option.serviceCode}
                option={option}
                selected={fare?.serviceCode === option.serviceCode}
                onSelect={() => onSelectService(option.serviceCode)}
              />
            ))}
          </div>
        </div>
      );
    }
  }
}

const kmFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });

/**
 * Tarifa como en la app: la elegida en dorado, la otra en la superficie oscura.
 * Las dos usan el mismo auto; cambia el recorrido, por eso cada una dice en
 * cuanto llega al destino, cuantos km tiene su ruta y el peaje que ya incluye.
 */
function FareCard({ option, selected, onSelect }: { option: FareOption; selected: boolean; onSelect: () => void }) {
  const minutes = Math.round(option.durationMinutes);
  const km = `${kmFormatter.format(option.distanceKm)} km`;
  const text = selected ? 'text-obsidian' : 'text-platinum';
  const tolls = tollIncludedLabel(option.tollsAmount);
  const muted = selected ? 'text-obsidian/75' : 'text-ash';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${option.serviceName}, ${formatArs(option.totalAmount)}, llegás al destino en ${minutes} minutos, ${km}${tolls ? `, ${tolls}` : ''}`}
      onClick={onSelect}
      className={`flex w-full flex-col gap-1.5 rounded-2xl px-4 py-3.5 text-left transition-[transform,box-shadow] duration-200 active:scale-[0.98] ${
        selected ? 'electrum' : 'surface-card'
      }`}
    >
      <span className="flex w-full items-center justify-between gap-3">
        <span className={`flex min-w-0 items-center gap-2 font-display text-lg font-bold ${text}`}>
          <span
            aria-hidden="true"
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
              selected ? 'border-obsidian' : 'border-ash'
            }`}
          >
            {selected && <span className="h-1.5 w-1.5 rounded-full bg-obsidian" />}
          </span>
          <span className="truncate">{option.serviceName}</span>
        </span>
        <span className={`shrink-0 font-display text-xl font-bold ${text}`}>{formatArs(option.totalAmount)}</span>
      </span>
      {tolls && (
        <span className={`flex items-center gap-1.5 text-xs font-semibold ${text}`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
            <circle cx="8" cy="8" r="6" className="stroke-current" strokeWidth="2.25" />
            <path
              d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4m8.71 3.88.7.71-2.82 2.82"
              className="stroke-current"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {tolls}
        </span>
      )}
      <span className="flex w-full items-center justify-between gap-3">
        <span className={`flex min-w-0 items-center gap-1.5 text-sm font-semibold ${text}`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
            <circle cx="12" cy="12" r="9" className="stroke-current" strokeWidth="2.25" />
            <path d="M12 7v5l3 2" className="stroke-current" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Llegás al destino en {minutes} min
        </span>
        <span className={`shrink-0 text-xs font-semibold ${muted}`}>{km}</span>
      </span>
    </button>
  );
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
