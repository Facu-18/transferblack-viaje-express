import type { LatLng } from '@/lib/geo/lat-lng';
import { decodePolyline } from '@/lib/rides/polyline';
import type { Place } from '@/lib/places/places-api';
import type { ExpressTripPreference } from '@/lib/rides/trip-preferences';
import { vehicleImageUrl } from '@/lib/rides/vehicle-image';
import { authorizedRequest } from '@/lib/session/express-session';

/** Viajes de la web expres, siempre con la sesion expres (el backend marca `source=express_qr`). */

const MAX_ADDRESS_LENGTH = 500;

/** Paradas intermedias que acepta el backend (`MAX_INTERMEDIATE_STOPS`), igual que la app. */
export const MAX_STOPS = 2;

interface RoutePointDto {
  address_text: string;
  place_id: string;
  latitude: number;
  longitude: number;
}

interface RideQuoteRouteDto {
  distance_km: number;
  duration_minutes: number;
  polyline: string;
}

export type TollsStatus = 'none' | 'known' | 'unknown';

/** Desglose de la tarifa, tal como lo manda el backend. `total` ya incluye el peaje. */
export interface FareBreakdown {
  base: string;
  distance: string;
  time: string;
  discount: string;
  fees: string;
  /** Ausente en un backend anterior. */
  tolls?: string;
  total: string;
}

export interface RideQuoteDto {
  draft: { id: string; status: string; expires_at: string };
  /** La ruta mas rapida (la de Prioridad). */
  route: RideQuoteRouteDto;
  quotes: {
    id: string;
    service_type: { code: string; name: string };
    /** Ruta de esta tarifa (Estandar va por la de menos km). Ausente en un backend anterior. */
    route?: RideQuoteRouteDto;
    pricing: {
      total_amount: string;
      /** Peaje de la ruta de esta tarifa; ya incluido en `total_amount`. Ausente en un backend anterior. */
      tolls_amount?: string;
      /** `unknown`: la ruta pasa por un peaje sin precio conocido, que no esta en el total. */
      tolls_status?: TollsStatus;
    };
    currency: string;
    expires_at: string;
    total_with_debt: string;
  }[];
}

export interface FareOption {
  /** `fare_quote_id`: cambia en cada cotizacion. */
  id: string;
  /** Estable entre cotizaciones: con esto se recuerda la eleccion. */
  serviceCode: string;
  serviceName: string;
  totalAmount: string;
  /** Peaje de la ruta de esta tarifa, ya incluido en `totalAmount`: nunca se suma. */
  tollsAmount: string;
  tollsStatus: TollsStatus;
  /** Ruta de esta tarifa: cada una muestra en cuanto llega y el mapa dibuja la elegida. */
  distanceKm: number;
  durationMinutes: number;
  polyline: string;
}

export interface RideQuote {
  tripId: string;
  expiresAt: string;
  distanceKm: number;
  durationMinutes: number;
  polyline: string;
  fares: FareOption[];
}

/**
 * `place_id` es obligatorio en la cotizacion, pero una direccion detectada por
 * GPS puede no tenerlo: se mandan las coordenadas, igual que la app.
 */
export function toRoutePoint(place: Place): RoutePointDto {
  return {
    address_text: place.address.trim().slice(0, MAX_ADDRESS_LENGTH),
    place_id: place.placeId ?? `coords:${place.lat.toFixed(6)},${place.lng.toFixed(6)}`,
    latitude: place.lat,
    longitude: place.lng,
  };
}

/** Cuerpo de `POST /rides/quote`. Sin paradas no se manda `stops`, como antes. */
export function buildQuoteBody(origin: Place, stops: Place[], destination: Place) {
  return {
    origin: toRoutePoint(origin),
    ...(stops.length > 0 ? { stops: stops.slice(0, MAX_STOPS).map(toRoutePoint) } : {}),
    destination: toRoutePoint(destination),
  };
}

/** Crea el borrador del viaje con sus tarifas. 422 `OUT_OF_COVERAGE` si la partida esta fuera de Cordoba. */
export async function quoteRide(
  origin: Place,
  stops: Place[],
  destination: Place,
  signal?: AbortSignal,
): Promise<RideQuote> {
  const dto = await authorizedRequest<RideQuoteDto>('/rides/quote', {
    method: 'POST',
    body: buildQuoteBody(origin, stops, destination),
    signal,
  });
  return toRideQuote(dto);
}

/** Respuesta de `POST /rides/quote` a lo que usa la web. */
export function toRideQuote(dto: RideQuoteDto): RideQuote {
  return {
    tripId: dto.draft.id,
    expiresAt: dto.draft.expires_at,
    distanceKm: dto.route.distance_km,
    durationMinutes: dto.route.duration_minutes,
    polyline: dto.route.polyline,
    fares: dto.quotes.map((quote) => {
      const route = quote.route ?? dto.route;
      return {
        id: quote.id,
        serviceCode: quote.service_type.code,
        serviceName: quote.service_type.name,
        totalAmount: quote.total_with_debt || quote.pricing.total_amount,
        tollsAmount: quote.pricing.tolls_amount ?? '0',
        tollsStatus: quote.pricing.tolls_status ?? 'none',
        distanceKm: route.distance_km,
        durationMinutes: route.duration_minutes,
        polyline: route.polyline,
      };
    }),
  };
}

/** `account_money` es Mercado Pago; un viaje expres solo acepta esto o efectivo. */
export type PaymentType = 'account_money' | 'cash';

export interface ConfirmedRide {
  tripId: string;
  status: string;
  /** `init_point` de Mercado Pago; `null` en efectivo. */
  checkoutUrl: string | null;
}

/**
 * Confirma el borrador. `idempotencyKey` es una por intento de confirmacion:
 * si se reintenta el mismo intento (por ejemplo tras un corte de red) va la
 * misma, para que el backend no cree un segundo pago.
 */
/**
 * Cuerpo de `POST /rides/:id/confirm`. Sin preferencias elegidas no se manda
 * `preferences` (el pedido queda igual que antes); con alguna, el viaje usa esa lista.
 */
export function confirmRideBody(
  fareQuoteId: string,
  payment: PaymentType,
  preferences: readonly ExpressTripPreference[],
) {
  return {
    fare_quote_id: fareQuoteId,
    payment: { type: payment },
    ...(preferences.length > 0 ? { preferences: [...preferences] } : {}),
  };
}

export async function confirmRide(
  tripId: string,
  fareQuoteId: string,
  payment: PaymentType,
  preferences: readonly ExpressTripPreference[],
  idempotencyKey: string,
): Promise<ConfirmedRide> {
  const dto = await authorizedRequest<{
    trip: { id: string; status: string };
    payment: { checkout_url: string | null } | null;
  }>(`/rides/${encodeURIComponent(tripId)}/confirm`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: confirmRideBody(fareQuoteId, payment, preferences),
  });
  return { tripId: dto.trip.id, status: dto.trip.status, checkoutUrl: dto.payment?.checkout_url ?? null };
}

export type TripStatus =
  | 'draft'
  | 'scheduled'
  | 'searching'
  | 'assigned'
  | 'driver_arriving'
  | 'driver_arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

interface TripPointDto {
  address: string;
  latitude: number;
  longitude: number;
}

interface TripDetailDto {
  id: string;
  status: TripStatus;
  payment_method: string | null;
  payment_status: string | null;
  estimated_fare: string | null;
  cancellation_reason_code: string | null;
  boarding_pin?: string | null;
  final_fare?: string | null;
  finished_at?: string | null;
  rating?: { rating: number; created_at: string } | null;
  fare_breakdown?: FareBreakdown | null;
  service_type?: { name: string } | null;
  complaints_url?: string | null;
  pickup: TripPointDto | null;
  /** Paradas intermedias en orden; ausente con un backend viejo. */
  stops?: TripPointDto[] | null;
  dropoff: TripPointDto | null;
  driver: {
    first_name: string | null;
    last_initial: string | null;
    avatar_url?: string | null;
    rating_average?: number | null;
    rating_count?: number | null;
  } | null;
  vehicle: {
    plate: string | null;
    brand: string | null;
    model: string | null;
    color: string | null;
    imageUrl?: string | null;
    image_url?: string | null;
  } | null;
}

export interface TripDriver {
  /** "Lucía P." */
  name: string;
  avatarUrl: string | null;
  ratingAverage: number | null;
  /** Cantidad de calificaciones (el backend no expone la cantidad de viajes). */
  ratingCount: number;
}

export interface TripVehicle {
  /** "Volkswagen Vento" */
  model: string | null;
  color: string | null;
  plate: string | null;
  /** Foto del vehiculo (URL http(s)); `null` si no hay. */
  imageUrl: string | null;
}

export interface TripDetail {
  id: string;
  status: TripStatus;
  paymentMethod: string | null;
  paymentStatus: string | null;
  estimatedFare: string | null;
  cancellationReason: string | null;
  /** PIN que el pasajero le dice al chofer al subir; un viaje expres siempre lo tiene. */
  boardingPin: string | null;
  /** Lo que se liquido al completar el viaje (puede diferir de la estimada). */
  finalFare: string | null;
  finishedAt: string | null;
  /** Estrellas que dejo el pasajero; `null` mientras no califico. */
  rating: number | null;
  fareBreakdown: FareBreakdown | null;
  serviceName: string | null;
  /** Formulario de "Registro de reclamos y sugerencias" (`COMPLAINTS_URL`); `null` si no hay. */
  complaintsUrl: string | null;
  pickup: (LatLng & { address: string }) | null;
  /** Paradas intermedias en orden; vacio si el viaje es directo. */
  stops: (LatLng & { address: string })[];
  dropoff: (LatLng & { address: string }) | null;
  driver: TripDriver | null;
  vehicle: TripVehicle | null;
  /** Resumen de una linea: "Lucía P." */
  driverName: string | null;
  /** Resumen de una linea: "Volkswagen Vento · gris · AD222BB" */
  vehicleSummary: string | null;
}

function toPoint(dto: TripPointDto | null) {
  return dto ? { address: dto.address, lat: dto.latitude, lng: dto.longitude } : null;
}

export async function getTrip(tripId: string, signal?: AbortSignal): Promise<TripDetail> {
  const dto = await authorizedRequest<TripDetailDto>(`/rides/${encodeURIComponent(tripId)}`, { signal });
  const driver: TripDriver | null = dto.driver
    ? {
        name: [dto.driver.first_name, dto.driver.last_initial ? `${dto.driver.last_initial}.` : null]
          .filter(Boolean)
          .join(' '),
        avatarUrl: dto.driver.avatar_url ?? null,
        ratingAverage: dto.driver.rating_average ?? null,
        ratingCount: dto.driver.rating_count ?? 0,
      }
    : null;
  const vehicle: TripVehicle | null = dto.vehicle
    ? {
        model: [dto.vehicle.brand, dto.vehicle.model].filter(Boolean).join(' ') || null,
        color: dto.vehicle.color,
        plate: dto.vehicle.plate,
        imageUrl: vehicleImageUrl(dto.vehicle),
      }
    : null;
  const vehicleSummary = vehicle ? [vehicle.model, vehicle.color, vehicle.plate].filter(Boolean).join(' · ') : '';
  return {
    id: dto.id,
    status: dto.status,
    paymentMethod: dto.payment_method,
    paymentStatus: dto.payment_status,
    estimatedFare: dto.estimated_fare,
    cancellationReason: dto.cancellation_reason_code,
    boardingPin: dto.boarding_pin ?? null,
    finalFare: dto.final_fare ?? null,
    finishedAt: dto.finished_at ?? null,
    rating: dto.rating?.rating ?? null,
    fareBreakdown: dto.fare_breakdown ?? null,
    serviceName: dto.service_type?.name ?? null,
    complaintsUrl: dto.complaints_url ?? null,
    pickup: toPoint(dto.pickup),
    stops: (dto.stops ?? []).map((stop) => toPoint(stop)).filter((stop) => stop !== null),
    dropoff: toPoint(dto.dropoff),
    driver,
    vehicle,
    driverName: driver?.name || null,
    vehicleSummary: vehicleSummary || null,
  };
}

export interface DriverRoute {
  phase: 'to_pickup' | 'to_destination';
  distanceMeters: number;
  durationSeconds: number;
  /** Puntos de la ruta por calle (de `polyline`, o de `geometry` si no viene). */
  points: LatLng[];
}

/** GeoJSON `MultiLineString` (`[lng, lat]`) a una sola lista de puntos. */
function geometryPoints(geometry: { coordinates?: number[][][] } | null | undefined): LatLng[] {
  return (geometry?.coordinates ?? []).flat().map(([lng, lat]) => ({ lat: lat!, lng: lng! }));
}

/**
 * Ruta del chofer con distancia y tiempo calculados por el backend. 409
 * `TRIP_NOT_TRACKABLE` o 404 `DRIVER_LOCATION_UNAVAILABLE` si todavia no hay.
 */
export async function getDriverRoute(tripId: string, signal?: AbortSignal): Promise<DriverRoute> {
  const dto = await authorizedRequest<{
    phase: 'to_pickup' | 'to_destination';
    distance_meters: number;
    duration_seconds: number;
    polyline: string | null;
    geometry?: { coordinates?: number[][][] } | null;
  }>(`/rides/${encodeURIComponent(tripId)}/driver-route`, { signal });
  const fromPolyline = dto.polyline ? decodePolyline(dto.polyline) : [];
  return {
    phase: dto.phase,
    distanceMeters: dto.distance_meters,
    durationSeconds: dto.duration_seconds,
    points: fromPolyline.length > 1 ? fromPolyline : geometryPoints(dto.geometry),
  };
}

export interface CancellationPreview {
  cancellable: boolean;
  penaltyAmount: string;
  refundAmount: string;
  refundMode: RefundMode;
}

/** Lo que pasaria al cancelar ahora (penalidad y reintegro), sin cancelar. */
export async function getCancellationPreview(tripId: string): Promise<CancellationPreview> {
  const dto = await authorizedRequest<{
    cancellable: boolean;
    penalty_amount: string;
    refund_amount: string;
    refund_mode: RefundMode;
  }>(`/rides/${encodeURIComponent(tripId)}/cancellation-preview`);
  return {
    cancellable: dto.cancellable,
    penaltyAmount: dto.penalty_amount,
    refundAmount: dto.refund_amount,
    refundMode: dto.refund_mode,
  };
}

/** Alerta SOS. La ubicacion va solo si el navegador la dio. Repetir el mismo `clientEventId` no duplica. */
export async function sendSos(
  tripId: string,
  clientEventId: string,
  location: { lat: number; lng: number; accuracyMeters: number } | null,
): Promise<void> {
  await authorizedRequest(`/rides/${encodeURIComponent(tripId)}/sos`, {
    method: 'POST',
    body: {
      clientEventId,
      clientTimestamp: new Date().toISOString(),
      ...(location ? { lat: location.lat, lng: location.lng, accuracyMeters: Math.round(location.accuracyMeters) } : {}),
    },
  });
}

export type RefundMode = 'automatic' | 'claim' | 'none';

/** Cancela el viaje (sin penalidad mientras se busca chofer). */
export async function cancelTrip(tripId: string): Promise<{ refundMode: RefundMode | null }> {
  const dto = await authorizedRequest<{ cancellation: { refund_mode: RefundMode } | null }>(
    `/rides/${encodeURIComponent(tripId)}/cancel`,
    { method: 'POST', body: { reason_code: 'passenger_cancelled' } },
  );
  return { refundMode: dto.cancellation?.refund_mode ?? null };
}
