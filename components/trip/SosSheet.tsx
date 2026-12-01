'use client';

import { useState } from 'react';

import { supportLines } from '@/lib/config';
import { getCurrentPosition, readPermissionState } from '@/lib/geo/geolocation';
import { newSearchSessionToken } from '@/lib/places/places-api';
import { sendSos } from '@/lib/rides/rides-api';

interface SosSheetProps {
  tripId: string;
  onClose: () => void;
}

/** Ubicacion del navegador solo si el permiso ya esta dado: en una emergencia no se abre un dialogo. */
async function locationIfAllowed() {
  try {
    if ((await readPermissionState()) !== 'granted') return null;
    const position = await getCurrentPosition();
    return { lat: position.lat, lng: position.lng, accuracyMeters: position.accuracyMeters };
  } catch {
    return null;
  }
}

/**
 * SOS / Soporte VIP: confirmacion previa, despues `POST /rides/:id/sos` con la
 * ubicacion del navegador si fue permitida, y el contacto de soporte.
 */
export function SosSheet({ tripId, onClose }: SosSheetProps) {
  const [step, setStep] = useState<'confirm' | 'sending' | 'sent' | 'failed'>('confirm');
  // Un id por alerta: reintentar no crea otra.
  const [clientEventId] = useState(() => newSearchSessionToken());
  const lines = supportLines();

  async function send() {
    setStep('sending');
    try {
      await sendSos(tripId, clientEventId, await locationIfAllowed());
      setStep('sent');
    } catch {
      setStep('failed');
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-obsidian/70" role="dialog" aria-modal="true" aria-label="SOS y soporte">
      <div className="flex w-full flex-col gap-4 rounded-t-3xl border-t border-charcoal bg-surface px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        {step === 'sent' ? (
          <>
            <h2 className="text-xl font-semibold text-platinum">Alerta enviada</h2>
            <p className="text-sm text-ash">La central de Transfer Black ya recibió tu alerta. Si estás en peligro, llamá al 911.</p>
          </>
        ) : (
          <>
            <h2 className="text-xl font-semibold text-platinum">¿Enviar una alerta SOS?</h2>
            <p className="text-sm text-ash">
              Avisamos a la central de Transfer Black{step === 'confirm' ? ', con tu ubicación si la compartiste' : ''}. Si estás en
              peligro, llamá al 911.
            </p>
            {step === 'failed' && (
              <p role="alert" className="text-sm text-danger">
                No pudimos enviar la alerta. Reintentá o escribinos por WhatsApp.
              </p>
            )}
            <button
              type="button"
              onClick={() => void send()}
              disabled={step === 'sending'}
              className="flex h-14 w-full items-center justify-center rounded-2xl bg-danger px-6 text-base font-semibold text-obsidian active:opacity-80 disabled:opacity-40"
            >
              {step === 'sending' ? 'Enviando…' : step === 'failed' ? 'Reintentar alerta' : 'Enviar alerta SOS'}
            </button>
          </>
        )}

        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">Soporte VIP</p>
          {lines.map((line) => (
            <a
              key={line.whatsapp}
              href={`https://wa.me/${line.whatsapp}?text=${encodeURIComponent(`Hola, necesito ayuda con mi viaje ${tripId}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 items-center justify-between rounded-xl border border-charcoal px-4 text-sm text-platinum"
            >
              <span>WhatsApp · {line.label}</span>
              <span className="text-gold">Escribir</span>
            </a>
          ))}
          <a href="tel:911" className="flex h-12 items-center justify-between rounded-xl border border-charcoal px-4 text-sm text-platinum">
            <span>Emergencias</span>
            <span className="text-danger">Llamar al 911</span>
          </a>
        </div>

        <button type="button" onClick={onClose} className="text-sm font-semibold text-ash">
          Cerrar
        </button>
      </div>
    </div>
  );
}
