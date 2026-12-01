import { authorizedRequest } from '@/lib/session/express-session';

/**
 * Chat del viaje: `/trips/:tripId/messages` (no `/rides`). Las claves de los
 * mensajes vienen en camelCase y el chofer es `provider`, no `driver`.
 */
export interface ChatMessage {
  id: string;
  senderRole: 'passenger' | 'provider';
  clientMessageId: string | null;
  content: string;
  createdAt: string;
}

interface ChatMessageDto {
  id: string;
  senderRole: 'passenger' | 'provider';
  clientMessageId?: string | null;
  content: string;
  createdAt: string;
}

function toMessage(dto: ChatMessageDto): ChatMessage {
  return {
    id: dto.id,
    senderRole: dto.senderRole,
    clientMessageId: dto.clientMessageId ?? null,
    content: dto.content,
    createdAt: dto.createdAt,
  };
}

/** Mensajes en orden cronologico (el backend los devuelve del mas nuevo al mas viejo). */
export async function listMessages(tripId: string, after?: string): Promise<ChatMessage[]> {
  const body = await authorizedRequest<{ data: ChatMessageDto[] }>(`/trips/${encodeURIComponent(tripId)}/messages`, {
    query: { limit: 50, after },
    envelope: false,
  });
  return (body.data ?? []).map(toMessage).reverse();
}

/** `clientMessageId` hace idempotente el reenvio: el mismo id no duplica el mensaje. */
export async function sendMessage(tripId: string, clientMessageId: string, content: string): Promise<ChatMessage> {
  const dto = await authorizedRequest<ChatMessageDto>(`/trips/${encodeURIComponent(tripId)}/messages`, {
    method: 'POST',
    body: { client_message_id: clientMessageId, content },
    envelope: false,
  });
  return toMessage(dto);
}

/** Agrega mensajes nuevos sin duplicar (por id o por el id del cliente) y en orden. */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byKey = new Map<string, ChatMessage>();
  for (const message of [...current, ...incoming]) {
    const key = message.clientMessageId ?? message.id;
    const existing = byKey.get(key);
    // El mensaje confirmado por el backend (con id real) reemplaza al optimista.
    if (!existing || existing.id.startsWith('local-')) byKey.set(key, message);
  }
  return [...byKey.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
