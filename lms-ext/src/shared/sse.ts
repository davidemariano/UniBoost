// ─── Lettura dello stream SSE delle Interactions ─────────────────────────────
// Funzione pura: riceve i pezzi di testo così come arrivano dalla rete (anche
// spezzati a metà evento) e restituisce gli eventi completi.

export type SseEvent =
  | { kind: 'text'; text: string }
  | { kind: 'interaction'; id: string }
  | { kind: 'error'; message: string }
  | { kind: 'done' };

interface StreamPayload {
  event_type?: string;
  delta?: { type?: string; text?: string };
  interaction?: { id?: string };
  error?: { message?: string };
}

const parseBlock = (block: string): SseEvent | null => {
  const line = block.split('\n').find((l) => l.startsWith('data:'));
  if (!line) return null;

  const payload = line.slice(5).trim();
  if (!payload) return null;
  if (payload === '[DONE]') return { kind: 'done' };

  let data: StreamPayload;
  try {
    data = JSON.parse(payload) as StreamPayload;
  } catch {
    return null;
  }

  if (data.error?.message) return { kind: 'error', message: data.error.message };

  switch (data.event_type) {
    case 'step.delta':
      // I passi di tipo "thought" mandano una firma, non testo: si ignorano.
      return data.delta?.type === 'text' && data.delta.text
        ? { kind: 'text', text: data.delta.text }
        : null;
    case 'interaction.created':
    case 'interaction.completed':
      return data.interaction?.id ? { kind: 'interaction', id: data.interaction.id } : null;
    case 'error':
      return { kind: 'error', message: 'Errore dal modello' };
    default:
      return null;
  }
};

/** Accumula i pezzi di rete e restituisce gli eventi man mano che si completano. */
export const createSseParser = () => {
  let buffer = '';
  return {
    push(chunk: string): SseEvent[] {
      buffer += chunk;
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      return blocks.map(parseBlock).filter((event): event is SseEvent => event !== null);
    },
    flush(): SseEvent[] {
      if (!buffer.trim()) return [];
      const event = parseBlock(buffer);
      buffer = '';
      return event ? [event] : [];
    },
  };
};
