'use client';

interface OtpDeliveryNoticeProps {
  /** "SMS" o "WhatsApp": por donde viaja el codigo. */
  channel: string;
}

/**
 * "Codigo enviado" y donde buscarlo. Unica animacion: un halo dorado que late
 * suave detras del icono. La cuenta para reenviar ya la muestra el boton.
 */
export function OtpDeliveryNotice({ channel }: OtpDeliveryNoticeProps) {
  const hint = channel === 'WhatsApp' ? 'Revisá tu WhatsApp.' : 'Revisá tus mensajes de texto.';

  return (
    <div className="flex items-center gap-3 rounded-2xl surface-card px-4 py-3" aria-live="polite">
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-0 rounded-full bg-gold/20 motion-safe:animate-ping [animation-duration:1.8s]" />
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gold/15 text-gold">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path
              d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
              className="stroke-current"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-semibold text-gold">Código enviado</p>
        <p className="text-xs text-ash">{hint}</p>
      </div>
    </div>
  );
}
