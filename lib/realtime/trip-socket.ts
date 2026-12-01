import { io, type Socket } from 'socket.io-client';

import { apiBaseUrl } from '@/lib/config';
import { getAccessToken, refreshAccessToken } from '@/lib/session/express-session';

/**
 * Socket.IO del viaje con el token expres (va en `auth.token` del handshake).
 *
 * - `ride:join` entra a la sala `ride:<tripId>`: llegan `trip:status_changed`
 *   (solo trae `status`) y `driver:location` (cada ~3 s). REST sigue siendo la
 *   verdad: cada aviso de estado relee `GET /rides/:id`.
 * - Las salas se pierden en cada reconexion: se vuelve a mandar `ride:join` en
 *   cada `connect` (y `chat.join` si el chat esta abierto).
 * - Un aviso emitido antes de entrar a la sala se pierde: por eso se relee al
 *   confirmarse `ride:joined`.
 */

export interface DriverLocation {
  lat: number;
  lng: number;
  heading: number | null;
  timestamp: string | null;
}

export interface TripSocketHandlers {
  /** Entro a la sala del viaje (tambien despues de cada reconexion). */
  onJoined: () => void;
  onStatusChanged: (status: string) => void;
  onDriverLocation: (location: DriverLocation) => void;
  onConnectionChange: (connected: boolean) => void;
}

export interface TripSocket {
  socket: Socket;
  close: () => void;
}

interface DriverLocationPayload {
  latitude?: number;
  longitude?: number;
  lat?: number;
  lng?: number;
  heading?: number;
  timestamp?: string;
}

const TOKEN_ERRORS = new Set(['MISSING_TOKEN', 'INVALID_TOKEN']);

export function openTripSocket(tripId: string, handlers: TripSocketHandlers): TripSocket {
  const socket = io(apiBaseUrl(), {
    transports: ['websocket'],
    // Funcion: cada reconexion lee el token vigente (el access dura 15 minutos).
    auth: (callback) => {
      getAccessToken()
        .then((token) => callback({ token }))
        .catch(() => callback({ token: null }));
    },
  });

  socket.on('connect', () => {
    handlers.onConnectionChange(true);
    socket.emit('ride:join', { rideId: tripId });
  });

  socket.on('ride:joined', (payload: { rideId?: string }) => {
    if (!payload?.rideId || payload.rideId === tripId) handlers.onJoined();
  });

  socket.on('trip:status_changed', (payload: { status?: string }) => {
    if (payload?.status) handlers.onStatusChanged(payload.status);
  });

  socket.on('driver:location', (payload: DriverLocationPayload) => {
    const lat = payload.latitude ?? payload.lat;
    const lng = payload.longitude ?? payload.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number') return;
    handlers.onDriverLocation({ lat, lng, heading: payload.heading ?? null, timestamp: payload.timestamp ?? null });
  });

  socket.on('disconnect', (reason) => {
    handlers.onConnectionChange(false);
    // El servidor corto la conexion: socket.io no reintenta solo en este caso.
    if (reason === 'io server disconnect') socket.connect();
  });

  socket.on('connect_error', (error) => {
    handlers.onConnectionChange(false);
    // Token vencido o ausente: se renueva y se reconecta (el refresh rota, se hace una sola vez a la vez).
    if (TOKEN_ERRORS.has(error.message)) {
      refreshAccessToken()
        .then((token) => {
          if (token) socket.connect();
        })
        .catch(() => undefined);
    }
  });

  return {
    socket,
    close: () => {
      socket.emit('ride:leave', { rideId: tripId });
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
