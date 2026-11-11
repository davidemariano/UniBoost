// ─── Base comune degli adattatori cloud (solo service worker) ────────────────

import type { AiModelInfo } from '../shared/ai-providers';
import { createSseParser } from '../shared/sse';

/** Errore già tradotto per lo studente. `retryWithoutState`: la conversazione
 *  precedente non esiste più, il panel la riapre con il contesto della lezione. */
export class CloudError extends Error {
  readonly retryWithoutState: boolean;

  constructor(message: string, retryWithoutState = false) {
    super(message);
    this.name = 'CloudError';
    this.retryWithoutState = retryWithoutState;
  }
}

export interface CloudTurn {
  model: string;
  apiKey: string;
  prompt: string;
  systemInstruction?: string;
  /** Id del turno precedente, già senza prefisso; null apre una conversazione. */
  previousId: string | null;
  signal: AbortSignal;
  /** Riceve i pezzi di testo man mano che arrivano. */
  onText: (delta: string) => void;
}

export interface CloudProvider {
  /** Risponde a un turno in streaming e restituisce l'id da usare al turno dopo. */
  streamTurn(turn: CloudTurn): Promise<{ id: string }>;
  /** Modelli disponibili con questa chiave: serve anche a verificarla. */
  listModels(apiKey: string): Promise<AiModelInfo[]>;
}

/** Tetto dei modelli mostrati in Opzioni. */
export const MAX_LISTED_MODELS = 60;

export type StreamEvent =
  | { kind: 'text'; text: string }
  | { kind: 'id'; id: string }
  | { kind: 'error'; message: string };

/** Messaggi comprensibili per gli errori HTTP più comuni; `detail` è il testo del fornitore. */
export const describeHttpError = (status: number, detail: string): string => {
  if (status === 401 || /api[ _-]?key/i.test(detail)) {
    return 'Chiave API non valida: controllala in Opzioni → Modello cloud.';
  }
  if (status === 403) return 'La chiave non ha accesso a questo modello o a questa API.';
  if (status === 404) return `Modello non trovato: controlla il nome in Opzioni (${detail}).`;
  if (status === 429) {
    return 'Limite di richieste o credito esaurito sul tuo account del fornitore: riprova più tardi.';
  }
  if (status >= 500) return `Il fornitore non risponde (errore ${status}): riprova fra poco.`;
  return detail || `Errore ${status}`;
};

/** Testo d'errore delle API in stile `{ error: { message } }` (Google e OpenAI). */
export const readErrorDetail = async (res: Response): Promise<string> => {
  try {
    const json = (await res.json()) as { error?: { message?: string } | string; message?: string };
    const error = typeof json.error === 'string' ? json.error : json.error?.message;
    return error ?? json.message ?? res.statusText;
  } catch {
    return res.statusText;
  }
};

/** Errore di rete (fetch rifiutata), distinto dall'annullamento. */
export const networkError = (err: unknown): CloudError =>
  err instanceof CloudError
    ? err
    : new CloudError(
        err instanceof TypeError
          ? 'Connessione al fornitore non riuscita: controlla la rete.'
          : err instanceof Error
            ? err.message
            : 'Errore di rete',
      );

/** Legge una risposta SSE: inoltra il testo e restituisce l'ultimo id visto. */
export const consumeSse = async (
  res: Response,
  interpret: (data: unknown) => StreamEvent | null,
  onText: (delta: string) => void,
): Promise<string> => {
  if (!res.body) throw new CloudError('Risposta vuota dal fornitore.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser(interpret);
  let id = '';

  const handle = (events: StreamEvent[]) => {
    for (const event of events) {
      if (event.kind === 'text') onText(event.text);
      else if (event.kind === 'id') id = event.id;
      else throw new CloudError(event.message);
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    handle(parser.push(decoder.decode(value, { stream: true })));
  }
  handle(parser.push(decoder.decode()));
  handle(parser.flush());
  return id;
};
