'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

import { ApiRequestError } from '@/lib/api/http';
import { openTripSocket, type DriverLocation } from '@/lib/realtime/trip-socket';
import type { LatLng } from '@/lib/geo/lat-lng';
import { getDriverRoute, getTrip, type DriverRoute, type TripDetail, type TripStatus } from '@/lib/rides/rides-api';
import { straightLineEta, type Eta } from '@/lib/tracking/eta';
import { remainingEta } from '@/lib/tracking/route-geometry';
import { liveTripPhase } from '@/lib/tracking/trip-phase';

export type TripLoadError = 'not_found' | 'session' | 'network';

const TERMINAL: ReadonlySet<TripStatus> = new Set(['completed', 'cancelled']);
// Ruta y tiempo del backend: la app los pide cada 30 s.
const ROUTE_REFRESH_MS = 30_000;

/**
 * Respaldo de REST: el socket avisa los cambios, pero un aviso se puede perder
 * (antes de entrar a la sala, en una reconexion). En `draft` se consulta seguido
 * mientras Mercado Pago acredita.
 */
function pollDelay(status: TripStatus | null, connected: boolean): number | null {
  if (status && TERMINAL.has(status)) return null;
  if (status === 'draft' || status === null) return 4_000;
  return connected ? 15_000 : 8_000;
}

function toLoadError(error: unknown): TripLoadError {
  if (error instanceof ApiRequestError) {
    if (error.status === 401 || error.code === 'SESSION_EXPIRED') return 'session';
    if (error.status === 403 || error.status === 404) return 'not_found';
  }
  return 'network';
}

/** Viaje en vivo: REST como verdad, Socket.IO para enterarse rapido y ubicacion del chofer. */
export function useLiveTrip(tripId: string) {
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [error, setError] = useState<TripLoadError | null>(null);
  const [tick, setTick] = useState(0);
  const [connected, setConnected] = useState(false);
  const [driverLocation, setDriverLocation] = useState<DriverLocation | null>(null);
  const [route, setRoute] = useState<DriverRoute | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const statusRef = useRef<TripStatus | null>(null);
  const connectedRef = useRef(false);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  // REST: cada `tick` relee el detalle y agenda la proxima consulta de respaldo.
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
        const delay = pollDelay(statusRef.current, connectedRef.current);
        if (delay !== null) timer = setTimeout(() => setTick((value) => value + 1), delay);
      });

    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [tripId, tick]);

  // Socket: un aviso de estado o la entrada a la sala relee REST.
  const isTerminal = trip ? TERMINAL.has(trip.status) : false;
  useEffect(() => {
    if (isTerminal) return;
    const tripSocket = openTripSocket(tripId, {
      onJoined: refresh,
      onStatusChanged: refresh,
      onDriverLocation: setDriverLocation,
      onConnectionChange: (value) => {
        connectedRef.current = value;
        setConnected(value);
      },
    });
    setSocketSafe(setSocket, tripSocket.socket);
    return () => {
      tripSocket.close();
      setSocketSafe(setSocket, null);
    };
  }, [tripId, isTerminal, refresh]);

  // Al volver de otra pestana se consulta enseguida.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  // Ruta por calle del backend mientras el chofer viene (a la partida) o el viaje esta en
  // curso (al destino). Se pide de nuevo al cambiar de tramo y cuando llega la primera
  // ubicacion (antes el backend responde DRIVER_LOCATION_UNAVAILABLE), y cada 30 s.
  const phase = trip ? liveTripPhase(trip.status) : null;
  const routePhase = phase === 'to_pickup' || phase === 'on_board' ? phase : null;
  const hasLocation = driverLocation !== null;
  useEffect(() => {
    if (!routePhase) return;
    let cancelled = false;
    const load = () => {
      getDriverRoute(tripId)
        .then((route) => {
          if (cancelled) return;
          setRoute(route.points.length > 1 ? route : null);
        })
        .catch(() => {
          // Sin ruta del backend: queda el respaldo en linea recta.
          if (!cancelled) setRoute(null);
        });
    };
    load();
    const timer = setInterval(load, ROUTE_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [tripId, routePhase, hasLocation]);

  // Lo que falta de la ruta desde el auto da el tiempo, como en la app. El mapa recibe la
  // ruta del tramo entera y la recorta desde el auto animado (asi la linea sale del auto).
  const activeRoute = routePhase && route ? route : null;
  const routePoints: LatLng[] | null = activeRoute?.points ?? null;
  let routeEta: Eta | null = activeRoute
    ? { distanceMeters: activeRoute.distanceMeters, durationSeconds: activeRoute.durationSeconds }
    : null;
  if (activeRoute && driverLocation) {
    routeEta = remainingEta(activeRoute.points, driverLocation, activeRoute);
  }

  const target = phase === 'on_board' ? trip?.dropoff : trip?.pickup;
  const eta: Eta | null = !routePhase
    ? null
    : routeEta ?? (driverLocation && target ? straightLineEta(driverLocation, target) : null);

  return { trip, error, refresh, setTrip, connected, driverLocation, eta, route: routePoints, socket };
}

/** El socket se guarda en estado para que el chat lo use; se setea desde el efecto que lo abre. */
function setSocketSafe(set: (value: Socket | null) => void, value: Socket | null) {
  // Diferido: no es un setState sincronico dentro del efecto.
  queueMicrotask(() => set(value));
}
