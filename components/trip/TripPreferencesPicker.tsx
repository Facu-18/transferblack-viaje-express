'use client';

import {
  CONVERSATION_OPTIONS,
  EXPRESS_TRIP_PREFERENCES,
  conversationOf,
  toggleTripPreference,
  withConversation,
  type ExpressTripPreference,
  type ExpressToggle,
} from '@/lib/rides/trip-preferences';

interface TripPreferencesPickerProps {
  value: ExpressTripPreference[];
  onChange: (next: ExpressTripPreference[]) => void;
}

/**
 * Preferencias del viaje expres: seleccion multiple (aire, mascota) y una sola
 * opcion para la charla. Opcionales: sin tocar nada, el confirm no cambia.
 */
export function TripPreferencesPicker({ value, onChange }: TripPreferencesPickerProps) {
  const conversation = conversationOf(value);
  const count = value.length;

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border border-charcoal bg-field/60 p-4">
      <legend className="sr-only">Preferencias del viaje</legend>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-platinum">Preferencias del viaje</p>
        <p className="text-xs text-ash">{count > 0 ? `${count} elegida${count > 1 ? 's' : ''}` : 'Opcional'}</p>
      </div>
      <p className="-mt-2 text-xs text-ash">Tu chofer las ve antes de salir a buscarte.</p>

      <div className="grid grid-cols-2 gap-2">
        {EXPRESS_TRIP_PREFERENCES.map((option) => {
          const checked = value.includes(option.code);
          return (
            <button
              key={option.code}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => onChange(toggleTripPreference(value, option.code))}
              className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-left text-sm font-semibold transition ${
                checked ? 'border-gold bg-gold/15 text-gold' : 'border-charcoal bg-obsidian/40 text-ash'
              }`}
            >
              <ToggleIcon code={option.code} />
              <span className="flex-1">{option.label}</span>
              <CheckMark checked={checked} />
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-2 text-xs font-semibold text-ash">
          <ChatIcon />
          Charla durante el viaje
        </p>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-charcoal bg-obsidian/40 p-1" role="radiogroup" aria-label="Charla durante el viaje">
          {CONVERSATION_OPTIONS.map((option) => {
            const selected = conversation === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(withConversation(value, option.value))}
                className={`min-h-10 rounded-lg px-2 text-xs font-semibold transition ${
                  selected ? 'bg-gold/15 text-gold' : 'text-ash'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </fieldset>
  );
}

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

function ToggleIcon({ code }: { code: ExpressToggle }) {
  if (code === 'pet') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" {...STROKE}>
        <circle cx="5.5" cy="10" r="1.8" />
        <circle cx="9.5" cy="5.5" r="1.8" />
        <circle cx="14.5" cy="5.5" r="1.8" />
        <circle cx="18.5" cy="10" r="1.8" />
        <path d="M12 12c-2.8 0-5 2.6-5 5 0 1.7 1.3 3 3 3h4c1.7 0 3-1.3 3-3 0-2.4-2.2-5-5-5z" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" {...STROKE}>
      <path d="M12 2v20M4.9 6.5l14.2 11M4.9 17.5l14.2-11" />
      <path d="M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" {...STROKE}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

function CheckMark({ checked }: { checked: boolean }) {
  return (
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
        checked ? 'border-gold bg-gold text-obsidian' : 'border-charcoal'
      }`}
    >
      {checked && (
        <svg width="12" height="12" viewBox="0 0 24 24" {...STROKE} strokeWidth={3}>
          <path d="M5 12l5 5L19 7" />
        </svg>
      )}
    </span>
  );
}
