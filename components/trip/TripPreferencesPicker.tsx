'use client';

import { useState, type ReactNode } from 'react';

import {
  CONVERSATION_OPTIONS,
  EXPRESS_TRIP_PREFERENCES,
  conversationOf,
  toggleTripPreference,
  withConversation,
  type Conversation,
  type ExpressTripPreference,
  type ExpressToggle,
} from '@/lib/rides/trip-preferences';

interface TripPreferencesPickerProps {
  value: ExpressTripPreference[];
  onChange: (next: ExpressTripPreference[]) => void;
}

/**
 * Preferencias del viaje expres. Cerradas ocupan una sola fila con lo elegido;
 * abiertas, pastillas chicas en dos columnas (en mobile, una fila que se
 * deslizaba ensanchaba toda la hoja: un `fieldset` no se achica por debajo de su contenido). Un toque prende o
 * apaga cada una. Aire y mascota se combinan; charlar y silencio se excluyen
 * (elegir una cambia la otra, y tocar la elegida la desmarca). Opcionales: sin
 * tocar nada, el confirm no cambia.
 */
export function TripPreferencesPicker({ value, onChange }: TripPreferencesPickerProps) {
  const conversation = conversationOf(value);
  const [open, setOpen] = useState(false);
  const summary = [
    ...EXPRESS_TRIP_PREFERENCES.filter((option) => value.includes(option.code)).map((option) => option.label),
    ...CONVERSATION_OPTIONS.filter((option) => option.value !== 'any' && option.value === conversation).map(
      (option) => option.label,
    ),
  ].join(' · ');
  const conversationChoices = CONVERSATION_OPTIONS.filter(
    (option): option is { value: Conversation; label: string } => option.value !== 'any',
  );

  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-2xl surface-card">
      <legend className="sr-only">Preferencias del viaje</legend>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-12 items-center gap-3 px-4 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-widest text-gold">Preferencias</span>
          <span className={`block truncate text-sm ${summary ? 'text-platinum' : 'text-ash'}`}>
            {summary || 'Opcional: aire, mascota, charla'}
          </span>
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          className={`text-gold transition-transform ${open ? 'rotate-180' : ''}`}
          {...STROKE}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="-mt-1 flex flex-col gap-2 pb-3">
          <div className="grid grid-cols-2 gap-2 px-4">
            {EXPRESS_TRIP_PREFERENCES.map((option) => (
              <PreferencePill
                key={option.code}
                label={option.label}
                icon={<ToggleIcon code={option.code} />}
                selected={value.includes(option.code)}
                onPress={() => onChange(toggleTripPreference(value, option.code))}
              />
            ))}
            {conversationChoices.map((option) => (
              <PreferencePill
                key={option.value}
                label={option.label}
                icon={option.value === 'quiet' ? <QuietIcon /> : <ChatIcon />}
                selected={conversation === option.value}
                onPress={() => onChange(withConversation(value, conversation === option.value ? 'any' : option.value))}
              />
            ))}
          </div>
          <p className="px-4 text-xs text-ash">Tu chofer las ve antes de salir a buscarte.</p>
        </div>
      )}
    </fieldset>
  );
}

function PreferencePill({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: ReactNode;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPress}
      className={`flex min-h-10 min-w-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-xs leading-tight font-semibold transition active:scale-[0.97] ${
        selected ? 'border-gold bg-gold/15 text-gold' : 'border-charcoal bg-field/60 text-ash'
      }`}
    >
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0">{label}</span>
    </button>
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
    <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

function QuietIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE}>
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      <path d="m22 9-6 6M16 9l6 6" />
    </svg>
  );
}
