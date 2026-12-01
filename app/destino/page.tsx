import type { Metadata } from 'next';

import { DestinationStep } from '@/components/trip/DestinationStep';

export const metadata: Metadata = {
  title: 'Tu viaje — Transfer Black',
};

/** Paso 3: destino, tarifa, pago y confirmación. */
export default function DestinoPage() {
  return <DestinationStep />;
}
