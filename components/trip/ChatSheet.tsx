'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Socket } from 'socket.io-client';

import { Spinner } from '@/components/ui/Spinner';
import { ApiRequestError } from '@/lib/api/http';
import { listMessages, mergeMessages, sendMessage, type ChatMessage } from '@/lib/chat/chat-api';
import { newSearchSessionToken } from '@/lib/places/places-api';

// El backend acepta 20 mensajes por minuto; el respaldo por polling no compite con eso.
const POLL_MS = 5_000;
const JOIN_ACK_TIMEOUT_MS = 3_000;
const MAX_LENGTH = 1000;

interface ChatSheetProps {
  tripId: string;
  driverName: string | null;
  socket: Socket | null;
  onClose: () => void;
}

type JoinAck = { ok: boolean };

/**
 * Chat con el chofer. Se mantiene por socket (`chat.join`, sala `ride_<tripId>`,
 * evento `chat.message.created`); si el ack no llega a tiempo o el socket esta
 * caido, consulta cada 5 s como respaldo.
 */
export function ChatSheet({ tripId, driverName, socket, onClose }: ChatSheetProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [live, setLive] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const lastIdRef = useRef<string | undefined>(undefined);

  // Historial y polling de respaldo (solo mientras no hay chat por socket).
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      listMessages(tripId, lastIdRef.current)
        .then((incoming) => {
          if (cancelled) return;
          setMessages((current) => mergeMessages(current, incoming));
          setLoading(false);
        })
        .catch((failure: unknown) => {
          if (cancelled) return;
          setLoading(false);
          if (failure instanceof ApiRequestError && failure.code === 'CHAT_CLOSED') setClosed(true);
        });
    };
    load();
    if (live) return () => void (cancelled = true);
    const timer = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [tripId, live]);

  // Socket: entra a la sala del chat (de nuevo en cada reconexion) y escucha mensajes.
  useEffect(() => {
    if (!socket) return;
    const join = () => {
      socket.timeout(JOIN_ACK_TIMEOUT_MS).emit('chat.join', { tripId }, (err: Error | null, ack?: JoinAck) => {
        setLive(!err && Boolean(ack?.ok));
      });
    };
    const onMessage = (payload: ChatMessage & { tripId?: string }) => {
      if (payload.tripId && payload.tripId !== tripId) return;
      setMessages((current) => mergeMessages(current, [payload]));
    };
    const onDisconnect = () => setLive(false);

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('chat.message.created', onMessage);
    return () => {
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('chat.message.created', onMessage);
      socket.emit('chat.leave', { tripId });
    };
  }, [socket, tripId]);

  useEffect(() => {
    lastIdRef.current = messages.filter((m) => !m.id.startsWith('local-')).at(-1)?.id;
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'end' });
  }, [messages]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim().slice(0, MAX_LENGTH);
    if (!content || closed) return;
    const clientMessageId = newSearchSessionToken();
    const optimistic: ChatMessage = {
      id: `local-${clientMessageId}`,
      senderRole: 'passenger',
      clientMessageId,
      content,
      createdAt: new Date().toISOString(),
    };
    setDraft('');
    setError(null);
    setMessages((current) => mergeMessages(current, [optimistic]));
    try {
      const saved = await sendMessage(tripId, clientMessageId, content);
      setMessages((current) => mergeMessages(current, [saved]));
    } catch (failure) {
      setMessages((current) => current.filter((m) => m.id !== optimistic.id));
      setDraft(content);
      if (failure instanceof ApiRequestError && failure.code === 'CHAT_CLOSED') {
        setClosed(true);
      } else if (failure instanceof ApiRequestError && failure.status === 429) {
        setError('Estás mandando muchos mensajes. Esperá un momento.');
      } else {
        setError('No pudimos enviar el mensaje. Intentá de nuevo.');
      }
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-obsidian pt-[env(safe-area-inset-top)]" role="dialog" aria-modal="true" aria-label="Chat con tu chofer">
      <header className="flex items-center gap-2 border-b border-charcoal px-4 py-3">
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full text-platinum active:bg-field" aria-label="Cerrar el chat">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" className="stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div>
          <p className="text-sm font-semibold text-platinum">{driverName ?? 'Tu chofer'}</p>
          <p className="text-xs text-ash">{live ? 'En línea' : 'Actualizando…'}</p>
        </div>
      </header>

      <ol ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {loading && <Spinner label="Cargando mensajes…" />}
        {!loading && messages.length === 0 && <p className="text-sm text-ash">Escribile a tu chofer si necesitás avisarle algo.</p>}
        {messages.map((message) => (
          <li
            key={message.clientMessageId ?? message.id}
            className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
              message.senderRole === 'passenger' ? 'self-end bg-gold text-obsidian' : 'self-start bg-field text-platinum'
            } ${message.id.startsWith('local-') ? 'opacity-60' : ''}`}
          >
            {message.content}
          </li>
        ))}
      </ol>

      <form onSubmit={submit} className="flex flex-col gap-2 border-t border-charcoal px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {closed ? (
          <p className="text-sm text-ash">El chat de este viaje ya está cerrado.</p>
        ) : (
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={MAX_LENGTH}
              placeholder="Escribí un mensaje"
              aria-label="Mensaje"
              className="h-12 min-w-0 flex-1 rounded-xl bg-field px-4 text-base text-platinum placeholder:text-ash focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <button type="submit" disabled={!draft.trim()} className="h-12 rounded-xl bg-gold px-4 font-semibold text-obsidian disabled:opacity-40">
              Enviar
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
