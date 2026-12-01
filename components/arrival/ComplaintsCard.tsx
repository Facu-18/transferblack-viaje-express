'use client';

import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { ApiRequestError } from '@/lib/api/http';
import { sendFeedback, type FeedbackCategory } from '@/lib/arrival/receipt';

const CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: 'complaint', label: 'Reclamo' },
  { value: 'suggestion', label: 'Sugerencia' },
  { value: 'other', label: 'Otro' },
];

interface ComplaintsCardProps {
  tripId: string;
  /** Formulario externo (`complaints_url`). Sin el, se carga aca y va por `POST /rides/:id/feedback`. */
  complaintsUrl: string | null;
}

/** "¿Algo salió mal? Registro de reclamos y sugerencias". */
export function ComplaintsCard({ tripId, complaintsUrl }: ComplaintsCardProps) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>('complaint');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim()) return;
    setState('sending');
    setError(null);
    try {
      await sendFeedback(tripId, category, message.trim());
      setState('sent');
    } catch (failure) {
      setState('idle');
      setError(
        failure instanceof ApiRequestError && failure.code === 'FEEDBACK_LIMIT_EXCEEDED'
          ? 'Ya registraste el máximo de mensajes para este viaje.'
          : 'No pudimos registrar tu mensaje. Intentá de nuevo.',
      );
    }
  }

  const header = (
    <>
      <p className="text-sm font-semibold text-platinum">¿Algo salió mal?</p>
      <p className="text-xs text-ash">Registro de reclamos y sugerencias</p>
    </>
  );

  if (complaintsUrl) {
    return (
      <a href={complaintsUrl} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-2xl border border-charcoal p-4">
        <span>{header}</span>
        <span className="text-sm font-semibold text-gold">Abrir</span>
      </a>
    );
  }

  if (state === 'sent') {
    return <div className="rounded-2xl border border-charcoal p-4 text-sm text-ash">Recibimos tu mensaje. Gracias por avisarnos.</div>;
  }

  return (
    <div className="rounded-2xl border border-charcoal p-4">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <span>{header}</span>
        <span className="text-sm font-semibold text-gold">{open ? 'Cerrar' : 'Escribir'}</span>
      </button>
      {open && (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
          <div className="flex gap-2" role="radiogroup" aria-label="Tipo de mensaje">
            {CATEGORIES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={category === option.value}
                onClick={() => setCategory(option.value)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  category === option.value ? 'border-gold text-gold' : 'border-charcoal text-ash'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={2000}
            rows={4}
            placeholder="Contanos qué pasó"
            aria-label="Mensaje"
            className="rounded-xl bg-field px-4 py-3 text-base text-platinum placeholder:text-ash focus:outline-none focus:ring-2 focus:ring-gold"
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" disabled={!message.trim() || state === 'sending'}>
            {state === 'sending' ? 'Enviando…' : 'Enviar'}
          </Button>
        </form>
      )}
    </div>
  );
}
