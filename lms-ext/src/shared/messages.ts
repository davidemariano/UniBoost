// ─── Protocollo di messaggi ──────────────────────────────────────────────────
// panel  → content   : comandi (chrome.tabs.sendMessage)
// content → panel    : eventi di stato e log (chrome.runtime.sendMessage)
// panel  → background: licenza, Gemini, download

import type {
  AiContext,
  LmsState,
  LogEntry,
  PlaybackFilter,
  QuizExtraction,
  ScheduleFetch,
  Settings,
  TranscriptBundle,
} from './types';

export const LMS_HOST = 'lms.mercatorum.multiversity.click';
export const LMS_URL = `https://${LMS_HOST}/`;
export const PREMIUM_CHECKOUT_URL =
  'https://uniboostpremium.lemonsqueezy.com/checkout/buy/158c810f-f81f-4db9-8996-f0ffb1952647';

/** Pagina delle lezioni live: è anche il link inserito in ogni evento del calendario. */
export const LMS_CLASS_URL = `${LMS_URL}class`;
/** Elenco delle lezioni programmate, letto quando l'API non risponde. */
export const SCHEDULE_PAGE_URL = `${LMS_CLASS_URL}?caller=scheduled`;

/** Cartella dei download liberi: le dispense restano nel piano gratuito. */
export const FREE_DOWNLOAD_PREFIX = 'UniBoost_Dispense/';
/** Anche i file .ics dell'agenda sono gratuiti. */
export const CALENDAR_DOWNLOAD_PREFIX = 'UniBoost_Calendario/';

/** Cosa sblocca la licenza, in un unico posto: UI e documentazione allineate. */
export const PREMIUM_FEATURES = [
  'Download dei video delle lezioni',
  'Download dei sottotitoli in TXT',
  'Preparazione al test di fine lezione',
  'Ambra con Gemini Cloud: risposte più accurate e contesto completo',
] as const;

export type PanelCommand =
  | { type: 'PING' }
  | { type: 'GET_STATE' }
  | { type: 'SCAN' }
  | { type: 'EXPAND_ALL' }
  | { type: 'START'; fromLessonId?: number | null }
  | { type: 'PAUSE' }
  | { type: 'SKIP' }
  | { type: 'OPEN_LESSON'; lessonId: number }
  | { type: 'APPLY_SETTINGS'; settings: Settings }
  | { type: 'SET_FILTER'; filter: PlaybackFilter }
  | { type: 'DOWNLOAD_SLIDES' }
  | { type: 'HARVEST_MEDIA'; media: 'video' | 'subs' }
  | { type: 'CANCEL_TASK' }
  | { type: 'GET_AI_CONTEXT' }
  /** Scarica e salva in locale il testo dei sottotitoli di tutta la materia. */
  | { type: 'MEMORIZE_TRANSCRIPTS'; retry?: boolean }
  /** Apre la lezione da una sua pillola, clicca "Esegui" ed estrae le domande. */
  | { type: 'OPEN_TEST'; lessonId: number }
  /** Testo dei sottotitoli già memorizzati per le pillole indicate. */
  | { type: 'GET_TRANSCRIPTS'; lessonIds: number[] }
  /** Scarica dall'API dell'LMS tutte le lezioni live programmate. */
  | { type: 'FETCH_SCHEDULE' }
  /** Ripiego: scorre la pagina «Lezioni programmate» fino in fondo e ne legge le lezioni. */
  | { type: 'READ_SCHEDULE_PAGE' };

export type CommandResult =
  | {
      ok: true;
      state?: LmsState;
      context?: AiContext;
      quiz?: QuizExtraction;
      transcript?: TranscriptBundle;
      schedule?: ScheduleFetch;
    }
  | { ok: false; error: string };

export type ContentEvent =
  | { type: 'UNIBOOST_STATE'; state: LmsState }
  | { type: 'UNIBOOST_LOG'; entry: LogEntry };

export type BackgroundRequest =
  | { type: 'DOWNLOAD_FILE'; url: string; filename: string }
  | { type: 'CHECK_PREMIUM' }
  | { type: 'VERIFY_PREMIUM_LICENSE'; key: string }
  | { type: 'OPEN_LMS' };

// ─── Stream del tutor Ambra (porta long-lived panel ↔ service worker) ────────

export const AMBRA_PORT = 'uniboost-ambra';

export interface AmbraAsk {
  type: 'ASK';
  prompt: string;
  systemInstruction?: string;
  /** Id dell'interazione precedente: la cronologia resta sul server. */
  previousInteractionId?: string | null;
}

export type AmbraStreamEvent =
  | { type: 'CHUNK'; text: string }
  | { type: 'DONE'; interactionId: string }
  | { type: 'ERROR'; error: string; retryWithoutState?: boolean };

export const isContentEvent = (msg: unknown): msg is ContentEvent =>
  typeof msg === 'object' &&
  msg !== null &&
  ((msg as ContentEvent).type === 'UNIBOOST_STATE' || (msg as ContentEvent).type === 'UNIBOOST_LOG');

/** true se l'URL appartiene all'LMS su cui l'estensione sa operare. */
export const isLmsUrl = (url?: string | null): boolean => !!url && url.includes(LMS_HOST);

const parseLmsUrl = (url?: string | null): URL | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.hostname === LMS_HOST ? parsed : null;
  } catch {
    return null;
  }
};

/** true sulla pagina delle lezioni live (qualunque scheda: programmate, passate…). */
export const isClassPageUrl = (url?: string | null): boolean => {
  const parsed = parseLmsUrl(url);
  return !!parsed && /^\/class\/?$/.test(parsed.pathname);
};

/** true solo sull'elenco delle lezioni programmate. */
export const isSchedulePageUrl = (url?: string | null): boolean =>
  isClassPageUrl(url) && parseLmsUrl(url)?.searchParams.get('caller') === 'scheduled';
