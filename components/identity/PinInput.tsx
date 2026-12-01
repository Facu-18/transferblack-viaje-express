'use client';

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

import { fillPin } from '@/lib/identity/pin';

interface PinInputProps {
  value: string[];
  onChange: (pin: string[]) => void;
  disabled?: boolean;
  invalid?: boolean;
  /** id del mensaje de error, para lectores de pantalla. */
  describedBy?: string;
}

/**
 * Casillas del codigo. La primera lleva `autocomplete="one-time-code"`: iOS y
 * Android ofrecen el codigo del SMS y lo escriben entero ahi; `fillPin` lo
 * reparte. Sin `maxLength`, para no cortar un pegado.
 */
export function PinInput({ value, onChange, disabled, invalid, describedBy }: PinInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  function apply(index: number, raw: string) {
    const { pin, focusIndex } = fillPin(value, index, raw);
    onChange(pin);
    refs.current[focusIndex]?.focus();
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && value[index] === '' && index > 0) {
      event.preventDefault();
      const { pin } = fillPin(value, index - 1, '');
      onChange(pin);
      refs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < value.length - 1) {
      refs.current[index + 1]?.focus();
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    apply(index, event.clipboardData.getData('text'));
  }

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="Código de verificación">
      {value.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            refs.current[index] = element;
          }}
          value={digit}
          onChange={(event) => {
            // Al escribir sobre una casilla llena, el nuevo digito queda al final.
            const raw = event.target.value;
            apply(index, raw.length > 1 && digit !== '' && raw.length === 2 ? raw.replace(digit, '') : raw);
          }}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
          disabled={disabled}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Dígito ${index + 1}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={`h-14 w-full min-w-0 rounded-xl border bg-field text-center text-xl font-semibold text-platinum focus:outline-none focus:ring-2 focus:ring-gold disabled:opacity-50 ${
            invalid ? 'border-danger' : 'border-transparent'
          }`}
        />
      ))}
    </div>
  );
}
