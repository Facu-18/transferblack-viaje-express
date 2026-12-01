'use client';

import { useEffect, useRef, useState } from 'react';

import type { LatLng } from '@/lib/geo/lat-lng';
import { DARK_MAP_STYLE } from '@/lib/maps/dark-map-style';
import { loadGoogleMaps } from '@/lib/maps/load-google-maps';
import { decodePolyline } from '@/lib/rides/polyline';

interface RouteMapProps {
  origin: LatLng | null;
  destination: LatLng | null;
  /** `route.polyline` de la cotizacion; sin ella solo se marcan los puntos. */
  polyline: string | null;
}

const GOLD = '#dfbe6a';
const PLATINUM = '#f1f2f6';
const OBSIDIAN = '#0a090c';

function pointIcon(color: string): google.maps.Symbol {
  return {
    path: google.maps.SymbolPath.CIRCLE,
    scale: 8,
    fillColor: color,
    fillOpacity: 1,
    strokeColor: OBSIDIAN,
    strokeWeight: 3,
  };
}

/** Mapa del paso 3: partida, destino y la ruta que calculo el backend. */
export function RouteMap({ origin, destination, polyline }: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then(({ Map }) => {
        if (cancelled || !containerRef.current) return;
        setMap(
          new Map(containerRef.current, {
            center: origin ?? { lat: -31.4201, lng: -64.1888 },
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
    // El mapa se crea una vez; los puntos se actualizan en el efecto de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map) return;
    const overlays: { setMap: (map: google.maps.Map | null) => void }[] = [];
    const path = polyline ? decodePolyline(polyline) : [];

    if (path.length > 1) {
      overlays.push(
        new google.maps.Polyline({ map, path, strokeColor: GOLD, strokeOpacity: 0.95, strokeWeight: 5 }),
      );
    }
    if (origin) overlays.push(new google.maps.Marker({ map, position: origin, icon: pointIcon(GOLD), title: 'Partida' }));
    if (destination) {
      overlays.push(new google.maps.Marker({ map, position: destination, icon: pointIcon(PLATINUM), title: 'Destino' }));
    }

    const bounds = new google.maps.LatLngBounds();
    [...path, ...(origin ? [origin] : []), ...(destination ? [destination] : [])].forEach((point) => bounds.extend(point));
    if (origin && destination) {
      map.fitBounds(bounds, { top: 80, bottom: 40, left: 40, right: 40 });
    } else if (origin) {
      map.panTo(origin);
    }

    return () => overlays.forEach((overlay) => overlay.setMap(null));
  }, [map, origin, destination, polyline]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <div ref={containerRef} className="h-full w-full" aria-label="Mapa con la ruta del viaje" role="img" />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface px-8 text-center text-sm text-ash">
          No pudimos cargar el mapa. Igual podés pedir el viaje.
        </div>
      )}
    </div>
  );
}
