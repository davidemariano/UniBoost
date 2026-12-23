// ─── Gemini Nano: Ambra sul dispositivo ──────────────────────────────────────
// Prompt API di Chrome (`LanguageModel`): stabile nelle estensioni da Chrome
// 138 ed esposta solo alle finestre, quindi vive nel side panel e non nel
// service worker. Il modello si scarica una volta e Chrome avvia il download
// solo dopo un gesto dell'utente.

import type { ChatMessage } from '../shared/types';
import type { NanoSystemPrompt } from '../shared/prompts';
import { toPlainText } from '../shared/plain-text';
import type { AmbraResult } from './ai';
import { previewStream } from './ai';
import { hasExtensionApis } from './bridge';
import { isShowcase } from './mock';

/** Prima versione di Chrome con la Prompt API stabile nelle estensioni. */
export const NANO_MIN_CHROME = 138;

// ─── Tipi minimi della Prompt API ────────────────────────────────────────────

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface PromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ExpectedIO {
  type: 'text';
  languages?: string[];
}

interface LanguageOptions {
  expectedInputs?: ExpectedIO[];
  expectedOutputs?: ExpectedIO[];
}

interface CreateOptions extends LanguageOptions {
  initialPrompts?: PromptMessage[];
  monitor?: (monitor: EventTarget) => void;
}

interface NanoSession {
  promptStreaming(input: string): ReadableStream<string>;
  destroy(): void;
  // Chrome ha rinominato la contabilità del contesto: si leggono entrambe le versioni.
  readonly contextWindow?: number;
  measureContextUsage?(input: string): Promise<number>;
  readonly inputQuota?: number;
  measureInputUsage?(input: string): Promise<number>;
}

interface LanguageModelApi {
  availability(options?: LanguageOptions): Promise<Availability>;
  create(options?: CreateOptions): Promise<NanoSession>;
}

const getApi = (): LanguageModelApi | null => {
  const api = (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
  return api && typeof api.create === 'function' ? api : null;
};

// ─── Browser ─────────────────────────────────────────────────────────────────

export interface BrowserInfo {
  /** Google Chrome, non Edge, Brave, Opera…: gli altri non includono Gemini Nano. */
  isChrome: boolean;
  version: number | null;
  mobile: boolean;
}

interface UaData {
  brands?: { brand: string; version: string }[];
  mobile?: boolean;
}

export const readBrowser = (): BrowserInfo => {
  const ua = navigator.userAgent;
  const data = (navigator as Navigator & { userAgentData?: UaData }).userAgentData;
  const brands = data?.brands ?? [];
  const chrome = brands.find((b) => b.brand === 'Google Chrome');
  const version = Number.parseInt(chrome?.version ?? /Chrome\/(\d+)/.exec(ua)?.[1] ?? '', 10);
  return {
    isChrome: brands.length > 0 ? !!chrome : /Chrome\//.test(ua) && !/Edg\/|OPR\//.test(ua),
    version: Number.isFinite(version) ? version : null,
    mobile: data?.mobile ?? /Android|iPhone|iPad/.test(ua),
  };
};

// ─── Disponibilità ───────────────────────────────────────────────────────────

export type NanoState =
  | 'checking'
  /** Non è Google Chrome per computer. */
  | 'unsupported'
  /** Chrome precedente alla 138. */
  | 'outdated'
  /** Chrome recente ma senza Prompt API: spenta dai flag o dai criteri aziendali. */
  | 'disabled'
  /** Il dispositivo non soddisfa i requisiti (spazio, memoria, scheda video). */
  | 'unavailable'
  | 'downloadable'
  | 'downloading'
  | 'available';

export interface NanoStatus {
  state: NanoState;
  /** true quando Chrome dichiara l'italiano tra le lingue supportate. */
  italian: boolean;
  browser: BrowserInfo;
}

const ITALIAN: LanguageOptions = {
  expectedInputs: [{ type: 'text', languages: ['it'] }],
  expectedOutputs: [{ type: 'text', languages: ['it'] }],
};

/** Senza lingue dichiarate Chrome accetta comunque l'italiano (con un avviso in console). */
const languageOptions = (italian: boolean): LanguageOptions => (italian ? ITALIAN : {});

const availabilityOf = async (api: LanguageModelApi, options: LanguageOptions): Promise<Availability> => {
  try {
    return await api.availability(options);
  } catch {
    return 'unavailable';
  }
};

// In anteprima (`npm run dev`) si può forzare uno stato per lavorare sulla guida,
// es. localStorage.setItem('uniboost-preview-nano', 'downloadable').
const PREVIEW_KEY = 'uniboost-preview-nano';
const PREVIEW_STATES: NanoState[] = [
  'unsupported',
  'outdated',
  'disabled',
  'unavailable',
  'downloadable',
  'downloading',
  'available',
];

const previewState = (): NanoState | null => {
  if (hasExtensionApis()) return null;
  try {
    const forced = localStorage.getItem(PREVIEW_KEY) as NanoState | null;
    return forced && PREVIEW_STATES.includes(forced) ? forced : null;
  } catch {
    return null;
  }
};

export const checkNano = async (): Promise<NanoStatus> => {
  const browser = readBrowser();
  const forced = previewState();
  if (forced) return { state: forced, italian: false, browser };

  const api = getApi();
  if (!api) {
    const state: NanoState =
      !browser.isChrome || browser.mobile
        ? 'unsupported'
        : browser.version !== null && browser.version < NANO_MIN_CHROME
          ? 'outdated'
          : 'disabled';
    return { state, italian: false, browser };
  }

  // L'italiano non è ancora tra le lingue ufficiali: appena Chrome lo aggiunge
  // viene dichiarato da solo, altrimenti si chiede il modello senza lingua.
  const italian = await availabilityOf(api, ITALIAN);
  if (italian !== 'unavailable') return { state: italian, italian: true, browser };
  return { state: await availabilityOf(api, {}), italian: false, browser };
};

// ─── Download ────────────────────────────────────────────────────────────────

/** Frazione 0..1: le versioni recenti di Chrome la danno così, le prime in byte. */
const progressOf = (event: Event): number => {
  const { loaded = 0, total = 1 } = event as Event & { loaded?: number; total?: number };
  return Math.min(1, total > 1 ? loaded / total : loaded);
};

/** Anteprima: avanzamento finto, poi il modello risulta pronto come dopo un download vero. */
const simulateDownload = async (onProgress: (fraction: number) => void) => {
  for (let step = 1; step <= 10; step += 1) {
    await new Promise((r) => setTimeout(r, 250));
    onProgress(step / 10);
  }
  try {
    localStorage.setItem(PREVIEW_KEY, 'available');
  } catch {
    /* anteprima senza localStorage */
  }
};

/**
 * Scarica il modello, o si aggancia al download in corso, riportando
 * l'avanzamento. Va chiamata direttamente nel gestore del clic: `create()`
 * parte prima di qualunque `await`, perché senza gesto dell'utente Chrome
 * rifiuta il download con `NotAllowedError`.
 */
export const downloadNano = async (italian: boolean, onProgress: (fraction: number) => void): Promise<void> => {
  const api = getApi();
  if (!api) {
    if (!hasExtensionApis()) return simulateDownload(onProgress);
    throw new DOMException('Prompt API non disponibile', 'NotSupportedError');
  }
  const session = await api.create({
    ...languageOptions(italian),
    monitor(monitor) {
      monitor.addEventListener('downloadprogress', (event) => onProgress(progressOf(event)));
    },
  });
  session.destroy();
};

export const describeNanoError = (err: unknown): string => {
  switch (err instanceof DOMException ? err.name : '') {
    case 'NotAllowedError':
      return 'Chrome ha bloccato Gemini Nano: premi di nuovo il pulsante. Se succede ancora, può essere disattivato dai criteri del computer.';
    case 'QuotaExceededError':
      return 'Il testo è troppo lungo per Gemini Nano: prova con una domanda più breve.';
    case 'NotSupportedError':
      return 'Gemini Nano non è disponibile su questo dispositivo.';
    case 'NetworkError':
      return 'Download del modello interrotto: controlla la connessione e riprova.';
    case 'AbortError':
      return 'Operazione annullata.';
    case 'InvalidStateError':
      return 'La sessione di Gemini Nano è scaduta: riprova.';
    default:
      return err instanceof Error && err.message ? err.message : 'Gemini Nano non ha risposto: riprova.';
  }
};

// ─── Conversazione ───────────────────────────────────────────────────────────

/** Parte della finestra di contesto per il prompt di sistema (regole + lezione). */
const SYSTEM_SHARE = 0.45;
/** Parte per la cronologia ricaricata quando la sessione va ricreata. */
const HISTORY_SHARE = 0.25;
/** Stima prudente quando Chrome non sa misurare: in italiano un token vale 3-4 caratteri. */
const CHARS_PER_TOKEN = 3;
/** Finestra di ripiego se Chrome non la dichiara. */
const FALLBACK_WINDOW = 4096;

const windowOf = (session: NanoSession): number =>
  session.contextWindow ?? session.inputQuota ?? FALLBACK_WINDOW;

const estimate = (text: string): number => Math.ceil(text.length / CHARS_PER_TOKEN);

const measure = async (session: NanoSession, text: string): Promise<number> => {
  const measurer = session.measureContextUsage ?? session.measureInputUsage;
  if (!measurer) return estimate(text);
  try {
    return await measurer.call(session, text);
  } catch {
    return estimate(text);
  }
};

/** Il prompt di sistema più ricco che sta in `maxTokens`, misurato da Chrome. */
const fitSystem = async (
  probe: NanoSession,
  build: (maxChars: number) => NanoSystemPrompt,
  maxTokens: number,
): Promise<NanoSystemPrompt> => {
  let prompt = build(Number.POSITIVE_INFINITY);
  let tokens = await measure(probe, prompt.text);
  for (let attempt = 0; tokens > maxTokens && attempt < 4; attempt += 1) {
    // Proporzione caratteri/token osservata, con un margine che cresce a ogni giro.
    const chars = Math.floor(prompt.text.length * (maxTokens / tokens) * (0.95 - attempt * 0.1));
    prompt = build(chars);
    tokens = await measure(probe, prompt.text);
  }
  return tokens <= maxTokens ? prompt : build(0);
};

/** Le risposte fallite e le domande che le hanno provocate non servono al modello. */
const usableHistory = (messages: ChatMessage[]): ChatMessage[] =>
  messages.filter(
    (message, index) => !message.failed && !(message.role === 'user' && messages[index + 1]?.failed),
  );

/** Gli ultimi scambi che stanno in `maxTokens`, a partire da una domanda. */
const fitHistory = (messages: ChatMessage[], maxTokens: number): PromptMessage[] => {
  const kept: PromptMessage[] = [];
  let used = 0;
  const usable = usableHistory(messages);
  for (let i = usable.length - 1; i >= 0; i -= 1) {
    used += estimate(usable[i].text) + 4;
    if (used > maxTokens) break;
    kept.unshift({ role: usable[i].role, content: usable[i].text });
  }
  while (kept[0]?.role === 'assistant') kept.shift();
  return kept;
};

interface LiveChat {
  id: string;
  session: NanoSession;
  system: NanoSystemPrompt;
}

/** Una sola conversazione viva per volta: la memoria la tiene Chrome. */
let live: LiveChat | null = null;

export const closeNanoChat = () => {
  live?.session.destroy();
  live = null;
};

export interface NanoAsk {
  /** Identifica la conversazione: quando cambia, la sessione si ricrea. */
  id: string;
  italian: boolean;
  /** Prompt di sistema entro `maxChars` caratteri. */
  buildSystem: (maxChars: number) => NanoSystemPrompt;
  /** Messaggi già scambiati in questa conversazione, per ricostruirne la memoria. */
  history: ChatMessage[];
  question: string;
  /** Riceve il testo accumulato finora, già ripulito. */
  onChunk: (text: string) => void;
}

export interface NanoResult extends AmbraResult {
  /** Materiale della lezione entrato nel prompt di sistema. */
  system?: NanoSystemPrompt;
}

const openChat = async (
  api: LanguageModelApi,
  { id, italian, buildSystem, history }: NanoAsk,
): Promise<LiveChat> => {
  if (live?.id === id) return live;
  closeNanoChat();

  const options = languageOptions(italian);
  // Sessione di prova: serve solo a leggere la finestra e a misurare il materiale.
  const probe = await api.create(options);
  let contextWindow: number;
  let system: NanoSystemPrompt;
  try {
    contextWindow = windowOf(probe);
    system = await fitSystem(probe, buildSystem, Math.floor(contextWindow * SYSTEM_SHARE));
  } finally {
    probe.destroy();
  }

  const systemPrompt: PromptMessage = { role: 'system', content: system.text };
  const create = (initialPrompts: PromptMessage[]) => api.create({ ...options, initialPrompts });
  let session: NanoSession;
  try {
    session = await create([systemPrompt, ...fitHistory(history, Math.floor(contextWindow * HISTORY_SHARE))]);
  } catch (err) {
    if (!(err instanceof DOMException && err.name === 'QuotaExceededError')) throw err;
    // La stima della cronologia era troppo ottimista: si riparte dalla sola lezione.
    session = await create([systemPrompt]);
  }
  live = { id, session, system };
  return live;
};

/**
 * Domanda ad Ambra con Gemini Nano. La memoria della conversazione resta nella
 * sessione di Chrome: quando si riempie, Chrome scarta gli scambi più vecchi ma
 * mai il prompt di sistema, che porta il materiale della lezione.
 */
export const askNano = async (ask: NanoAsk): Promise<NanoResult> => {
  const api = getApi();
  if (!api) {
    if (!hasExtensionApis()) {
      const reply = await previewStream(ask.onChunk);
      // Vetrina: la nota sotto la chat riporta il materiale che Nano legge di solito.
      return isShowcase() ? { ...reply, system: { text: '', transcript: 'partial', pdf: 'full' } } : reply;
    }
    return { text: '', error: 'Gemini Nano non è disponibile in questo Chrome.' };
  }

  let raw = '';
  try {
    const chat = await openChat(api, ask);
    const reader = chat.session.promptStreaming(ask.question).getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      raw += value;
      ask.onChunk(toPlainText(raw));
    }
    return { text: toPlainText(raw), system: chat.system };
  } catch (err) {
    // Sessione non più affidabile: alla prossima domanda si ricrea dalla cronologia.
    closeNanoChat();
    return { text: toPlainText(raw), error: describeNanoError(err) };
  }
};
