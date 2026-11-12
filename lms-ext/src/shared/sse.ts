// ─── Lettura di uno stream SSE ───────────────────────────────────────────────
// Funzione pura: riceve i pezzi di testo così come arrivano dalla rete (anche
// spezzati a metà evento) e restituisce gli eventi completi. Il significato di
// ogni evento dipende dal fornitore: lo decide `interpret`.

/** Separa gli eventi accettando sia `\n` sia `\r\n` (un `\r` finale resta nel buffer). */
const BLOCK_END = /\r?\n\r?\n/;
const LINE_END = /\r?\n/;

/**
 * Accumula i pezzi di rete e restituisce gli eventi man mano che si completano.
 * `interpret` riceve il JSON di ogni evento (`data:`) e ne ricava un evento
 * utile, oppure null per ignorarlo.
 */
export const createSseParser = <T>(interpret: (data: unknown) => T | null) => {
  let buffer = '';

  const parseBlock = (block: string): T | null => {
    const payload = block
      .split(LINE_END)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n')
      .trim();
    if (!payload || payload === '[DONE]') return null;
    try {
      return interpret(JSON.parse(payload));
    } catch {
      return null;
    }
  };

  const parseAll = (blocks: string[]): T[] =>
    blocks.map(parseBlock).filter((event): event is T => event !== null);

  return {
    push(chunk: string): T[] {
      buffer += chunk;
      const blocks = buffer.split(BLOCK_END);
      buffer = blocks.pop() ?? '';
      return parseAll(blocks);
    },
    flush(): T[] {
      const rest = buffer;
      buffer = '';
      return rest.trim() ? parseAll([rest]) : [];
    },
  };
};
