import type { LatLng } from '@/lib/geo/lat-lng';
import type { Place } from '@/lib/places/places-api';
import { authorizedRequest } from '@/lib/session/express-session';

/** Viajes de la web expres, siempre con la sesion expres (el backend marca `source=express_qr`). */

const MAX_ADDRESS_LENGTH = 500;

interface RoutePointDto {
  address_text: string;
  place_id: string;
  latitude: number;
  longitude: number;
}

interface RideQuoteDto {
  draft: { id: string; status: string; expires_at: string };
  route: { distance_km: number; duration_minutes: number; polyline: string };
  quotes: {
    id: string;
    service_type: { code: string; name: string };
    pricing: { total_amount: string };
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

/** Crea el borrador del viaje con sus tarifas. 422 `OUT_OF_COVERAGE` si la partida esta fuera de Cordoba. */
export async function quoteRide(origin: Place, destination: Place, signal?: AbortSignal): Promise<RideQuote> {
  const dto = await authorizedRequest<RideQuoteDto>('/rides/quote', {
    method: 'POST',
    body: { origin: toRoutePoint(origin), destination: toRoutePoint(destination) },
    signal,
  });
  return {
    tripId: dto.draft.id,
    expiresAt: dto.draft.expires_at,
    distanceKm: dto.route.distance_km,
    durationMinutes: dto.route.duration_minutes,
    polyline: dto.route.polyline,
    fares: dto.quotes.map((quote) => ({
      id: quote.id,
      serviceCode: quote.service_type.code,
      serviceName: quote.service_type.name,
      totalAmount: quote.total_with_debt || quote.pricing.total_amount,
    })),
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
export async function confirmRide(
  tripId: string,
  fareQuoteId: string,
  payment: PaymentType,
  idempotencyKey: string,
): Promise<ConfirmedRide> {
  const dto = await authorizedRequest<{
    trip: { id: string; status: string };
    payment: { checkout_url: string | null } | null;
  }>(`/rides/${encodeURIComponent(tripId)}/confirm`, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: { fare_quote_id: fareQuoteId, payment: { type: payment } },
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
  pickup: TripPointDto | null;
  dropoff: TripPointDto | null;
  driver: { first_name: string | null; last_initial: string | null } | null;
  vehicle: { plate: string | null; brand: string | null; model: string | null; color: string | null } | null;
}

export interface TripDetail {
  id: string;
  status: TripStatus;
  paymentMethod: string | null;
  paymentStatus: string | null;
  estimatedFare: string | null;
  cancellationReason: string | null;
  pickup: (LatLng & { address: string }) | null;
  dropoff: (LatLng & { address: string }) | null;
  driverName: string | null;
  vehicle: string | null;
}

function toPoint(dto: TripPointDto | null) {
  return dto ? { address: dto.address, lat: dto.latitude, lng: dto.longitude } : null;
}

export async function getTrip(tripId: string, signal?: AbortSignal): Promise<TripDetail> {
  const dto = await authorizedRequest<TripDetailDto>(`/rides/${encodeURIComponent(tripId)}`, { signal });
  const vehicle = dto.vehicle
    ? [dto.vehicle.brand, dto.vehicle.model, dto.vehicle.color, dto.vehicle.plate].filter(Boolean).join(' · ')
    : null;
  return {
    id: dto.id,
    status: dto.status,
    paymentMethod: dto.payment_method,
    paymentStatus: dto.payment_status,
    estimatedFare: dto.estimated_fare,
    cancellationReason: dto.cancellation_reason_code,
    pickup: toPoint(dto.pickup),
    dropoff: toPoint(dto.dropoff),
    driverName: dto.driver
      ? [dto.driver.first_name, dto.driver.last_initial ? `${dto.driver.last_initial}.` : null].filter(Boolean).join(' ')
      : null,
    vehicle: vehicle || null,
  };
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
