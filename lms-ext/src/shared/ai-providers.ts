// ─── Modelli cloud con la chiave API dello studente ──────────────────────────
// Di base Ambra usa Gemini Nano, sul dispositivo. Chi vuole un modello più
// potente collega in Opzioni la propria chiave di Google, OpenAI o Anthropic:
// la chiave resta in chrome.storage.local (mai sincronizzata) e parte solo
// verso il fornitore scelto. Modulo puro: lo usano panel e service worker.

export type AiProviderId = 'google' | 'openai' | 'anthropic';

export interface AiProviderInfo {
  id: AiProviderId;
  /** Nome completo, es. "Anthropic Claude". */
  name: string;
  /** Nome breve per pulsanti ed etichette, es. "Claude". */
  short: string;
  /** Modello proposto finché la chiave non è verificata. */
  defaultModel: string;
  /** Suggerimenti prima della verifica: dopo, l'elenco arriva dal fornitore. */
  suggestions: string[];
  /** Dove si crea la chiave. */
  keyUrl: string;
  keyPlaceholder: string;
  /** Unico host contattato con questa chiave. */
  host: string;
  /** Permesso facoltativo del manifest, chiesto quando si collega la chiave. */
  origin: string;
}

export const AI_PROVIDERS: Record<AiProviderId, AiProviderInfo> = {
  google: {
    id: 'google',
    name: 'Google Gemini',
    short: 'Gemini',
    defaultModel: 'gemini-2.5-flash',
    suggestions: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-lite'],
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIza…',
    host: 'generativelanguage.googleapis.com',
    origin: 'https://generativelanguage.googleapis.com/*',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    short: 'OpenAI',
    defaultModel: 'gpt-5-mini',
    suggestions: ['gpt-5-mini', 'gpt-5', 'gpt-5-nano'],
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-…',
    host: 'api.openai.com',
    origin: 'https://api.openai.com/*',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    short: 'Claude',
    defaultModel: 'claude-opus-5-5',
    suggestions: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyPlaceholder: 'sk-ant-…',
    host: 'api.anthropic.com',
    origin: 'https://api.anthropic.com/*',
  },
};

export const AI_PROVIDER_IDS = Object.keys(AI_PROVIDERS) as AiProviderId[];

export const isAiProviderId = (value: unknown): value is AiProviderId =>
  typeof value === 'string' && value in AI_PROVIDERS;

// ─── Configurazione salvata ──────────────────────────────────────────────────

/** Chiave di chrome.storage.local. Fuori da `uniboostSettings`, che viene
 *  inoltrato al content script: la chiave API non deve mai arrivarci. */
export const CLOUD_AI_STORAGE_KEY = 'uniboostCloudAi';

export interface CloudAiConfig {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  savedAt: number;
}

/** Valida quanto letto dallo storage: qualunque forma inattesa vale "nessun modello". */
export const parseCloudConfig = (raw: unknown): CloudAiConfig | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const { provider, model, apiKey, savedAt } = raw as Partial<Record<keyof CloudAiConfig, unknown>>;
  if (!isAiProviderId(provider)) return null;
  if (typeof model !== 'string' || !model.trim()) return null;
  if (typeof apiKey !== 'string' || !apiKey.trim()) return null;
  return { provider, model: model.trim(), apiKey: apiKey.trim(), savedAt: typeof savedAt === 'number' ? savedAt : 0 };
};

/** Ultimi caratteri della chiave, per riconoscerla senza mostrarla. */
export const maskApiKey = (key: string): string => (key.length > 8 ? `…${key.slice(-4)}` : '…');

export interface AiModelInfo {
  id: string;
  label?: string;
}

// ─── Conversazioni ───────────────────────────────────────────────────────────
// Google e OpenAI tengono la conversazione sul server; per Claude la tiene il
// service worker. In tutti i casi il panel conserva solo un id, a cui
// anteponiamo fornitore e modello: se cambiano, l'id non vale più e la
// conversazione riparte con il contesto della lezione.

const THREAD_SEPARATOR = '|';

export const formatThreadId = (config: Pick<CloudAiConfig, 'provider' | 'model'>, rawId: string): string =>
  [config.provider, config.model, rawId].join(THREAD_SEPARATOR);

/** Id del fornitore se la conversazione è stata aperta con lo stesso fornitore e modello. */
export const parseThreadId = (
  threadId: string,
  config: Pick<CloudAiConfig, 'provider' | 'model'>,
): string | null => {
  const prefix = `${config.provider}${THREAD_SEPARATOR}${config.model}${THREAD_SEPARATOR}`;
  return threadId.startsWith(prefix) && threadId.length > prefix.length ? threadId.slice(prefix.length) : null;
};
