'use client';

import type { ReactNode } from 'react';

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
 * Preferencias del viaje expres como pastillas tipo tab: un toque prende o
 * apaga cada una. Aire y mascota se combinan; charlar y silencio se excluyen
 * (elegir una cambia la otra, y tocar la elegida la desmarca). Opcionales: sin
 * tocar nada, el confirm no cambia.
 */
export function TripPreferencesPicker({ value, onChange }: TripPreferencesPickerProps) {
  const conversation = conversationOf(value);
  const count = value.length;
  const conversationChoices = CONVERSATION_OPTIONS.filter(
    (option): option is { value: Conversation; label: string } => option.value !== 'any',
  );

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Preferencias del viaje</legend>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-platinum">Preferencias del viaje</p>
        <p className="text-xs text-ash">{count > 0 ? `${count} elegida${count > 1 ? 's' : ''}` : 'Opcional'}</p>
      </div>

      <div className="flex flex-wrap gap-2">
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
      <p className="text-xs text-ash">Tu chofer las ve antes de salir a buscarte.</p>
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
      className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition active:scale-[0.97] ${
        selected ? 'border-gold bg-gold/15 text-gold' : 'border-charcoal bg-field/60 text-ash'
      }`}
    >
      {icon}
      {label}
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
