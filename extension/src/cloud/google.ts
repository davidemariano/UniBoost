// ─── Google Gemini: Interactions API in streaming ────────────────────────────
// Lo stato della conversazione resta sui server di Google (`store: true`) e si
// continua con `previous_interaction_id`: a ogni domanda inviamo solo la
// domanda, non tutta la chat.

import type { AiModelInfo } from '../shared/ai-providers';
import type { CloudProvider, StreamEvent } from './common';
import { CloudError, MAX_LISTED_MODELS, consumeSse, describeHttpError, readErrorDetail } from './common';

const API = 'https://generativelanguage.googleapis.com/v1beta';

interface InteractionsPayload {
  event_type?: string;
  delta?: { type?: string; text?: string };
  interaction?: { id?: string };
  error?: { message?: string };
}

const interpret = (raw: unknown): StreamEvent | null => {
  const data = raw as InteractionsPayload;
  if (data.error?.message) return { kind: 'error', message: data.error.message };

  switch (data.event_type) {
    case 'step.delta':
      // I passi di tipo "thought" mandano una firma, non testo: si ignorano.
      return data.delta?.type === 'text' && data.delta.text ? { kind: 'text', text: data.delta.text } : null;
    case 'interaction.created':
    case 'interaction.completed':
      return data.interaction?.id ? { kind: 'id', id: data.interaction.id } : null;
    case 'error':
      return { kind: 'error', message: 'Errore dal modello' };
    default:
      return null;
  }
};

/** Le interazioni scadono (un giorno sul piano gratuito): si riparte da capo. */
const isExpired = (status: number, detail: string) =>
  /previous_interaction_id|interaction.*(not found|expired)/i.test(detail) || (status === 404 && /interaction/i.test(detail));

interface ModelsPage {
  models?: { name?: string; displayName?: string; supportedGenerationMethods?: string[] }[];
  nextPageToken?: string;
}

/** Solo i modelli di testo: niente embedding, sintesi vocale, immagini o audio dal vivo. */
const isChatModel = (id: string, methods: string[]) =>
  methods.includes('generateContent') && /^gemini-/.test(id) && !/(embedding|tts|image|live|audio)/.test(id);

export const google: CloudProvider = {
  async streamTurn({ model, apiKey, prompt, systemInstruction, previousId, signal, onText }) {
    const res = await fetch(`${API}/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal,
      body: JSON.stringify({
        model,
        input: prompt,
        stream: true,
        store: true,
        ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
        ...(previousId ? { previous_interaction_id: previousId } : {}),
        generation_config: { thinking_level: 'low', max_output_tokens: 4096 },
      }),
    });
    if (!res.ok) {
      const detail = await readErrorDetail(res);
      if (previousId && isExpired(res.status, detail)) throw new CloudError(detail, true);
      throw new CloudError(describeHttpError(res.status, detail));
    }
    return { id: await consumeSse(res, interpret, onText) };
  },

  async listModels(apiKey) {
    const models: AiModelInfo[] = [];
    let pageToken = '';
    // Poche pagine bastano: Google ne restituisce fino a 1000 per volta.
    for (let page = 0; page < 3; page += 1) {
      const query = new URLSearchParams({ pageSize: '1000', ...(pageToken ? { pageToken } : {}) });
      const res = await fetch(`${API}/models?${query}`, { headers: { 'x-goog-api-key': apiKey } });
      if (!res.ok) throw new CloudError(describeHttpError(res.status, await readErrorDetail(res)));
      const json = (await res.json()) as ModelsPage;
      for (const entry of json.models ?? []) {
        const id = (entry.name ?? '').replace(/^models\//, '');
        if (isChatModel(id, entry.supportedGenerationMethods ?? [])) models.push({ id, label: entry.displayName });
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    return models
      .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }))
      .slice(0, MAX_LISTED_MODELS);
  },
};
