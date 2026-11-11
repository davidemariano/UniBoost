// ─── Modello dati condiviso tra content script, side panel e background ──────
// Il content script è l'unico a toccare il DOM dell'LMS: espone al panel solo
// oggetti serializzabili (niente riferimenti a nodi HTML).

export type LessonKind = 'video' | 'obiettivi' | 'test' | 'dispensa';

export type PlaybackFilter = 'ALL' | 'INCOMPLETE' | 'VIDEO_ONLY';

export interface LessonDTO {
  id: number;
  /** Titolo integrale della pillola (mai troncato). */
  title: string;
  /** Titolo integrale della sezione/modulo che contiene la pillola. */
  moduleName: string;
  /** Numero del modulo così come appare nell'LMS ("01", "02", …). */
  moduleNumber: string;
  /** Progressivo della pillola dentro il modulo ("01", "02", …). */
  pillowNumber: string;
  durationMs: number | null;
  completionPercent: number;
  kind: LessonKind;
  /** Nome file suggerito per i download (sanificato). */
  filename: string;
  hasMediaLink: boolean;
  /** true quando il testo dei sottotitoli è memorizzato in locale. */
  hasTranscript: boolean;
}

// ─── Test di fine lezione ────────────────────────────────────────────────────

export interface QuizOption {
  lettera: string;
  testo: string;
}

export interface QuizQuestion {
  numero: number;
  testo: string;
  opzioni: QuizOption[];
}

/** Quiz estratto dalla pagina. Non contiene mai la risposta selezionata:
 *  il chatbot non deve poterla scambiare per la soluzione. */
export interface QuizExtraction {
  moduleName: string;
  moduleNumber: string;
  url: string;
  corso: string | null;
  numeroLezione: string | null;
  domande: QuizQuestion[];
}

export interface TranscriptBundle {
  /** Testo unito delle pillole che compongono la lezione. */
  text: string;
  lessons: number;
  /** Titoli delle pillole effettivamente incluse. */
  titles: string[];
  missing: string[];
}

export interface TaskState {
  kind: 'scan' | 'slides' | 'harvest' | 'transcripts' | 'test';
  label: string;
  current: number;
  total: number;
  startedAt: number;
}

export interface PlaybackState {
  isPlaying: boolean;
  filter: PlaybackFilter;
  /** Id delle pillole in coda, nell'ordine di riproduzione. */
  queueIds: number[];
  queueIndex: number;
  currentLessonId: number | null;
  /** Timestamp (ms epoch) in cui è previsto il passaggio alla pillola dopo. */
  currentEndsAt: number | null;
}

export interface MediaStats {
  slides: number;
  mediaLinks: number;
  /** Pillole video con il testo dei sottotitoli in memoria, sul totale. */
  transcripts: number;
  transcriptsTotal: number;
  /** Pillole verificate che sulla piattaforma non hanno sottotitoli. */
  transcriptsUnavailable: number;
}

export interface LmsState {
  /** true quando il content script è agganciato a una pagina dell'LMS. */
  attached: boolean;
  platformName: string;
  courseName: string;
  lessons: LessonDTO[];
  scannedAt: number | null;
  totalDurationMs: number;
  completedDurationMs: number;
  playback: PlaybackState;
  task: TaskState | null;
  media: MediaStats;
}

export type LogLevel = 'info' | 'success' | 'warn' | 'error';

export interface LogEntry {
  id: string;
  at: number;
  level: LogLevel;
  text: string;
}

export interface AiContext {
  lessonTitle: string;
  moduleName: string;
  transcript: string;
  pdfUrl: string | null;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  at: number;
}

// ─── Agenda della didattica sincrona ─────────────────────────────────────────

/** Lezione live programmata, in forma serializzabile. */
export interface ScheduledSession {
  /** Chiave stabile: `api-<id>` se arriva dall'API, `page-<impronta>` se letta dalla pagina. */
  key: string;
  /** Id della sessione sull'API dell'ateneo (null se letta dalla pagina). */
  apiId: string | null;
  /** Insegnamento, es. "Sicurezza delle reti e Cyber Security". */
  course: string;
  /** Titolo della lezione, es. "DS11". */
  title: string;
  /** Inizio e fine in ISO 8601, sempre in UTC. */
  start: string;
  end: string;
  teacher: string | null;
}

export type ScheduleSource = 'api' | 'page';

export interface ScheduleFetch {
  sessions: ScheduledSession[];
  source: ScheduleSource;
  fetchedAt: number;
  /** Elementi ricevuti ma scartati perché senza date valide. */
  skipped: number;
}

export interface Settings {
  filter: PlaybackFilter;
  /** Rimuove automaticamente l'avviso "riproduzione simultanea" dell'LMS. */
  autoDismissWarning: boolean;
  /** Allega trascrizione e dispensa alle domande rivolte ad Ambra. */
  useLessonContext: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  filter: 'ALL',
  autoDismissWarning: true,
  useLessonContext: true,
};

export const emptyState = (): LmsState => ({
  attached: false,
  platformName: 'Universitas Mercatorum',
  courseName: '',
  lessons: [],
  scannedAt: null,
  totalDurationMs: 0,
  completedDurationMs: 0,
  playback: {
    isPlaying: false,
    filter: DEFAULT_SETTINGS.filter,
    queueIds: [],
    queueIndex: 0,
    currentLessonId: null,
    currentEndsAt: null,
  },
  task: null,
  media: { slides: 0, mediaLinks: 0, transcripts: 0, transcriptsTotal: 0, transcriptsUnavailable: 0 },
});
