'use client';

import { otpDeliveryProgress } from '@/lib/identity/otp-delivery';

interface OtpDeliveryNoticeProps {
  /** "SMS", "WhatsApp"...: por donde viaja el codigo. */
  channel: string;
  /** Segundos que faltan para poder reenviarlo. */
  remainingSeconds: number;
  totalSeconds: number;
  /** Se esta pidiendo un reenvio. */
  sending: boolean;
}

/**
 * "Tu codigo esta en camino": un sobre que late y una barra que avanza durante
 * la espera del reenvio, para que se note que algo pasa si el SMS tarda. Al
 * llenarse la barra, invita a reenviarlo.
 */
export function OtpDeliveryNotice({ channel, remainingSeconds, totalSeconds, sending }: OtpDeliveryNoticeProps) {
  const waiting = sending || remainingSeconds > 0;
  const percent = Math.round((sending ? 0 : otpDeliveryProgress(remainingSeconds, totalSeconds)) * 100);

  return (
    <div className="flex items-center gap-3 rounded-2xl surface-card px-4 py-3" aria-live="polite">
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center" aria-hidden="true">
        {waiting && <span className="absolute inset-0 rounded-full bg-gold/25 motion-safe:animate-ping" />}
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gold/15 text-gold">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="5" width="18" height="14" rx="2.5" className="stroke-current" strokeWidth="2" />
            <path d="M4 7l8 6 8-6" className="stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {waiting ? (
          <>
            <p className="text-sm text-platinum">
              Tu código está en camino por {channel}
              <span className="motion-safe:animate-pulse">…</span>
            </p>
            <div
              role="progressbar"
              aria-label="Esperando el código"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="relative h-1.5 w-full overflow-hidden rounded-full bg-charcoal"
            >
              <div
                className="h-full rounded-full bg-gold transition-[width] duration-1000 ease-linear"
                style={{ width: `${percent}%` }}
              />
              <div className="search-shimmer absolute inset-0" />
            </div>
            <p className="text-xs text-ash">Suele llegar en unos segundos. Ingresalo apenas lo recibas.</p>
          </>
        ) : (
          <p className="text-sm text-ash">¿No te llegó? Revisá el número o reenvialo.</p>
        )}
      </div>
    </div>
  );
}
