import type { Metadata } from 'next';

import { IdentityStep } from '@/components/identity/IdentityStep';

export const metadata: Metadata = {
  title: 'Tus datos — Transfer Black',
};

/** Paso 2: identidad del pasajero exprés. */
export default function IdentificacionPage() {
  return <IdentityStep />;
}
