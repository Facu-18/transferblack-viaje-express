/**
 * PIN de abordaje dentro del panel del viaje (mismo diseño que la app, Figma
 * 12 · Chofer llegó): texto a la izquierda y un casillero por digito a la
 * derecha. Antes flotaba sobre el mapa y tapaba buena parte.
 */
export function BoardingPinCard({ pin }: { pin: string }) {
  return (
    <div
      role="group"
      aria-label={`Tu PIN de abordaje: ${pin.split('').join(' ')}. Dictáselo al chofer antes de subir.`}
      className="flex items-center gap-3 rounded-2xl border border-gold/40 bg-gold/5 px-4 py-3.5"
    >
      <div className="min-w-0 flex-1" aria-hidden="true">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-gold">Tu PIN de abordaje</p>
        <p className="mt-1 text-xs text-ash">Dictáselo al chofer antes de subir.</p>
      </div>
      <div className="flex gap-1.5" aria-hidden="true">
        {pin.split('').map((digit, index) => (
          <span
            // El PIN no cambia de posicion: el indice alcanza como clave.
            key={index}
            className="flex h-11 w-9 items-center justify-center rounded-lg border border-charcoal bg-obsidian font-display text-2xl font-bold text-platinum"
          >
            {digit}
          </span>
        ))}
      </div>
    </div>
  );
}
