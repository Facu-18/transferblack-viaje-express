import { describe, expect, it } from 'vitest';

import { mergeMessages, type ChatMessage } from '@/lib/chat/chat-api';

function message(values: Partial<ChatMessage>): ChatMessage {
  return { id: 'm-1', senderRole: 'passenger', clientMessageId: null, content: 'hola', createdAt: '2026-12-01T10:00:00.000Z', ...values };
}

describe('mergeMessages', () => {
  it('ordena por fecha y no duplica lo que llega por socket y por polling', () => {
    const a = message({ id: 'm-1', createdAt: '2026-12-01T10:00:00.000Z' });
    const b = message({ id: 'm-2', senderRole: 'provider', createdAt: '2026-12-01T10:01:00.000Z' });

    expect(mergeMessages([b], [a, b]).map((m) => m.id)).toEqual(['m-1', 'm-2']);
  });

  it('el mensaje confirmado reemplaza al optimista con el mismo client_message_id', () => {
    const optimistic = message({ id: 'local-1', clientMessageId: 'c-1' });
    const confirmed = message({ id: 'm-9', clientMessageId: 'c-1' });

    expect(mergeMessages([optimistic], [confirmed])).toEqual([confirmed]);
  });

  it('un eco del socket no pisa al confirmado', () => {
    const confirmed = message({ id: 'm-9', clientMessageId: 'c-1' });

    expect(mergeMessages([confirmed], [message({ id: 'm-9', clientMessageId: 'c-1', content: 'otro' })])).toEqual([confirmed]);
  });
});
