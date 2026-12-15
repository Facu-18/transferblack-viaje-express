'use client';

import { useEffect, useRef, useState } from 'react';

import { useAnimatedPosition } from '@/hooks/useAnimatedPosition';
import { trimRouteAhead } from '@/lib/tracking/route-geometry';
import type { LatLng } from '@/lib/geo/lat-lng';
import { DARK_MAP_STYLE } from '@/lib/maps/dark-map-style';
import { loadGoogleMaps } from '@/lib/maps/load-google-maps';
import type { DriverLocation } from '@/lib/realtime/trip-socket';

interface TrackingMapProps {
  driver: DriverLocation | null;
  pickup: LatLng | null;
  /** Paradas intermedias, en orden. */
  stops: LatLng[];
  dropoff: LatLng | null;
  /** Hacia donde va el chofer: la partida (viene a buscarte) o el destino (viaje en curso). */
  target: 'pickup' | 'dropoff';
  /** Ruta por calle del tramo actual; se dibuja desde el auto hasta el final. */
  route: LatLng[] | null;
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
export function TrackingMap({ driver, pickup, stops, dropoff, target, route }: TrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const carRef = useRef<google.maps.Marker | null>(null);
  const routeLineRef = useRef<google.maps.Polyline | null>(null);
  const framedRef = useRef<string | null>(null);
  // El auto se desliza entre ubicaciones (llegan cada ~3 s) en lugar de saltar.
  const driverTarget = driver ? { lat: driver.lat, lng: driver.lng } : null;
  const { position: carPosition, rotation } = useAnimatedPosition(driverTarget);
  // Un viaje expres no tiene paradas: la ruta no se cruza consigo misma y se recorta desde el principio.
  const drawnRoute = route && carPosition ? trimRouteAhead(route, carPosition).points : route;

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

  // Partida, paradas y destino.
  useEffect(() => {
    if (!map) return;
    const markers = [
      ...(pickup ? [new google.maps.Marker({ map, position: pickup, icon: dot(GOLD), title: 'Partida' })] : []),
      ...stops.map(
        (stop, index) =>
          new google.maps.Marker({
            map,
            position: stop,
            icon: { ...dot(GOLD), scale: 10 },
            label: { text: String(index + 1), color: OBSIDIAN, fontSize: '11px', fontWeight: '700' },
            title: `Parada ${index + 1}`,
          }),
      ),
      ...(dropoff ? [new google.maps.Marker({ map, position: dropoff, icon: dot(PLATINUM), title: 'Destino' })] : []),
    ];
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, pickup, stops, dropoff]);

  // La ruta que falta, por calle: se actualiza la misma linea (no se recrea en cada cuadro).
  useEffect(() => {
    if (!map) return;
    if (!drawnRoute || drawnRoute.length < 2) {
      routeLineRef.current?.setMap(null);
      routeLineRef.current = null;
      return;
    }
    if (!routeLineRef.current) {
      routeLineRef.current = new google.maps.Polyline({ map, path: drawnRoute, strokeColor: GOLD, strokeOpacity: 0.9, strokeWeight: 5 });
    } else {
      routeLineRef.current.setPath(drawnRoute);
    }
  }, [map, drawnRoute]);

  // El auto: el mismo marcador, en la posicion animada y girado hacia donde va.
  useEffect(() => {
    if (!map || !carPosition) return;
    // El rumbo del GPS si viene; si no, el del movimiento.
    const heading = driver?.heading ?? rotation;
    if (!carRef.current) {
      carRef.current = new google.maps.Marker({ map, position: carPosition, icon: car(heading), title: 'Tu chofer', zIndex: 10 });
    } else {
      carRef.current.setPosition(carPosition);
      carRef.current.setIcon(car(heading));
    }
  }, [map, carPosition, rotation, driver?.heading]);

  // Encuadra auto, ruta y destino una vez por tramo (no en cada ubicacion: dejaria mover el mapa).
  const hasCar = carPosition !== null;
  useEffect(() => {
    if (!map || !hasCar || !carRef.current) return;
    const goal = target === 'pickup' ? pickup : dropoff;
    if (!goal || framedRef.current === target) return;
    framedRef.current = target;
    const bounds = new google.maps.LatLngBounds();
    const carAt = carRef.current.getPosition();
    if (carAt) bounds.extend(carAt);
    bounds.extend(goal);
    (route ?? []).forEach((point) => bounds.extend(point));
    map.fitBounds(bounds, { top: 140, bottom: 40, left: 50, right: 50 });
  }, [map, hasCar, target, pickup, dropoff, route]);

  useEffect(
    () => () => {
      carRef.current?.setMap(null);
      carRef.current = null;
      routeLineRef.current?.setMap(null);
      routeLineRef.current = null;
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
