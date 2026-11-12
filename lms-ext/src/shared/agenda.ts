// ─── Agenda della didattica sincrona: logica pura ────────────────────────────
// Niente DOM e niente API di Chrome: qui si interpretano le risposte dell'API
// dell'LMS e i testi della pagina «Lezioni programmate», si filtrano le lezioni
// e si tiene traccia di quelle già esportate. Tutto è verificabile con `node --test`.

import type { IcsEvent } from './ics';
import type { ScheduledSession } from './types';

/** Nome proposto per il calendario che riceve le lezioni. */
export const CALENDAR_NAME = 'Multiversity – Lezioni live';

const clean = (value: string): string => value.replace(/\s+/g, ' ').trim();

const pad = (value: number) => String(value).padStart(2, '0');

/** Minuscolo e senza accenti: «Venerdì» → «venerdi». */
export const plain = (value: string): string =>
  clean(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Impronta compatta e stabile di una stringa (cyrb53). */
export const hashString = (value: string): string => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

/** Impronta corso|titolo|inizio: riconosce una lezione già esportata con un'altra chiave. */
export const contentKey = (course: string, title: string, start: string): string =>
  `${plain(course)}|${plain(title)}|${start}`;

export const sortSessions = (sessions: readonly ScheduledSession[]): ScheduledSession[] =>
  [...sessions].sort(
    (a, b) => a.start.localeCompare(b.start) || a.course.localeCompare(b.course, 'it') || a.title.localeCompare(b.title, 'it'),
  );

// ─── Righe della pagina «Lezioni programmate» ────────────────────────────────

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MONTH_ABBR = MONTHS.map((month) => month.slice(0, 3));
// Niente \b: in «Inizio18:00» tra la «o» e l'«1» non c'è confine di parola.
const START_LABEL_RE = /^inizio(?![a-z])/i;
const END_LABEL_RE = /^fine(?![a-z])/i;
const TIME_IN_TEXT_RE = /(\d{1,2})[:.](\d{2})/;
const PURE_TIME_RE = /^\d{1,2}[:.]\d{2}$/;

/** Mese (1–12) da un testo italiano, per esteso o abbreviato («giugno», «giu»). */
export const monthFromText = (value: string): number | null => {
  const words = plain(value).split(/[^a-z]+/).filter(Boolean);
  const full = words.map((word) => MONTHS.indexOf(word)).find((index) => index >= 0);
  if (full !== undefined) return full + 1;
  const short = words.map((word) => MONTH_ABBR.indexOf(word)).filter((index) => index >= 0);
  // «mar» è anche martedì: se compare un altro mese abbreviato, vince quello.
  const best = short.find((index) => index !== 2) ?? short[0];
  return best === undefined ? null : best + 1;
};

export interface ParsedScheduleRow {
  course: string;
  title: string;
  start: Date;
  end: Date;
}

const clockAt = (tokens: readonly string[], from: number, limit: number) => {
  for (let i = from; i < Math.min(from + 2, limit); i += 1) {
    const m = tokens[i].match(TIME_IN_TEXT_RE);
    if (m) return { hour: +m[1], minute: +m[2], index: i };
  }
  return null;
};

/** Anno assente: la prossima occorrenza di quel giorno (tollerando una settimana nel passato). */
const inferYear = (month: number, day: number, today: Date): number => {
  const year = today.getFullYear();
  const candidate = new Date(year, month - 1, day).getTime();
  return candidate < today.getTime() - 7 * 86400_000 ? year + 1 : year;
};

/**
 * Interpreta i testi di una riga, nell'ordine del documento: giorno, giorno della
 * settimana, mese, anno, «Inizio», hh:mm, «Fine», hh:mm, corso (e titolo, se non
 * arriva a parte). Gli orari sono quelli mostrati dalla pagina, nel fuso del browser.
 */
export const parseScheduleTokens = (
  tokens: readonly string[],
  titleHint = '',
  today: Date = new Date(),
): ParsedScheduleRow | null => {
  const iStart = tokens.findIndex((token) => START_LABEL_RE.test(token));
  if (iStart < 1) return null;
  const iEnd = tokens.findIndex((token, i) => i > iStart && END_LABEL_RE.test(token));
  if (iEnd < 0) return null;

  const startClock = clockAt(tokens, iStart, iEnd);
  const endClock = clockAt(tokens, iEnd, tokens.length);
  if (!startClock || !endClock || startClock.hour > 23 || endClock.hour > 23) return null;

  const dateText = tokens.slice(0, iStart).join(' ');
  const dayToken = tokens.slice(0, iStart).find((token) => /^\d{1,2}$/.test(token) && +token >= 1 && +token <= 31);
  const month = monthFromText(dateText);
  if (!dayToken || !month) return null;
  const day = +dayToken;
  const yearMatch = dateText.match(/\b(20\d{2})\b/);
  const year = yearMatch ? +yearMatch[1] : inferYear(month, day, today);

  const start = new Date(year, month - 1, day, startClock.hour, startClock.minute);
  if (start.getMonth() !== month - 1 || start.getDate() !== day) return null;
  const end = new Date(year, month - 1, day, endClock.hour, endClock.minute);
  // Una lezione che supera la mezzanotte finisce il giorno dopo.
  if (end <= start) end.setDate(end.getDate() + 1);

  const rest = tokens.slice(endClock.index + 1).filter((token) => !PURE_TIME_RE.test(token));
  const course = rest[0] ?? '';
  const title = clean(titleHint) || rest[1] || '';
  if (!course && !title) return null;
  return { course, title, start, end };
};

// ─── Lezioni dall'API dell'LMS ───────────────────────────────────────────────
// GET …/student/class/sessions?status=scheduled&offset=N risponde con
// { data: { data: [lezioni], limit, offset, total_records }, code }, dove
// total_records è il numero di lezioni della pagina, non il totale. Ogni lezione
// ha id, name_class, start_class / end_class (ISO in UTC) e courses: [{ code, title }].

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Durata oltre la quale una lezione è sicuramente un dato sbagliato. */
const MAX_LESSON_MS = 16 * 3600_000;

export interface ApiPage {
  items: Json[];
  /** Lezioni per pagina dichiarate dall'API (`data.limit`), se presenti. */
  limit: number | null;
}

/** Le lezioni di una pagina dell'API; null se la risposta non ha il formato atteso. */
export const readApiPage = (json: unknown): ApiPage | null => {
  const outer = isRecord(json) ? json.data : undefined;
  const list = isRecord(outer) && Array.isArray(outer.data) ? outer.data : Array.isArray(outer) ? outer : null;
  if (!list) return null;
  const limit = isRecord(outer) && typeof outer.limit === 'number' && outer.limit > 0 ? outer.limit : null;
  return { items: list.filter(isRecord), limit };
};

/** Identità di una lezione dell'API, per accorgersi se una pagina si ripete. */
export const apiItemId = (item: Json): string =>
  typeof item.id === 'number' || typeof item.id === 'string' ? `id:${item.id}` : `json:${hashString(JSON.stringify(item))}`;

/** Una lezione dell'API nello stesso formato delle righe lette dalla pagina. */
export const rowFromApi = (item: Json): ParsedScheduleRow | null => {
  const start = typeof item.start_class === 'string' ? new Date(item.start_class) : null;
  const end = typeof item.end_class === 'string' ? new Date(item.end_class) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const duration = end.getTime() - start.getTime();
  if (duration <= 0 || duration > MAX_LESSON_MS) return null;

  const courses = Array.isArray(item.courses) ? item.courses : [];
  const titles = courses.map((c) => (isRecord(c) && typeof c.title === 'string' ? clean(c.title) : '')).filter(Boolean);
  // Di norma un solo corso; una lezione condivisa li riporta tutti.
  const course = [...new Set(titles)].join(' / ');
  const title = typeof item.name_class === 'string' ? clean(item.name_class) : '';
  if (!course && !title) return null;
  return { course, title, start, end };
};

/**
 * Lezioni con una chiave stabile, sia che arrivino dall'API sia dalla pagina.
 * Corso + titolo identificano la lezione anche quando l'ateneo ne sposta
 * l'orario («DS11» resta «DS11»), così l'agenda può segnalare «orario
 * cambiato»; se un titolo si ripete nello stesso corso, nella chiave entra anche
 * l'inizio. Le lezioni ripetute vengono unite.
 */
export const sessionsFromRows = (rows: readonly ParsedScheduleRow[]): ScheduledSession[] => {
  const unique = new Map<string, ParsedScheduleRow>();
  for (const row of rows) {
    const id = contentKey(row.course, row.title, row.start.toISOString());
    if (!unique.has(id)) unique.set(id, row);
  }

  const identity = (row: ParsedScheduleRow) => `${plain(row.course)}|${plain(row.title)}`;
  const occurrences = new Map<string, number>();
  for (const row of unique.values()) occurrences.set(identity(row), (occurrences.get(identity(row)) ?? 0) + 1);

  const sessions = [...unique.values()].map((row): ScheduledSession => {
    const start = row.start.toISOString();
    const stable = row.title !== '' && occurrences.get(identity(row)) === 1;
    return {
      key: `page-${hashString(stable ? identity(row) : contentKey(row.course, row.title, start))}`,
      course: row.course,
      title: row.title,
      start,
      end: row.end.toISOString(),
    };
  });
  return sortSessions(sessions);
};

// ─── Filtri e raggruppamenti ─────────────────────────────────────────────────

export interface AgendaFilters {
  /** Corsi da mostrare; vuoto = tutti. */
  courses: string[];
  /** Giorni inclusi («YYYY-MM-DD», fuso del browser); vuoto = nessun limite. */
  from: string;
  to: string;
}

const DAY_INPUT_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const dayBoundary = (value: string, offsetDays: number): number | null => {
  const m = value.match(DAY_INPUT_RE);
  return m ? new Date(+m[1], +m[2] - 1, +m[3] + offsetDays).getTime() : null;
};

export const toDayInput = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const addDays = (date: Date, days: number): Date => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

export const filterSessions = (sessions: readonly ScheduledSession[], filters: AgendaFilters): ScheduledSession[] => {
  const from = filters.from ? dayBoundary(filters.from, 0) : null;
  const to = filters.to ? dayBoundary(filters.to, 1) : null;
  const courses = new Set(filters.courses);
  return sessions.filter((session) => {
    const start = Date.parse(session.start);
    if (from !== null && start < from) return false;
    if (to !== null && start >= to) return false;
    return courses.size === 0 || courses.has(session.course);
  });
};

export const courseCounts = (sessions: readonly ScheduledSession[]): { course: string; count: number }[] => {
  const counts = new Map<string, number>();
  for (const session of sessions) counts.set(session.course, (counts.get(session.course) ?? 0) + 1);
  return [...counts.entries()]
    .map(([course, count]) => ({ course, count }))
    .sort((a, b) => a.course.localeCompare(b.course, 'it'));
};

export interface MonthGroup {
  key: string;
  label: string;
  sessions: ScheduledSession[];
}

/** Raggruppa per mese (nel fuso del browser) un elenco già ordinato per data. */
export const groupByMonth = (sessions: readonly ScheduledSession[]): MonthGroup[] => {
  const groups: MonthGroup[] = [];
  for (const session of sessions) {
    const date = new Date(session.start);
    const key = `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const label = date.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
      group = { key, label: label.charAt(0).toUpperCase() + label.slice(1), sessions: [] };
      groups.push(group);
    }
    group.sessions.push(session);
  }
  return groups;
};

// ─── Contenuto degli eventi ──────────────────────────────────────────────────

/** Prima il corso, poi la lezione: «Sicurezza delle reti e Cyber Security – DS11». */
export const sessionSummary = (session: ScheduledSession): string =>
  [session.course, session.title].filter(Boolean).join(' – ') || 'Lezione live';

export const sessionDescription = (session: ScheduledSession, link: string): string =>
  [
    session.course && `Corso: ${session.course}`,
    session.title && `Lezione: ${session.title}`,
    `Accedi alla lezione: ${link}`,
    // Il test di fine lezione vale i punti premiali: va ricordato proprio lì.
    'A fine lezione non saltare il test: vale punti premiali sul voto d’esame.',
  ]
    .filter(Boolean)
    .join('\n');

export const REMINDERS = [
  { id: '1d', label: '1 giorno prima', trigger: '-P1D' },
  { id: '1h', label: '1 ora prima', trigger: '-PT1H' },
  { id: '15m', label: '15 minuti prima', trigger: '-PT15M' },
] as const;

export type ReminderId = (typeof REMINDERS)[number]['id'];

export const DEFAULT_REMINDERS: ReminderId[] = ['1d', '1h'];

export const isReminderId = (value: unknown): value is ReminderId => REMINDERS.some((r) => r.id === value);

export const reminderTriggers = (ids: readonly ReminderId[]): string[] =>
  REMINDERS.filter((reminder) => ids.includes(reminder.id)).map((reminder) => reminder.trigger);

const FILE_UNSAFE_RE = /[\\/:*?"<>|]+/g;

/** «Lezioni_live_2026-11-11.ics», con il corso se il filtro ne mostra uno solo. */
export const icsFileName = (courses: readonly string[], now: Date): string => {
  const course = courses.length === 1 ? clean(courses[0].replace(FILE_UNSAFE_RE, ' ')).slice(0, 80).trim() : '';
  return `Lezioni_live${course ? `_${course}` : ''}_${toDayInput(now)}.ics`;
};

// ─── Lezioni già esportate ───────────────────────────────────────────────────

export type ExportChannel = 'ics' | 'google';

export interface ExportRecord {
  uid: string;
  /** Orari al momento dell'esportazione: se cambiano, la lezione va riesportata. */
  start: string;
  end: string;
  summary: string;
  content: string;
  sequence: number;
  exportedAt: number;
  via: ExportChannel;
}

/** Lezioni esportate, per chiave della sessione. */
export type ExportRegistry = Record<string, ExportRecord>;

export type ExportStatus = 'new' | 'exported' | 'changed';

/** Le lezioni finite da più di 4 mesi escono dal registro. */
const KEEP_MS = 120 * 86400_000;

export const indexByContent = (registry: ExportRegistry): Map<string, ExportRecord> => {
  const index = new Map<string, ExportRecord>();
  for (const record of Object.values(registry)) index.set(record.content, record);
  return index;
};

export const findExport = (
  session: ScheduledSession,
  registry: ExportRegistry,
  byContent: Map<string, ExportRecord>,
): ExportRecord | null =>
  registry[session.key] ?? byContent.get(contentKey(session.course, session.title, session.start)) ?? null;

export const exportStatus = (
  session: ScheduledSession,
  registry: ExportRegistry,
  byContent: Map<string, ExportRecord>,
): ExportStatus => {
  const record = findExport(session, registry, byContent);
  if (!record) return 'new';
  return record.start === session.start && record.end === session.end ? 'exported' : 'changed';
};

export const uidFor = (key: string): string => `${key.replace(/[^A-Za-z0-9._-]/g, '-')}@uniboost`;

export interface PreparedEvent {
  session: ScheduledSession;
  uid: string;
  sequence: number;
}

/**
 * Registra un'esportazione. Riusa l'UID già assegnato alla lezione e aumenta
 * SEQUENCE quando orario o titolo sono cambiati: così il calendario riconosce
 * l'evento e lo aggiorna invece di duplicarlo.
 */
export const prepareExport = (
  sessions: readonly ScheduledSession[],
  registry: ExportRegistry,
  now: number,
  via: ExportChannel,
): { events: PreparedEvent[]; registry: ExportRegistry } => {
  const byContent = indexByContent(registry);
  const next: ExportRegistry = {};
  for (const [key, record] of Object.entries(registry)) {
    if (Date.parse(record.end) > now - KEEP_MS) next[key] = record;
  }

  const events = sessions.map((session) => {
    const previous = findExport(session, registry, byContent);
    const summary = sessionSummary(session);
    const changed =
      !!previous && (previous.start !== session.start || previous.end !== session.end || previous.summary !== summary);
    const uid = previous?.uid ?? uidFor(session.key);
    const sequence = previous ? previous.sequence + (changed ? 1 : 0) : 0;
    next[session.key] = {
      uid,
      start: session.start,
      end: session.end,
      summary,
      content: contentKey(session.course, session.title, session.start),
      sequence,
      exportedAt: now,
      via,
    };
    return { session, uid, sequence };
  });

  return { events, registry: next };
};

export const toIcsEvents = (
  prepared: readonly PreparedEvent[],
  link: string,
  alarms: readonly string[],
): IcsEvent[] =>
  prepared.map(({ session, uid, sequence }) => ({
    uid,
    sequence,
    start: session.start,
    end: session.end,
    summary: sessionSummary(session),
    description: sessionDescription(session, link),
    location: link,
    url: link,
    alarms,
  }));
