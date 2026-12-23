// ─── Anthropic Claude: Messages API con l'SDK ufficiale ──────────────────────
// La Messages API non conserva la conversazione: la tiene il service worker in
// chrome.storage.session (in memoria, si svuota alla chiusura del browser).
// L'id restituito al panel indica quella conversazione; se non c'è più, il
// panel la riapre con il contesto, come quando scade un'interazione Gemini.
//
// `dangerouslyAllowBrowser`: qui gira nel service worker dell'estensione con la
// chiave dello studente, salvata nel suo browser. Non è una chiave condivisa.

import Anthropic from '@anthropic-ai/sdk';
import type { CloudProvider } from './common';
import { CloudError, MAX_LISTED_MODELS } from './common';

type Messages = Anthropic.Beta.BetaMessageParam[];

/** Tetto alto ma compatibile anche con i modelli Claude meno recenti. */
const MAX_TOKENS = 32000;

/** Modelli che accettano `fallbacks`: se un filtro di sicurezza rifiuta la
 *  richiesta, l'API la ripete da sola su un modello adatto. */
const SUPPORTS_FALLBACKS = /^claude-(fable-5-[12]|opus-5(-5)?|sonnet-5-5)$/;
/** Generazione corrente: accetta `effort`. Per un tutor in chat basta `low`. */
const SUPPORTS_EFFORT = /^claude-(fable|mythos|opus|sonnet|haiku)-5/;

const client = (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });

// ─── Conversazioni in chrome.storage.session ─────────────────────────────────

const THREAD_PREFIX = 'ambraThread:';
const THREAD_INDEX = 'ambraThreadIndex';
/** Ogni conversazione porta trascrizione e dispensa: ne teniamo poche. */
const MAX_THREADS = 12;

interface StoredThread {
  model: string;
  messages: Messages;
}

const loadThread = async (id: string): Promise<StoredThread | null> => {
  const key = THREAD_PREFIX + id;
  const res = await chrome.storage.session.get(key);
  return (res[key] as StoredThread | undefined) ?? null;
};

const saveThread = async (id: string, thread: StoredThread) => {
  const res = await chrome.storage.session.get(THREAD_INDEX);
  const index = ((res[THREAD_INDEX] as string[] | undefined) ?? []).filter((entry) => entry !== id);
  index.push(id);
  const dropped = index.splice(0, Math.max(0, index.length - MAX_THREADS));
  if (dropped.length > 0) await chrome.storage.session.remove(dropped.map((entry) => THREAD_PREFIX + entry));
  await chrome.storage.session.set({ [THREAD_PREFIX + id]: thread, [THREAD_INDEX]: index });
};

// ─── Errori ──────────────────────────────────────────────────────────────────

const describe = (err: unknown): CloudError => {
  if (err instanceof CloudError) return err;
  if (err instanceof Anthropic.AuthenticationError) {
    return new CloudError('Chiave API non valida: controllala in Opzioni → Modello cloud.');
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return new CloudError('La chiave non ha accesso a questo modello.');
  }
  if (err instanceof Anthropic.NotFoundError) {
    return new CloudError(`Modello non trovato: controlla il nome in Opzioni (${err.message}).`);
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new CloudError('Limite di richieste o credito esaurito sul tuo account Anthropic: riprova più tardi.');
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new CloudError('Connessione ad Anthropic non riuscita: controlla la rete.');
  }
  if (err instanceof Anthropic.APIError) {
    return new CloudError(err.status ? `Errore ${err.status} da Anthropic: ${err.message}` : err.message);
  }
  return new CloudError(err instanceof Error ? err.message : 'Errore sconosciuto');
};

// ─── Adattatore ──────────────────────────────────────────────────────────────

export const anthropic: CloudProvider = {
  async streamTurn({ model, apiKey, prompt, systemInstruction, previousId, signal, onText }) {
    let id = previousId;
    let history: Messages = [];
    if (id) {
      const stored = await loadThread(id);
      if (!stored || stored.model !== model) throw new CloudError('Conversazione non più disponibile.', true);
      history = stored.messages;
    } else {
      id = crypto.randomUUID();
    }
    const messages: Messages = [...history, { role: 'user', content: prompt }];

    try {
      const stream = client(apiKey).beta.messages.stream(
        {
          model,
          max_tokens: MAX_TOKENS,
          ...(systemInstruction ? { system: systemInstruction } : {}),
          messages,
          // Il primo messaggio porta trascrizione e dispensa: dal secondo turno si legge dalla cache.
          cache_control: { type: 'ephemeral' },
          ...(SUPPORTS_EFFORT.test(model) ? { output_config: { effort: 'low' as const } } : {}),
          ...(SUPPORTS_FALLBACKS.test(model)
            ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
            : {}),
        },
        { signal },
      );
      stream.on('text', (delta) => onText(delta));
      const reply = await stream.finalMessage();

      const answered = reply.content.some((block) => block.type === 'text' && block.text.trim());
      if (!answered) {
        throw new CloudError(
          reply.stop_reason === 'refusal'
            ? 'Claude ha rifiutato di rispondere a questa richiesta.'
            : 'Claude non ha restituito testo: riprova.',
        );
      }
      // La risposta completa (anche i blocchi di ragionamento) torna così com'è al turno dopo.
      await saveThread(id, { model, messages: [...messages, { role: 'assistant', content: reply.content }] });
      return { id };
    } catch (err) {
      throw describe(err);
    }
  },

  async listModels(apiKey) {
    const models = [];
    try {
      for await (const info of client(apiKey).models.list({ limit: 100 })) {
        models.push({ id: info.id, label: info.display_name });
        if (models.length >= MAX_LISTED_MODELS) break;
      }
    } catch (err) {
      throw describe(err);
    }
    return models;
  },
};
