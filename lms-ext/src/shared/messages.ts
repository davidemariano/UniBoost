// ─── Protocollo di messaggi ──────────────────────────────────────────────────
// panel  → content   : comandi (chrome.tabs.sendMessage)
// content → panel    : eventi di stato e log (chrome.runtime.sendMessage)
// panel  → background: modello cloud, download

import type { AiModelInfo, AiProviderId } from './ai-providers';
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

/** Pagina delle lezioni live: è anche il link inserito in ogni evento del calendario. */
export const LMS_CLASS_URL = `${LMS_URL}class`;
/** Elenco delle lezioni programmate, letto quando l'API non risponde. */
export const SCHEDULE_PAGE_URL = `${LMS_CLASS_URL}?caller=scheduled`;

/** Cartella dei file .ics esportati dall'agenda. */
export const CALENDAR_DOWNLOAD_PREFIX = 'UniBoost_Calendario/';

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
  /** Solo build personale: lo inviano le funzioni da console (src/panel/console-tools.ts). */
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
  /** Verifica una chiave API elencando i modelli del fornitore. */
  | { type: 'AI_LIST_MODELS'; provider: AiProviderId; apiKey: string }
  | { type: 'OPEN_LMS' };

export type ListModelsResult = { ok: true; models: AiModelInfo[] } | { ok: false; error: string };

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

/**
 * Siti ufficiali degli altri atenei del Gruppo Multiversity (Pegaso, San Raffaele
 * Roma). I domini dei loro LMS non sono verificati: si riconoscono per ipotesi le
 * piattaforme su multiversity.click diverse da quelle di Mercatorum.
 */
const OTHER_GROUP_DOMAINS = ['multiversity.click', 'unipegaso.it', 'uniroma5.it'];

/**
 * true se la scheda è su un'altra piattaforma del gruppo, non ancora supportata.
 * Sceglie soltanto il messaggio del pannello: non abilita nulla.
 */
export const isOtherGroupPlatformUrl = (url?: string | null): boolean => {
  if (!url) return false;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  // Ogni host di Mercatorum (sito, video, API) porta a «Apri il portale».
  if (host.includes('mercatorum')) return false;
  return OTHER_GROUP_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
};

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
