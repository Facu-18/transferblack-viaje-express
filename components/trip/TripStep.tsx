'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Spinner } from '@/components/ui/Spinner';
import { ArrivalView } from '@/components/arrival/ArrivalView';
import { CancelTrip } from '@/components/trip/CancelTrip';
import { LiveTripView } from '@/components/trip/LiveTripView';
import { useLiveTrip } from '@/hooks/useLiveTrip';
import { STEP_PATHS } from '@/lib/express-flow';
import { formatArs } from '@/lib/rides/money';
import { paymentLabel } from '@/lib/rides/payment-options';
import type { RefundMode, TripDetail } from '@/lib/rides/rides-api';
import { isTripLive } from '@/lib/rides/trip-guard';
import { liveTripPhase } from '@/lib/tracking/trip-phase';
import { saveActiveTrip } from '@/lib/trip/trip-storage';

/** Estados con los que Mercado Pago vuelve cuando el pago no salio (`?status=`). */
const FAILED_CHECKOUT = new Set(['rejected', 'failure', 'null', 'cancelled']);

const REFUND_TEXT: Record<RefundMode, string | null> = {
  automatic: 'Te devolvemos el pago automáticamente.',
  claim: 'El reintegro del pago se gestiona por reclamo.',
  none: null,
};

/**
 * Viaje confirmado. Mercado Pago vuelve aca (`/viaje/{tripId}`): mientras el
 * viaje sigue en `draft` se consulta hasta que el pago se acredita. En efectivo
 * se llega directo, ya buscando chofer.
 */
export function TripStep({ tripId }: { tripId: string }) {
  const params = useSearchParams();
  const checkoutStatus = params.get('status') ?? params.get('collection_status');
  const { trip, error, setTrip, connected, driverLocation, eta, route, socket } = useLiveTrip(tripId);
  const [refundMode, setRefundMode] = useState<RefundMode | null>(null);

  // Terminado o cancelado: el paso 3 ya puede cotizar otro viaje.
  useEffect(() => {
    if (trip && !isTripLive(trip.status)) saveActiveTrip(null);
  }, [trip]);

  if (!trip) {
    return (
      <Screen>
        {error === 'not_found' ? (
          <Message title="No encontramos este viaje" text="Puede que el link no sea de un viaje tuyo.">
            <NewTripLink />
          </Message>
        ) : error === 'session' ? (
          <Message
            title="Tu sesión terminó"
            text="Abrí el viaje desde el mismo navegador donde lo pediste, o identificate de nuevo."
          >
            <Link href={STEP_PATHS.identity} className="font-semibold text-gold">
              Identificarme
            </Link>
          </Message>
        ) : (
          <Spinner label={error === 'network' ? 'Sin conexión, reintentando…' : 'Cargando tu viaje…'} />
        )}
      </Screen>
    );
  }

  const handleCancelled = (mode: RefundMode | null, next: TripDetail) => {
    setRefundMode(mode);
    setTrip(next);
    saveActiveTrip(null);
  };

  // Con chofer asignado: seguimiento en vivo (paso 4).
  const phase = liveTripPhase(trip.status);
  // Llegada a destino (paso 5): calificacion, recibo, reclamos y conversion.
  if (trip.status === 'completed') {
    return <ArrivalView trip={trip} />;
  }

  if (phase && phase !== 'finished') {
    return (
      <LiveTripView
        trip={trip}
        driverLocation={driverLocation}
        eta={eta}
        route={route}
        connected={connected}
        socket={socket}
        onCancelled={handleCancelled}
      />
    );
  }

  return (
    <Screen>
      <TripBody
        trip={trip}
        checkoutFailed={checkoutStatus !== null && FAILED_CHECKOUT.has(checkoutStatus)}
        refundMode={refundMode}
        onCancelled={handleCancelled}
      />
    </Screen>
  );
}

interface TripBodyProps {
  trip: TripDetail;
  checkoutFailed: boolean;
  refundMode: RefundMode | null;
  onCancelled: (mode: RefundMode | null, trip: TripDetail) => void;
}

function TripBody({ trip, checkoutFailed, refundMode, onCancelled }: TripBodyProps) {
  switch (trip.status) {
    case 'draft':
      // No se reabre el mismo checkout de Mercado Pago: un segundo intento aprobado sobre la
      // misma preferencia el backend lo trata como duplicado y lo devuelve, y el viaje no
      // arranca. Para reintentar, se cancela este pedido y se pide de nuevo.
      if (checkoutFailed) {
        return (
          <Message
            title="El pago no se completó"
            text="Cancelá este pedido y volvé a pedir el viaje para intentar de nuevo o pagar en efectivo."
          >
            <CancelTrip trip={trip} onCancelled={onCancelled} label="Cancelar pedido" />
          </Message>
        );
      }
      return (
        <Message title="Confirmando tu pago" text="Puede tardar unos segundos. No cierres esta página.">
          <Spinner label="Esperando a Mercado Pago…" />
          <CancelTrip
            trip={trip}
            onCancelled={onCancelled}
            label="No pagué, cancelar pedido"
            note="Si ya pagaste, esperá unos segundos: el pago se acredita solo."
          />
        </Message>
      );

    case 'searching':
      return (
        <Message title="Buscando tu chofer" text="Te avisamos acá en cuanto un chofer acepte el viaje.">
          <span className="relative flex h-16 w-16 items-center justify-center self-center" aria-hidden="true">
            <span className="absolute h-16 w-16 animate-ping rounded-full bg-gold/30" />
            <span className="h-6 w-6 rounded-full bg-gold" />
          </span>
          <TripSummary trip={trip} />
          <CancelTrip trip={trip} onCancelled={onCancelled} />
        </Message>
      );

    case 'completed':
      return (
        <Message title="Viaje finalizado" text="¡Gracias por viajar con Transfer Black!">
          <NewTripLink />
        </Message>
      );

    case 'cancelled': {
      const noDriver = trip.cancellationReason === 'no_driver_found';
      return (
        <Message
          title={noDriver ? 'No encontramos un chofer disponible' : 'Viaje cancelado'}
          text={
            [noDriver ? 'Podés volver a pedirlo en unos minutos.' : null, refundMode ? REFUND_TEXT[refundMode] : null]
              .filter(Boolean)
              .join(' ') || 'Podés pedir otro viaje cuando quieras.'
          }
        >
          <Link
            href={STEP_PATHS.destination}
            className="flex min-h-14 items-center justify-center rounded-full electrum font-bold text-obsidian"
          >
            {noDriver ? 'Volver a pedir' : 'Pedir otro viaje'}
          </Link>
        </Message>
      );
    }

    default:
      return <Message title="Tu viaje" text="Estamos preparando tu viaje." />;
  }
}

function TripSummary({ trip }: { trip: TripDetail }) {
  return (
    <dl className="flex flex-col gap-2 rounded-2xl surface-card p-4 text-sm">
      {trip.pickup && <SummaryRow label="Partida" value={trip.pickup.address} />}
      {trip.stops.map((stop, index) => (
        <SummaryRow key={index} label={`Parada ${index + 1}`} value={stop.address} />
      ))}
      {trip.dropoff && <SummaryRow label="Destino" value={trip.dropoff.address} />}
      {trip.estimatedFare && (
        <SummaryRow
          label="Tarifa"
          value={`${formatArs(trip.estimatedFare)} · ${paymentLabel(trip.paymentMethod)}`}
        />
      )}
    </dl>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-widest text-gold">{label}</dt>
      <dd className="text-platinum">{value}</dd>
    </div>
  );
}

function NewTripLink() {
  return (
    <Link href={STEP_PATHS.pickup} className="font-semibold text-gold">
      Pedir un viaje
    </Link>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-obsidian px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <header className="flex justify-center">
        <span className="text-xs font-semibold tracking-[0.3em] text-gold">TRANSFER BLACK</span>
      </header>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">{children}</div>
    </main>
  );
}

function Message({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5" aria-live="polite">
      <div>
        <h1 className="text-2xl font-display font-bold text-platinum">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ash">{text}</p>
      </div>
      {children}
    </section>
  );
}
