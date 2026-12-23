// ─── Modello cloud di Ambra (service worker) ─────────────────────────────────
// Legge la configurazione salvata dallo studente e smista la richiesta
// all'adattatore del fornitore. Il panel non conosce i dettagli delle API.

import type { AiModelInfo, AiProviderId, CloudAiConfig } from '../shared/ai-providers';
import { CLOUD_AI_STORAGE_KEY, formatThreadId, parseCloudConfig, parseThreadId } from '../shared/ai-providers';
import type { CloudProvider } from './common';
import { CloudError, networkError } from './common';
import { anthropic } from './anthropic';
import { google } from './google';
import { openai } from './openai';

export { CloudError };

const PROVIDERS: Record<AiProviderId, CloudProvider> = { google, openai, anthropic };

export const readCloudConfig = async (): Promise<CloudAiConfig | null> => {
  const res = await chrome.storage.local.get(CLOUD_AI_STORAGE_KEY);
  return parseCloudConfig(res[CLOUD_AI_STORAGE_KEY]);
};

export interface CloudAsk {
  prompt: string;
  systemInstruction?: string;
  previousInteractionId?: string | null;
  signal: AbortSignal;
  onText: (delta: string) => void;
}

/** Un turno della conversazione; restituisce l'id da passare al turno successivo. */
export const runCloudTurn = async (ask: CloudAsk): Promise<string> => {
  const config = await readCloudConfig();
  if (!config) {
    throw new CloudError('Nessun modello cloud collegato: aggiungi la tua chiave API in Opzioni → Modello cloud.');
  }

  let previousId: string | null = null;
  if (ask.previousInteractionId) {
    previousId = parseThreadId(ask.previousInteractionId, config);
    // Conversazione aperta con un altro fornitore o modello: si riparte col contesto.
    if (!previousId) throw new CloudError('Modello cambiato: riapro la conversazione.', true);
  }

  try {
    const { id } = await PROVIDERS[config.provider].streamTurn({
      model: config.model,
      apiKey: config.apiKey,
      prompt: ask.prompt,
      systemInstruction: ask.systemInstruction,
      previousId,
      signal: ask.signal,
      onText: ask.onText,
    });
    return id ? formatThreadId(config, id) : '';
  } catch (err) {
    throw networkError(err);
  }
};

/** Verifica la chiave elencando i modelli che il fornitore mette a disposizione. */
export const listCloudModels = async (provider: AiProviderId, apiKey: string): Promise<AiModelInfo[]> => {
  try {
    return await PROVIDERS[provider].listModels(apiKey.trim());
  } catch (err) {
    throw networkError(err);
  }
};
