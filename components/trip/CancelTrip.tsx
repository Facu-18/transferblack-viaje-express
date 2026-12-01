'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { formatArs } from '@/lib/rides/money';
import {
  cancelTrip,
  getCancellationPreview,
  type CancellationPreview,
  type RefundMode,
  type TripDetail,
} from '@/lib/rides/rides-api';

/** Que pasa con la plata si se cancela ahora, segun `cancellation-preview`. */
export function previewText(preview: CancellationPreview): string {
  if (!preview.cancellable) return 'Este viaje ya no se puede cancelar.';
  const parts: string[] = [];
  const penalty = Number(preview.penaltyAmount);
  const refund = Number(preview.refundAmount);
  if (penalty > 0) parts.push(`Se cobra una penalidad de ${formatArs(preview.penaltyAmount)}.`);
  if (refund > 0 && preview.refundMode === 'automatic') {
    parts.push(`Te devolvemos ${formatArs(preview.refundAmount)} automáticamente.`);
  } else if (refund > 0 && preview.refundMode === 'claim') {
    parts.push(`El reintegro de ${formatArs(preview.refundAmount)} se gestiona por reclamo.`);
  }
  if (parts.length === 0) parts.push('Cancelar no tiene costo.');
  return parts.join(' ');
}

interface CancelTripProps {
  trip: TripDetail;
  onCancelled: (mode: RefundMode | null, trip: TripDetail) => void;
  label?: string;
  /** Aclaracion extra antes de confirmar (por ejemplo, si ya pago). */
  note?: string;
  variant?: 'button' | 'link';
}

/**
 * Cancelar: primero muestra `cancellation-preview` (penalidad y reintegro) y
 * recien despues de confirmar llama a `POST /rides/:id/cancel`.
 */
export function CancelTrip({ trip, onCancelled, label = 'Cancelar viaje', note, variant = 'button' }: CancelTripProps) {
  const [step, setStep] = useState<'idle' | 'loading' | 'confirm' | 'cancelling'>('idle');
  const [preview, setPreview] = useState<CancellationPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setStep('loading');
    setError(null);
    try {
      setPreview(await getCancellationPreview(trip.id));
    } catch {
      // Sin la vista previa igual se puede cancelar: el backend aplica la politica.
      setPreview(null);
    }
    setStep('confirm');
  }

  async function cancel() {
    setStep('cancelling');
    setError(null);
    try {
      const { refundMode } = await cancelTrip(trip.id);
      onCancelled(refundMode, { ...trip, status: 'cancelled', cancellationReason: 'passenger_cancelled' });
    } catch {
      setError('No pudimos cancelar el viaje. Intentá de nuevo.');
      setStep('confirm');
    }
  }

  if (step === 'idle') {
    return variant === 'link' ? (
      <button type="button" onClick={() => void open()} className="text-sm font-semibold text-danger">
        {label}
      </button>
    ) : (
      <Button variant="secondary" onClick={() => void open()}>
        {label}
      </Button>
    );
  }

  if (step === 'loading') return <Spinner label="Revisando la cancelación…" />;

  const cancellable = preview?.cancellable ?? true;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-charcoal p-4" role="alertdialog" aria-label="Cancelar viaje">
      <p className="text-sm font-semibold text-platinum">¿Seguro que querés cancelar?</p>
      <p className="text-sm text-ash">
        {preview ? previewText(preview) : 'No pudimos calcular el costo de cancelar ahora.'}
        {note ? ` ${note}` : ''}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setStep('idle')} disabled={step === 'cancelling'}>
          Volver
        </Button>
        {cancellable && (
          <Button onClick={() => void cancel()} disabled={step === 'cancelling'}>
            {step === 'cancelling' ? 'Cancelando…' : 'Sí, cancelar'}
          </Button>
        )}
      </div>
    </div>
  );
}
