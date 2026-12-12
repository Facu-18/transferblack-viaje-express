'use client';

import { useState } from 'react';
import type { Socket } from 'socket.io-client';

import { CancelTrip } from '@/components/trip/CancelTrip';
import { ChatSheet } from '@/components/trip/ChatSheet';
import { DriverVehicleRow } from '@/components/trip/DriverVehicleRow';
import { SosSheet } from '@/components/trip/SosSheet';
import { TrackingMap } from '@/components/trip/TrackingMap';
import type { LatLng } from '@/lib/geo/lat-lng';
import type { DriverLocation } from '@/lib/realtime/trip-socket';
import type { RefundMode, TripDetail } from '@/lib/rides/rides-api';
import { formatEta, type Eta } from '@/lib/tracking/eta';
import { canPassengerCancel, liveTripPhase, showsBoardingPin } from '@/lib/tracking/trip-phase';

interface LiveTripViewProps {
  trip: TripDetail;
  driverLocation: DriverLocation | null;
  eta: Eta | null;
  /** Ruta por calle del tramo actual (a la partida o al destino). */
  route: LatLng[] | null;
  connected: boolean;
  socket: Socket | null;
  onCancelled: (mode: RefundMode | null, trip: TripDetail) => void;
}

const TITLES = {
  to_pickup: 'Conductor en camino',
  arrived: 'Tu chofer llegó',
  on_board: 'Viaje en curso',
  finished: 'Viaje finalizado',
} as const;

/**
 * Seguimiento en vivo (paso 4): PIN de abordaje hasta que empieza el viaje,
 * mapa con el auto, tiempo y distancia, chofer, vehiculo y patente, y las
 * acciones Chat, SOS / Soporte VIP y Cancelar.
 */
export function LiveTripView({ trip, driverLocation, eta, route, connected, socket, onCancelled }: LiveTripViewProps) {
  const [sheet, setSheet] = useState<'chat' | 'sos' | null>(null);
  const phase = liveTripPhase(trip.status) ?? 'to_pickup';
  const subtitle =
    phase === 'arrived'
      ? 'Te está esperando en el punto de retiro.'
      : eta
        ? formatEta(eta.durationSeconds, eta.distanceMeters)
        : phase === 'on_board'
          ? 'Rumbo a tu destino.'
          : 'Calculando cuánto falta…';

  return (
    <main className="flex h-dvh flex-col bg-obsidian">
      <section className="relative min-h-0 flex-1">
        <TrackingMap
          driver={driverLocation}
          pickup={trip.pickup}
          dropoff={trip.dropoff}
          target={phase === 'on_board' ? 'dropoff' : 'pickup'}
          route={route}
        />
        {showsBoardingPin(trip.status, trip.boardingPin) && trip.boardingPin && (
          <div className="absolute inset-x-4 top-[max(env(safe-area-inset-top),1rem)] rounded-2xl border border-gold/40 bg-obsidian/90 p-4 text-center backdrop-blur">
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-gold">PIN de abordaje</p>
            <p className="mt-1 font-mono text-3xl font-semibold tracking-[0.5em] text-platinum" aria-label={`PIN de abordaje ${trip.boardingPin.split('').join(' ')}`}>
              {trip.boardingPin}
            </p>
            <p className="mt-1 text-xs text-ash">Decíselo al chofer al subir.</p>
          </div>
        )}
        {!connected && (
          <p className="absolute bottom-8 left-1/2 -translate-x-1/2 rounded-full bg-obsidian/90 px-3 py-1 text-xs text-ash">
            Reconectando…
          </p>
        )}
      </section>

      <section className="relative z-10 -mt-6 flex flex-col gap-4 rounded-t-3xl surface-sheet px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1.25rem)]" aria-live="polite">
        <div>
          <h1 className="text-xl font-display font-bold text-platinum">{TITLES[phase]}</h1>
          <p className="mt-1 text-sm text-ash">{subtitle}</p>
        </div>

        {trip.driver && <DriverVehicleRow driver={trip.driver} vehicle={trip.vehicle} />}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setSheet('chat')} className="min-h-12 rounded-full surface-card text-sm font-semibold text-platinum active:bg-field">
            Chat
          </button>
          <button type="button" onClick={() => setSheet('sos')} className="min-h-12 rounded-full border border-danger/60 bg-danger/10 text-sm font-semibold text-danger active:bg-field">
            SOS / Soporte VIP
          </button>
        </div>

        {/* Con el viaje en curso no se ofrece cancelar. */}
        {canPassengerCancel(trip.status) && <CancelTrip trip={trip} onCancelled={onCancelled} variant="link" />}
      </section>

      {sheet === 'chat' && <ChatSheet tripId={trip.id} driverName={trip.driverName} socket={socket} onClose={() => setSheet(null)} />}
      {sheet === 'sos' && <SosSheet tripId={trip.id} onClose={() => setSheet(null)} />}
    </main>
  );
}
