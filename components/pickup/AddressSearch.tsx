'use client';

import { useEffect, useRef, useState } from 'react';

import { Spinner } from '@/components/ui/Spinner';
import { ApiRequestError, isAbortError } from '@/lib/api/http';
import type { LatLng } from '@/lib/geo/lat-lng';
import {
  newSearchSessionToken,
  publicPlacesSearcher,
  type PlacesSearcher,
  type PlaceSuggestion,
  type SearchedPlace,
} from '@/lib/places/places-api';

// Las tres consultas de direcciones comparten 20 pedidos por minuto por IP:
// se espera a que deje de escribir y se busca recien desde 3 letras.
const DEBOUNCE_MS = 400;
const MIN_CHARS = 3;

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'results'; suggestions: PlaceSuggestion[] }
  | { status: 'error'; message: string };

function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError && error.code === 'RATE_LIMIT_EXCEEDED') {
    const seconds = error.retryAfterSeconds ?? 60;
    return `Demasiados intentos. Esperá ${seconds}s para reintentar.`;
  }
  return 'No pudimos buscar la dirección. Revisá tu conexión e intentá de nuevo.';
}

interface AddressSearchProps {
  near: LatLng | null;
  onSelect: (place: SearchedPlace) => void;
  onClose: () => void;
  /** Publica (paso 1, sin sesion) o con la sesion expres (paso 3). */
  searcher?: PlacesSearcher;
  /** Nombre del campo, por ejemplo "Dirección de partida" o "Destino". */
  label?: string;
  placeholder?: string;
}

/** Busqueda de una direccion a pantalla completa (partida o destino). */
export function AddressSearch({
  near,
  onSelect,
  onClose,
  searcher = publicPlacesSearcher,
  label = 'Dirección de partida',
  placeholder = '¿Dónde te buscamos?',
}: AddressSearchProps) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const [selecting, setSelecting] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Una sesion de Google por busqueda: la cierra el detalle del lugar elegido.
  const sessionTokenRef = useRef(newSearchSessionToken());
  const nearRef = useRef(near);
  const searcherRef = useRef(searcher);

  const text = query.trim();
  const tooShort = text.length < MIN_CHARS;

  useEffect(() => {
    if (tooShort) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setState({ status: 'loading' });
      searcherRef.current.search(text, sessionTokenRef.current, nearRef.current, controller.signal)
        .then((suggestions) => setState({ status: 'results', suggestions }))
        .catch((error: unknown) => {
          if (!isAbortError(error)) setState({ status: 'error', message: errorMessage(error) });
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, tooShort, attempt]);

  async function choose(suggestion: PlaceSuggestion) {
    setSelecting(suggestion.placeId);
    try {
      const place = await searcherRef.current.details(suggestion.placeId, sessionTokenRef.current);
      sessionTokenRef.current = newSearchSessionToken();
      onSelect(place);
    } catch (error) {
      setState({ status: 'error', message: errorMessage(error) });
    } finally {
      setSelecting(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col bg-obsidian pt-[env(safe-area-inset-top)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Buscar ${label.toLowerCase()}`}
    >
      <div className="flex items-center gap-2 border-b border-charcoal px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-platinum active:bg-field"
          aria-label="Volver al mapa"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" className="stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <input
          autoFocus
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          aria-label={label}
          className="h-12 w-full rounded-xl bg-field px-4 text-base text-platinum placeholder:text-ash focus:outline-none focus:ring-2 focus:ring-gold"
        />
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {(tooShort || state.status === 'idle') && (
          <p className="text-sm text-ash">Escribí la calle y la altura, o un lugar.</p>
        )}
        {!tooShort && state.status === 'loading' && <Spinner label="Buscando direcciones…" />}
        {!tooShort && state.status === 'error' && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-danger">{state.message}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="text-sm font-semibold text-gold">
              Reintentar
            </button>
          </div>
        )}
        {!tooShort && state.status === 'results' && state.suggestions.length === 0 && (
          <p className="text-sm text-ash">No encontramos esa dirección. Probá con otra forma de escribirla.</p>
        )}
        {!tooShort && state.status === 'results' && state.suggestions.length > 0 && (
          <ul className="flex flex-col">
            {state.suggestions.map((suggestion) => (
              <li key={suggestion.placeId}>
                <button
                  type="button"
                  disabled={selecting !== null}
                  onClick={() => void choose(suggestion)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left active:bg-field disabled:opacity-60"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-field text-gold" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-platinum">{suggestion.primaryText}</span>
                    <span className="block truncate text-xs text-ash">{suggestion.secondaryText}</span>
                  </span>
                  {selecting === suggestion.placeId && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-charcoal border-t-gold" aria-hidden="true" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
