'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { ApiRequestError } from '@/lib/api/http';
import { rateTrip } from '@/lib/arrival/receipt';

interface RatingCardProps {
  tripId: string;
  driverFirstName: string | null;
  /** Estrellas que ya dejo (del detalle del viaje): no se vuelve a pedir. */
  existingRating: number | null;
}

/** 1 a 5 estrellas con comentario opcional (`POST /rides/:id/ratings`). */
export function RatingCard({ tripId, driverFirstName, existingRating }: RatingCardProps) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState<number | null>(existingRating);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (sent !== null) {
    return (
      <div className="rounded-2xl bg-field p-4 text-sm text-ash">
        <span className="text-gold">{'★'.repeat(sent)}</span> Gracias por calificar tu viaje.
      </div>
    );
  }

  async function send() {
    setSending(true);
    setError(null);
    try {
      await rateTrip(tripId, stars, comment.trim() || null);
      setSent(stars);
    } catch (failure) {
      // Ya estaba calificado (otra pestaña): se da por hecho.
      if (failure instanceof ApiRequestError && failure.code === 'RATING_ALREADY_EXISTS') {
        setSent(stars);
        return;
      }
      setError('No pudimos enviar tu calificación. Intentá de nuevo.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-field p-4">
      <p className="text-sm font-semibold text-platinum">¿Cómo estuvo tu viaje{driverFirstName ? ` con ${driverFirstName}` : ''}?</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Calificación">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={stars === value}
            aria-label={`${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
            onClick={() => setStars(value)}
            className={`text-3xl leading-none ${value <= stars ? 'text-gold' : 'text-ash'}`}
          >
            ★
          </button>
        ))}
      </div>
      {stars > 0 && (
        <>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Contanos algo más (opcional)"
            aria-label="Comentario"
            className="rounded-xl bg-obsidian px-4 py-3 text-base text-platinum placeholder:text-ash focus:outline-none focus:ring-2 focus:ring-gold"
          />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button onClick={() => void send()} disabled={sending}>
            {sending ? 'Enviando…' : 'Enviar calificación'}
          </Button>
        </>
      )}
    </div>
  );
}
