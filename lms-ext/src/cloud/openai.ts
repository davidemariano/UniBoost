// ─── OpenAI: Responses API in streaming ──────────────────────────────────────
// Come per Gemini la conversazione resta sul server (`store: true`) e si
// continua con `previous_response_id`. Le istruzioni di sistema non passano da
// un turno all'altro: le rimandiamo a ogni domanda (sono brevi).

import type { CloudProvider, StreamEvent } from './common';
import { CloudError, MAX_LISTED_MODELS, consumeSse, describeHttpError, readErrorDetail } from './common';

const API = 'https://api.openai.com/v1';

interface ResponsesPayload {
  type?: string;
  delta?: string;
  message?: string;
  response?: { id?: string; error?: { message?: string } | null };
  error?: { message?: string };
}

const interpret = (raw: unknown): StreamEvent | null => {
  const data = raw as ResponsesPayload;
  switch (data.type) {
    case 'response.output_text.delta':
    case 'response.refusal.delta':
      return data.delta ? { kind: 'text', text: data.delta } : null;
    case 'response.created':
    case 'response.completed':
    case 'response.incomplete':
      return data.response?.id ? { kind: 'id', id: data.response.id } : null;
    case 'response.failed':
      return { kind: 'error', message: data.response?.error?.message ?? 'Il modello non ha completato la risposta.' };
    case 'error':
      return { kind: 'error', message: data.message ?? data.error?.message ?? 'Errore dal modello' };
    default:
      return null;
  }
};

const isExpired = (detail: string) => /previous.?response/i.test(detail);

/** Solo i modelli di testo: niente audio, immagini, embedding, moderazione. */
const isChatModel = (id: string) =>
  /^(gpt-|o\d|chatgpt-)/.test(id) &&
  !/(audio|realtime|transcribe|tts|image|search|embedding|moderation|instruct|codex)/.test(id);

export const openai: CloudProvider = {
  async streamTurn({ model, apiKey, prompt, systemInstruction, previousId, signal, onText }) {
    const res = await fetch(`${API}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal,
      body: JSON.stringify({
        model,
        input: prompt,
        stream: true,
        store: true,
        ...(systemInstruction ? { instructions: systemInstruction } : {}),
        ...(previousId ? { previous_response_id: previousId } : {}),
        // Nei modelli che ragionano il tetto comprende anche il ragionamento.
        max_output_tokens: 16000,
      }),
    });
    if (!res.ok) {
      const detail = await readErrorDetail(res);
      if (previousId && isExpired(detail)) throw new CloudError(detail, true);
      throw new CloudError(describeHttpError(res.status, detail));
    }
    return { id: await consumeSse(res, interpret, onText) };
  },

  async listModels(apiKey) {
    const res = await fetch(`${API}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!res.ok) throw new CloudError(describeHttpError(res.status, await readErrorDetail(res)));
    const json = (await res.json()) as { data?: { id?: string; created?: number }[] };
    return (json.data ?? [])
      .filter((entry): entry is { id: string; created?: number } => !!entry.id && isChatModel(entry.id))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0))
      .slice(0, MAX_LISTED_MODELS)
      .map(({ id }) => ({ id }));
  },
};
