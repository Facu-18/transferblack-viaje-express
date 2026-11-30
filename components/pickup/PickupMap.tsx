'use client';

import { useEffect, useRef, useState } from 'react';

import type { LatLng } from '@/lib/geo/lat-lng';
import { DARK_MAP_STYLE } from '@/lib/maps/dark-map-style';
import { loadGoogleMaps } from '@/lib/maps/load-google-maps';

interface PickupMapProps {
  /** Centro pedido desde afuera (GPS o busqueda). Moverlo no dispara `onPinMoved`. */
  center: LatLng;
  /** El pasajero arrastro el mapa: el pin quedo sobre otro punto. */
  onPinMoved: (point: LatLng) => void;
}

// ~1 m: por debajo, el centro del mapa es el mismo punto (redondeo de Google).
const SAME_POINT_DEGREES = 0.00001;

function samePoint(a: LatLng, b: LatLng): boolean {
  return Math.abs(a.lat - b.lat) < SAME_POINT_DEGREES && Math.abs(a.lng - b.lng) < SAME_POINT_DEGREES;
}

/**
 * Mapa con el pin fijo en el centro, como en la app: el pasajero mueve el
 * mapa debajo del pin. Cuando el mapa se detiene en otro punto, avisa.
 */
export function PickupMap({ center, onPinMoved }: PickupMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const lastCenterRef = useRef<LatLng>(center);
  const onPinMovedRef = useRef(onPinMoved);
  const [failed, setFailed] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    onPinMovedRef.current = onPinMoved;
  }, [onPinMoved]);

  useEffect(() => {
    let cancelled = false;
    const listeners: google.maps.MapsEventListener[] = [];

    loadGoogleMaps()
      .then(({ Map }) => {
        if (cancelled || !containerRef.current) return;
        const map = new Map(containerRef.current, {
          center: lastCenterRef.current,
          zoom: 17,
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: 'greedy',
          keyboardShortcuts: false,
          backgroundColor: '#0a090c',
          styles: DARK_MAP_STYLE,
        });
        listeners.push(
          map.addListener('dragstart', () => setDragging(true)),
          // `idle` tambien llega tras un pellizco de zoom, que mueve el centro.
          map.addListener('idle', () => {
            setDragging(false);
            const current = map.getCenter();
            if (!current) return;
            const point = { lat: current.lat(), lng: current.lng() };
            if (samePoint(point, lastCenterRef.current)) return;
            lastCenterRef.current = point;
            onPinMovedRef.current(point);
          }),
        );
        mapRef.current = map;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      listeners.forEach((listener) => listener.remove());
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const target = { lat: center.lat, lng: center.lng };
    if (samePoint(target, lastCenterRef.current)) return;
    lastCenterRef.current = target;
    mapRef.current?.panTo(target);
  }, [center.lat, center.lng]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <div ref={containerRef} className="h-full w-full" aria-label="Mapa del punto de retiro" role="application" />

      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-surface px-8 text-center text-sm text-ash">
          No pudimos cargar el mapa. Igual podés buscar la dirección de partida.
        </div>
      ) : (
        <div
          className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full transition-transform duration-150 ${
            dragging ? '-mt-3' : ''
          }`}
          aria-hidden="true"
        >
          <svg width="40" height="52" viewBox="0 0 40 52" className="drop-shadow-lg">
            <path
              d="M20 0C9 0 0 8.8 0 19.7 0 34.5 20 52 20 52s20-17.5 20-32.3C40 8.8 31 0 20 0Z"
              className="fill-gold"
            />
            <circle cx="20" cy="19.5" r="7" className="fill-obsidian" />
          </svg>
        </div>
      )}
    </div>
  );
}
