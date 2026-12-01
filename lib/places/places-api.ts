import { apiRequest } from '@/lib/api/http';
import type { LatLng } from '@/lib/geo/lat-lng';
import { authorizedRequest } from '@/lib/session/express-session';

/**
 * Direcciones de la web expres. Son publicas (el pasajero todavia no se
 * identifico) y Google queda detras del backend: la web no tiene key de
 * Places ni Geocoding. Las tres comparten 20 pedidos por minuto por IP.
 */

interface PlaceDto {
  place_id: string | null;
  address: string;
  lat: number;
  lng: number;
}

interface PlaceDetailsDto extends PlaceDto {
  in_service_area: boolean;
}

interface PlaceSuggestionDto {
  place_id: string;
  primary_text: string;
  secondary_text: string;
  description: string;
}

export interface Place extends LatLng {
  placeId: string | null;
  address: string;
}

export interface SearchedPlace extends Place {
  /** Dentro de la provincia de Cordoba: puede ser punto de retiro. */
  inServiceArea: boolean;
}

export interface PlaceSuggestion {
  placeId: string;
  primaryText: string;
  secondaryText: string;
}

function toPlace(dto: PlaceDto): Place {
  return { placeId: dto.place_id ?? null, address: dto.address, lat: dto.lat, lng: dto.lng };
}

/** Direccion de una coordenada. 422 `OUT_OF_COVERAGE` fuera de la provincia. */
export async function reverseGeocode(point: LatLng, signal?: AbortSignal): Promise<Place> {
  const dto = await apiRequest<PlaceDto>('/express/places/reverse', {
    query: { lat: point.lat, lng: point.lng },
    signal,
  });
  return toPlace(dto);
}

/** Sugerencias para `text` (3 letras o mas), sin coordenadas. */
export async function searchPlaces(
  text: string,
  sessionToken: string,
  near: LatLng | null,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const dtos = await apiRequest<PlaceSuggestionDto[]>('/express/places/autocomplete', {
    query: { text, session_token: sessionToken, lat: near?.lat, lng: near?.lng },
    signal,
  });
  return dtos.map((dto) => ({
    placeId: dto.place_id,
    primaryText: dto.primary_text,
    secondaryText: dto.secondary_text,
  }));
}

/** Coordenadas de una sugerencia; cierra la sesion de busqueda de Google. */
export async function getPlace(placeId: string, sessionToken: string, signal?: AbortSignal): Promise<SearchedPlace> {
  const dto = await apiRequest<PlaceDetailsDto>(`/express/places/details/${encodeURIComponent(placeId)}`, {
    query: { session_token: sessionToken },
    signal,
  });
  return { ...toPlace(dto), inServiceArea: dto.in_service_area };
}

/** Busqueda de direcciones: publica (paso 1) o con la sesion expres (`/places/*`, paso 3). */
export interface PlacesSearcher {
  search: (text: string, sessionToken: string, near: LatLng | null, signal?: AbortSignal) => Promise<PlaceSuggestion[]>;
  details: (placeId: string, sessionToken: string, signal?: AbortSignal) => Promise<SearchedPlace>;
}

export const publicPlacesSearcher: PlacesSearcher = { search: searchPlaces, details: getPlace };

/**
 * Con la sesion expres: `/places/autocomplete` y `/places/details` (60 por
 * minuto por usuario, en lugar de los 20 por IP compartidos de la parte publica).
 * El detalle autenticado no trae `in_service_area`: el destino puede estar
 * fuera de Cordoba y la partida la valida la cotizacion (`OUT_OF_COVERAGE`).
 */
export const sessionPlacesSearcher: PlacesSearcher = {
  async search(text, sessionToken, near, signal) {
    const dtos = await authorizedRequest<PlaceSuggestionDto[]>('/places/autocomplete', {
      query: { text, session_token: sessionToken, lat: near?.lat, lng: near?.lng },
      signal,
    });
    return dtos.map((dto) => ({
      placeId: dto.place_id,
      primaryText: dto.primary_text,
      secondaryText: dto.secondary_text,
    }));
  },
  async details(placeId, sessionToken, signal) {
    const dto = await authorizedRequest<PlaceDto>(`/places/details/${encodeURIComponent(placeId)}`, {
      query: { session_token: sessionToken },
      signal,
    });
    return { ...toPlace(dto), inServiceArea: true };
  },
};

/**
 * UUID v4 para agrupar una busqueda en una sola sesion de Google.
 * `crypto.randomUUID` solo existe en contexto seguro; por HTTP (pruebas en la
 * red local) se arma con `getRandomValues`, que si esta.
 */
export function newSearchSessionToken(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
