'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiRequestError, isAbortError } from '@/lib/api/http';
import { GeolocationFailure, getCurrentPosition, isLowAccuracy, readPermissionState } from '@/lib/geo/geolocation';
import { CORDOBA_CENTER, type LatLng } from '@/lib/geo/lat-lng';
import { reverseGeocode, type Place, type SearchedPlace } from '@/lib/places/places-api';

export type PickupSource = 'gps' | 'pin' | 'search';

export type PickupState =
  /** Leyendo el permiso sin pedirlo todavia. */
  | { status: 'checking' }
  /** Hay que pedir el permiso: se explica para que antes del dialogo del navegador. */
  | { status: 'explain' }
  | { status: 'locating' }
  | { status: 'resolving' }
  | { status: 'ready'; pickup: Place; source: PickupSource; lowAccuracy: boolean }
  /** Sin ubicacion del navegador: se busca la direccion a mano o se mueve el pin. */
  | { status: 'no_location'; reason: 'denied' | 'unavailable' | 'unsupported' }
  | { status: 'out_of_coverage' }
  | { status: 'error'; kind: 'network' | 'rate_limited'; retryAfterSeconds: number | null };

type RetryAction =
  | { kind: 'locate' }
  | { kind: 'resolve'; point: LatLng; source: PickupSource; lowAccuracy: boolean };

function toErrorState(error: unknown): PickupState {
  if (error instanceof ApiRequestError) {
    if (error.code === 'OUT_OF_COVERAGE') {
      return { status: 'out_of_coverage' };
    }
    if (error.code === 'RATE_LIMIT_EXCEEDED') {
      return { status: 'error', kind: 'rate_limited', retryAfterSeconds: error.retryAfterSeconds };
    }
  }
  return { status: 'error', kind: 'network', retryAfterSeconds: null };
}

/**
 * Punto de retiro del paso 1: ubicacion del navegador, direccion por el
 * backend, ajuste del pin y busqueda manual. Solo vale la ultima accion: si el
 * pasajero mueve el pin mientras llega el GPS o una direccion, se descarta lo
 * viejo.
 */
export function usePickupLocation() {
  const [state, setState] = useState<PickupState>({ status: 'checking' });
  const [mapCenter, setMapCenter] = useState<LatLng>(CORDOBA_CENTER);
  const sequenceRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  // Lo ultimo que fallo, para el boton "Reintentar".
  const retryRef = useRef<RetryAction | null>(null);

  /** Invalida lo que estaba en curso y devuelve el numero de la accion nueva. */
  const nextSequence = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    sequenceRef.current += 1;
    return sequenceRef.current;
  }, []);

  const resolvePoint = useCallback(
    async (point: LatLng, source: PickupSource, lowAccuracy: boolean) => {
      const sequence = nextSequence();
      const controller = new AbortController();
      abortRef.current = controller;
      retryRef.current = { kind: 'resolve', point, source, lowAccuracy };
      setState({ status: 'resolving' });

      try {
        const place = await reverseGeocode(point, controller.signal);
        if (sequence !== sequenceRef.current) return;
        // Vale el punto del pin, no el que Google asocia a la direccion.
        setState({ status: 'ready', pickup: { ...place, lat: point.lat, lng: point.lng }, source, lowAccuracy });
      } catch (error) {
        if (sequence !== sequenceRef.current || isAbortError(error)) return;
        setState(toErrorState(error));
      }
    },
    [nextSequence],
  );

  const locate = useCallback(async () => {
    const sequence = nextSequence();
    retryRef.current = { kind: 'locate' };
    setState({ status: 'locating' });

    try {
      const position = await getCurrentPosition();
      if (sequence !== sequenceRef.current) return;
      const point = { lat: position.lat, lng: position.lng };
      setMapCenter(point);
      await resolvePoint(point, 'gps', isLowAccuracy(position));
    } catch (error) {
      if (sequence !== sequenceRef.current) return;
      if (error instanceof GeolocationFailure) {
        setState({ status: 'no_location', reason: error.kind === 'timeout' ? 'unavailable' : error.kind });
        return;
      }
      throw error;
    }
  }, [nextSequence, resolvePoint]);

  const movePin = useCallback(
    (point: LatLng) => {
      setMapCenter(point);
      void resolvePoint(point, 'pin', false);
    },
    [resolvePoint],
  );

  const selectPlace = useCallback(
    (place: SearchedPlace) => {
      nextSequence();
      retryRef.current = null;
      setMapCenter({ lat: place.lat, lng: place.lng });
      setState(
        place.inServiceArea
          ? {
              status: 'ready',
              pickup: { placeId: place.placeId, address: place.address, lat: place.lat, lng: place.lng },
              source: 'search',
              lowAccuracy: false,
            }
          : { status: 'out_of_coverage' },
      );
    },
    [nextSequence],
  );

  const retry = useCallback(() => {
    const action = retryRef.current;
    if (action?.kind === 'locate') {
      void locate();
    } else if (action?.kind === 'resolve') {
      void resolvePoint(action.point, action.source, action.lowAccuracy);
    }
  }, [locate, resolvePoint]);

  // Al abrir: si el permiso ya esta dado se ubica directo; si no, primero se
  // explica para que se usa y el pasajero decide.
  useEffect(() => {
    let cancelled = false;
    void readPermissionState().then((permission) => {
      if (cancelled) return;
      if (permission === 'granted') {
        void locate();
      } else if (permission === 'denied') {
        setState({ status: 'no_location', reason: 'denied' });
      } else {
        setState({ status: 'explain' });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [locate]);

  useEffect(() => () => abortRef.current?.abort(), []);

  return { state, mapCenter, locate, movePin, selectPlace, retry };
}
