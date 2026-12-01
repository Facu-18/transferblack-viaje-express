'use client';

import { useEffect, useRef, useState } from 'react';

import type { LatLng } from '@/lib/geo/lat-lng';
import { distanceMeters } from '@/lib/tracking/eta';
import { bearingDegrees, interpolate } from '@/lib/tracking/route-geometry';

/** Un salto mayor es un error de GPS o una reconexion: se mueve sin animar. */
const MAX_ANIMATED_METERS = 1_000;
/** Por debajo, el GPS oscila con el auto quieto: ni se mueve ni gira. */
const MIN_MOVE_METERS = 2;

/**
 * Lleva el auto de la posicion anterior a la nueva a lo largo de
 * `durationMs` en lugar de saltar, igual que `useAnimatedCoordinate` de la
 * app. Con una duracion igual al intervalo entre ubicaciones (~3 s), el auto se
 * ve moverse sin pausas. Devuelve tambien el rumbo, para girar el icono.
 */
export function useAnimatedPosition(target: LatLng | null, durationMs = 3_000) {
  const [position, setPosition] = useState<LatLng | null>(target);
  const [rotation, setRotation] = useState(0);
  const currentRef = useRef<LatLng | null>(target);

  useEffect(() => {
    if (!target) return;
    const from = currentRef.current;
    const jump = from ? distanceMeters(from, target) : Infinity;

    if (!from || jump > MAX_ANIMATED_METERS) {
      currentRef.current = target;
      // Diferido: no es un setState sincronico dentro del efecto.
      const frame = requestAnimationFrame(() => setPosition(target));
      return () => cancelAnimationFrame(frame);
    }
    if (jump < MIN_MOVE_METERS) return;

    const heading = bearingDegrees(from, target);
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      // Se guarda aunque no termine: la proxima animacion arranca desde aca.
      currentRef.current = interpolate(from, target, progress);
      setPosition(currentRef.current);
      setRotation(heading);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // Solo importa el valor de las coordenadas, no la identidad del objeto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.lat, target?.lng, durationMs]);

  return { position, rotation };
}
