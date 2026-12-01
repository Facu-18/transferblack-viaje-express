'use client';

import { useEffect, useRef, useState } from 'react';

import type { LatLng } from '@/lib/geo/lat-lng';
import { DARK_MAP_STYLE } from '@/lib/maps/dark-map-style';
import { loadGoogleMaps } from '@/lib/maps/load-google-maps';
import type { DriverLocation } from '@/lib/realtime/trip-socket';

interface TrackingMapProps {
  driver: DriverLocation | null;
  pickup: LatLng | null;
  dropoff: LatLng | null;
  /** Hacia donde va el chofer: la partida (viene a buscarte) o el destino (viaje en curso). */
  target: 'pickup' | 'dropoff';
}

const GOLD = '#dfbe6a';
const PLATINUM = '#f1f2f6';
const OBSIDIAN = '#0a090c';

function dot(color: string): google.maps.Symbol {
  return { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: color, fillOpacity: 1, strokeColor: OBSIDIAN, strokeWeight: 3 };
}

function car(heading: number | null): google.maps.Symbol {
  return {
    path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
    scale: 6,
    rotation: heading ?? 0,
    fillColor: GOLD,
    fillOpacity: 1,
    strokeColor: OBSIDIAN,
    strokeWeight: 2,
  };
}

/** Mapa del seguimiento: el auto acercandose (ubicacion por socket), la partida y el destino. */
export function TrackingMap({ driver, pickup, dropoff, target }: TrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const carRef = useRef<google.maps.Marker | null>(null);
  const framedRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then(({ Map }) => {
        if (cancelled || !containerRef.current) return;
        setMap(
          new Map(containerRef.current, {
            center: pickup ?? { lat: -31.4201, lng: -64.1888 },
            zoom: 15,
            disableDefaultUI: true,
            clickableIcons: false,
            gestureHandling: 'greedy',
            keyboardShortcuts: false,
            backgroundColor: OBSIDIAN,
            styles: DARK_MAP_STYLE,
          }),
        );
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // El mapa se crea una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Partida y destino.
  useEffect(() => {
    if (!map) return;
    const markers = [
      ...(pickup ? [new google.maps.Marker({ map, position: pickup, icon: dot(GOLD), title: 'Partida' })] : []),
      ...(dropoff ? [new google.maps.Marker({ map, position: dropoff, icon: dot(PLATINUM), title: 'Destino' })] : []),
    ];
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, pickup, dropoff]);

  // El auto: se mueve el mismo marcador en cada ubicacion.
  useEffect(() => {
    if (!map || !driver) return;
    const position = { lat: driver.lat, lng: driver.lng };
    if (!carRef.current) {
      carRef.current = new google.maps.Marker({ map, position, icon: car(driver.heading), title: 'Tu chofer', zIndex: 10 });
    } else {
      carRef.current.setPosition(position);
      carRef.current.setIcon(car(driver.heading));
    }

    // Encuadra auto y destino una vez por tramo (no en cada ubicacion: dejaria mover el mapa).
    const goal = target === 'pickup' ? pickup : dropoff;
    if (goal && framedRef.current !== target) {
      framedRef.current = target;
      const bounds = new google.maps.LatLngBounds();
      bounds.extend(position);
      bounds.extend(goal);
      map.fitBounds(bounds, { top: 140, bottom: 40, left: 50, right: 50 });
    }
  }, [map, driver, target, pickup, dropoff]);

  useEffect(
    () => () => {
      carRef.current?.setMap(null);
      carRef.current = null;
    },
    [],
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <div ref={containerRef} className="h-full w-full" aria-label="Mapa con tu chofer" role="img" />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface px-8 text-center text-sm text-ash">
          No pudimos cargar el mapa. El seguimiento sigue abajo.
        </div>
      )}
    </div>
  );
}
