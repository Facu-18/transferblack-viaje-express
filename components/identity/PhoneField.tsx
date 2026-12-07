'use client';

import { useEffect, useId, useRef, useState } from 'react';

import {
  DEFAULT_COUNTRY,
  countryFlag,
  filterCountries,
  type Country,
} from '@/lib/identity/countries';
import { ARGENTINE_MOBILE_PREFIX, composePhoneInput } from '@/lib/identity/phone';

interface PhoneFieldProps {
  id: string;
  /** Recibe el numero ya armado (`composePhoneInput`), listo para normalizar. */
  onChange: (phoneInput: string) => void;
  locked?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

/** Celular con selector de pais (bandera + codigo). Argentina por defecto. */
export function PhoneField({ id, onChange, locked = false, invalid = false, describedBy }: PhoneFieldProps) {
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [national, setNational] = useState('');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const isDefault = country.iso === DEFAULT_COUNTRY.iso;
  const prefix = isDefault ? ARGENTINE_MOBILE_PREFIX : `+${country.dial}`;
  const results = filterCountries(query);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    setQuery('');
  }

  function pick(next: Country) {
    setCountry(next);
    onChange(composePhoneInput(next, national));
    close();
  }

  function type(value: string) {
    setNational(value);
    onChange(composePhoneInput(country, value));
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <div className="flex gap-2">
        <button
          type="button"
          disabled={locked}
          onClick={() => setOpen((current) => !current)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-label={`País: ${country.name}, +${country.dial}. Cambiar`}
          className="flex min-h-[52px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border border-charcoal bg-field px-3 text-base font-semibold text-ash focus-visible:border-gold focus-visible:outline-none disabled:opacity-60"
        >
          <span className="text-xl leading-none" aria-hidden="true">
            {countryFlag(country.iso)}
          </span>
          <span>{prefix}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M6 9l6 6 6-6" className="stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          value={national}
          onChange={(event) => type(event.target.value)}
          readOnly={locked}
          autoComplete="tel-national"
          enterKeyHint="send"
          placeholder={isDefault ? '351 555 0192' : 'Tu número'}
          aria-label={`Celular, después del ${prefix}`}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy}
          className={`field-input ${invalid ? 'border-danger' : ''} ${locked ? 'opacity-60' : ''}`}
        />
      </div>

      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-charcoal bg-surface shadow-lg">
          <div className="border-b border-charcoal p-2">
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscá tu país o código"
              aria-label="Buscar país o código"
              autoComplete="off"
              className="field-input min-h-[44px]"
            />
          </div>
          <ul id={listId} role="listbox" aria-label="Países" className="max-h-64 overflow-y-auto overscroll-contain">
            {results.map((item) => (
              <li key={item.iso} role="option" aria-selected={item.iso === country.iso}>
                <button
                  type="button"
                  onClick={() => pick(item)}
                  className={`flex min-h-[48px] w-full items-center gap-3 px-4 text-left text-base active:bg-field ${
                    item.iso === country.iso ? 'text-gold' : 'text-platinum'
                  }`}
                >
                  <span className="text-xl leading-none" aria-hidden="true">
                    {countryFlag(item.iso)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <span className="shrink-0 text-sm text-ash">+{item.dial}</span>
                </button>
              </li>
            ))}
            {results.length === 0 && <li className="px-4 py-4 text-sm text-ash">No encontramos ese país.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
