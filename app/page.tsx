import { PickupStep } from '@/components/pickup/PickupStep';
import { ActiveTripGate } from '@/components/trip/ActiveTripGate';

/**
 * URL del QR: paso 1, punto de retiro. Si el pasajero cerro la pestana con un
 * viaje en curso y vuelve a escanear o a abrir el link, retoma ese viaje.
 */
export default function Home() {
  return (
    <ActiveTripGate>
      <PickupStep />
    </ActiveTripGate>
  );
}
