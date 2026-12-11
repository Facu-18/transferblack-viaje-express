'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { ApiRequestError } from '@/lib/api/http';
import { STEP_PATHS, tripPath } from '@/lib/express-flow';
import { createIdempotencyKeys } from '@/lib/rides/idempotency';
import { activeTripIdOf, confirmErrorMessage, confirmNeedsRequote, isSessionError } from '@/lib/rides/ride-errors';
import { confirmRide, getTrip, type FareOption, type PaymentType } from '@/lib/rides/rides-api';
import { preferencesKey, type ExpressTripPreference } from '@/lib/rides/trip-preferences';
import { mustNotRequote } from '@/lib/rides/trip-guard';
import { saveActiveTrip } from '@/lib/trip/trip-storage';

/** Errores tras los cuales el viaje pudo haber quedado confirmado igual: hay que mirarlo antes de seguir. */
function mayHaveGoneThrough(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.isNetwork || error.code === 'INVALID_TRIP_TRANSITION' || error.code === 'PAYMENT_ALREADY_EXISTS')
  );
}

function isPaymentAlreadyCreated(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === 'PAYMENT_ALREADY_EXISTS';
}

/**
 * Confirma el viaje sin cobrar dos veces:
 * - una `Idempotency-Key` por intento (borrador, tarifa y medio de pago), que se
 *   reusa al repetir ese intento;
 * - un solo envio a la vez, aunque se toque dos veces el boton;
 * - si la respuesta se perdio o el backend dice que el borrador ya no esta en
 *   `draft` (o que ya tiene un pago), se consulta el viaje: si ya quedo
 *   confirmado se va a el en lugar de cotizar otro.
 */
export function useConfirmRide(requote: () => void) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // No se sabe si el ultimo envio quedo confirmado: se congela la cotizacion hasta saberlo.
  const [uncertain, setUncertain] = useState(false);
  // Estable durante la vida de la pantalla.
  const [keys] = useState(() => createIdempotencyKeys());
  // Ref y no estado: dos toques seguidos no alcanzan a ver el estado actualizado.
  const inFlightRef = useRef(false);

  /**
   * `redirected`: el viaje ya estaba confirmado y se fue a el. `unknown`: no se
   * pudo mirar, asi que no se recotiza (se reintenta con la misma clave).
   * `continue`: el borrador sigue sin confirmar.
   */
  async function checkTrip(tripId: string, failure: unknown): Promise<'redirected' | 'unknown' | 'continue'> {
    if (!mayHaveGoneThrough(failure)) return 'continue';
    try {
      const trip = await getTrip(tripId);
      // Un pago ya creado sobre el borrador: esperarlo ahi (o cancelarlo), nunca cotizar otro.
      if (mustNotRequote(trip.status) || (trip.status === 'draft' && isPaymentAlreadyCreated(failure))) {
        saveActiveTrip(trip.id);
        router.replace(tripPath(trip.id));
        return 'redirected';
      }
      return 'continue';
    } catch {
      return 'unknown';
    }
  }

  async function confirm(
    tripId: string,
    fare: FareOption,
    payment: PaymentType,
    preferences: readonly ExpressTripPreference[] = [],
  ) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setConfirming(true);
    setError(null);

    try {
      const ride = await confirmRide(
        tripId,
        fare.id,
        payment,
        preferences,
        keys.keyFor(`${tripId}|${fare.id}|${payment}|${preferencesKey(preferences)}`),
      );
      keys.reset();
      // Desde aca el paso 3 no cotiza otro viaje hasta que este termine o se cancele.
      saveActiveTrip(ride.tripId);
      if (ride.checkoutUrl) {
        // Mercado Pago vuelve a /viaje/{tripId}; el viaje sigue en `draft` hasta que se acredita.
        window.location.assign(ride.checkoutUrl);
        return;
      }
      router.replace(tripPath(ride.tripId));
    } catch (failure) {
      if (isSessionError(failure)) {
        router.replace(STEP_PATHS.identity);
        return;
      }
      // Otro viaje expres en curso (otra pestana u otro dispositivo): se va a ese.
      const activeTripId = activeTripIdOf(failure);
      if (activeTripId) {
        saveActiveTrip(activeTripId);
        router.replace(tripPath(activeTripId));
        return;
      }
      const tripCheck = await checkTrip(tripId, failure);
      if (tripCheck === 'redirected') return;
      if (tripCheck === 'unknown') {
        // Puede haber quedado confirmado: se trata como viaje en curso (otra pestana o una
        // recarga lo resuelven) y no se cotiza otro borrador mientras tanto.
        saveActiveTrip(tripId);
        setUncertain(true);
      } else {
        setUncertain(false);
      }

      setError(confirmErrorMessage(failure));
      if (tripCheck === 'continue' && confirmNeedsRequote(failure)) {
        // Borrador nuevo: los intentos anteriores ya no aplican.
        keys.reset();
        requote();
      }
      inFlightRef.current = false;
      setConfirming(false);
    }
  }

  return { confirm, confirming, error, uncertain, clearError: () => setError(null) };
}
