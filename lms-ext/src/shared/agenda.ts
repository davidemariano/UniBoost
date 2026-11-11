// ─── Agenda della didattica sincrona: logica pura ────────────────────────────
// Niente DOM e niente API di Chrome: qui si interpretano le risposte dell'API e
// i testi letti dalla pagina, si filtrano le lezioni e si tiene traccia di
// quelle già esportate. Tutto è verificabile con `node --test`.

import type { IcsEvent } from './ics';
import type { ScheduledSession } from './types';

/** Fuso dell'ateneo: vale per le date dell'API che arrivano senza fuso. */
export const SCHEDULE_TIMEZONE = 'Europe/Rome';

/** Nome proposto per il calendario che riceve le lezioni. */
export const CALENDAR_NAME = 'Mercatorum – Lezioni live';

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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

/** Impronta corso|titolo|inizio: riconosce la stessa lezione letta da fonti diverse. */
export const contentKey = (course: string, title: string, start: string): string =>
  `${plain(course)}|${plain(title)}|${start}`;

// ─── Fusi orari ──────────────────────────────────────────────────────────────

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();

/** L'ora "da orologio" che `instant` ha nel fuso indicato, espressa come se fosse UTC. */
const wallClockAsUtc = (instant: number, timeZone: string): number => {
  let format = zoneFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    zoneFormatters.set(timeZone, format);
  }
  const parts = format.formatToParts(new Date(instant));
  const pick = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(pick('year'), pick('month') - 1, pick('day'), pick('hour'), pick('minute'), pick('second'));
};

const resolveZone = (zone: unknown): string => {
  if (typeof zone !== 'string' || !zone.trim()) return SCHEDULE_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone.trim() });
    return zone.trim();
  } catch {
    return SCHEDULE_TIMEZONE;
  }
};

/** «18:00 del 18/06/2027 a Roma» → istante UTC, ora legale compresa. */
export const zonedTimeToUtc = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
  timeZone: string = SCHEDULE_TIMEZONE,
): Date | null => {
  if (hour > 23 || minute > 59 || second > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(wall);
  // Scarta le date inesistenti ("31 giugno") invece di farle slittare.
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  try {
    const offsetAt = (instant: number) => wallClockAsUtc(instant, timeZone) - Math.floor(instant / 1000) * 1000;
    const guess = wall - offsetAt(wall);
    return new Date(wall - offsetAt(guess));
  } catch {
    return null;
  }
};

interface DayParts {
  year: number;
  month: number;
  day: number;
}

const dayInZone = (date: Date, timeZone: string): DayParts => {
  const wall = new Date(wallClockAsUtc(date.getTime(), timeZone));
  return { year: wall.getUTCFullYear(), month: wall.getUTCMonth() + 1, day: wall.getUTCDate() };
};

// ─── Date dell'API ───────────────────────────────────────────────────────────

const ISO_ZONED_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)$/i;
const ISO_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?$/;
const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const IT_DATE_RE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?)?$/;
const CLOCK_RE = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/;

const normalizeOffset = (offset: string): string => {
  if (/^z$/i.test(offset)) return 'Z';
  const m = offset.match(/^([+-])(\d{2}):?(\d{2})?$/);
  return m ? `${m[1]}${m[2]}:${m[3] ?? '00'}` : offset;
};

/**
 * Interpreta una data dell'API: ISO con fuso, ISO senza fuso (ora di Roma),
 * epoch in secondi o millisecondi, «18/06/2027 18:00», un oggetto con fuso
 * (`{ dateTime, timeZone }` o il DateTime di PHP `{ date, timezone }`), oppure
 * solo «18:00» quando il giorno arriva da un altro campo.
 */
export const parseApiDate = (
  value: unknown,
  day: DayParts | null = null,
  timeZone: string = SCHEDULE_TIMEZONE,
): Date | null => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value > 1e12) return new Date(value);
    if (value > 1e9) return new Date(value * 1000);
    return null;
  }
  if (isRecord(value)) {
    const inner = value.dateTime ?? value.date_time ?? value.datetime ?? value.date;
    if (typeof inner !== 'string' && typeof inner !== 'number') return null;
    return parseApiDate(inner, day, resolveZone(value.timeZone ?? value.timezone ?? value.time_zone ?? timeZone));
  }
  if (typeof value !== 'string') return null;

  const text = value.trim();
  let m = text.match(ISO_ZONED_RE);
  if (m) {
    const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}${normalizeOffset(m[7])}`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  m = text.match(ISO_LOCAL_RE);
  if (m) return zonedTimeToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), timeZone);
  m = text.match(IT_DATE_RE);
  if (m && m[4] !== undefined) return zonedTimeToUtc(+m[3], +m[2], +m[1], +m[4], +m[5], 0, timeZone);
  m = text.match(CLOCK_RE);
  if (m && day) return zonedTimeToUtc(day.year, day.month, day.day, +m[1], +m[2], +(m[3] ?? 0), timeZone);
  return null;
};

/** Giorno di calendario da un valore "solo data" («2027-06-18», «18/06/2027»). */
const parseDayOnly = (value: unknown): DayParts | null => {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  let m = text.match(ISO_DAY_RE);
  if (m) return { year: +m[1], month: +m[2], day: +m[3] };
  m = text.match(IT_DATE_RE);
  if (m && m[4] === undefined) return { year: +m[3], month: +m[2], day: +m[1] };
  return null;
};

// ─── Sessioni dall'API ───────────────────────────────────────────────────────
// Il formato della risposta non è documentato: i campi si cercano per nome tra
// le varianti più comuni. Se cambia, basta aggiornare questi elenchi.

const ID_KEYS = ['id', '_id', 'uuid', 'session_id', 'sessionId', 'class_session_id', 'classSessionId'];
const START_KEYS = [
  'start', 'start_date', 'startDate', 'start_at', 'startAt', 'starts_at', 'startsAt', 'start_datetime',
  'startDateTime', 'start_time', 'startTime', 'date_start', 'dateStart', 'begin', 'begin_at', 'beginAt',
  'begins_at', 'from', 'scheduled_at', 'scheduledAt', 'scheduled_start', 'scheduledStart', 'data_inizio',
  'inizio', 'ora_inizio',
];
const END_KEYS = [
  'end', 'end_date', 'endDate', 'end_at', 'endAt', 'ends_at', 'endsAt', 'end_datetime', 'endDateTime',
  'end_time', 'endTime', 'date_end', 'dateEnd', 'finish', 'finish_at', 'finishAt', 'to', 'scheduled_end',
  'scheduledEnd', 'data_fine', 'fine', 'ora_fine',
];
const DAY_KEYS = ['date', 'day', 'session_date', 'sessionDate', 'giorno'];
const DURATION_KEYS = ['duration', 'duration_minutes', 'durationMinutes', 'durata'];
const ZONE_KEYS = ['timezone', 'time_zone', 'timeZone', 'tz'];
const NAME_KEYS = ['name', 'title', 'label', 'nome', 'titolo', 'denominazione', 'description', 'descrizione'];
const COURSE_TEXT_KEYS = [
  'course_name', 'courseName', 'course_title', 'courseTitle', 'teaching_name', 'teachingName', 'subject_name',
  'subjectName', 'class_name', 'className', 'insegnamento', 'materia', 'corso',
];
const COURSE_OBJECT_KEYS = [
  'course', 'corso', 'teaching', 'insegnamento', 'subject', 'materia', 'class', 'classroom', 'class_room',
  'virtual_class', 'virtualClass',
];
/** Contenitori che rimandano al corso: se lo citano, vince il nome del corso. */
const CLASS_KEYS = new Set(['class', 'classroom', 'class_room', 'virtual_class', 'virtualClass']);
const TITLE_KEYS = ['title', 'name', 'topic', 'titolo', 'nome', 'label', 'subject', 'argomento', 'description', 'descrizione'];
const TEACHER_KEYS = [
  'teacher', 'teachers', 'professor', 'professors', 'docente', 'docenti', 'lecturer', 'lecturers', 'speaker',
  'tutor', 'host',
];
const NOT_TIMES = new Set([...COURSE_OBJECT_KEYS, ...TEACHER_KEYS]);

const MAX_TEXT = 300;
const MAX_TITLE = 200;
const MAX_DURATION_MS = 16 * 3600_000;
const LIST_KEYS = ['data', 'items', 'results', 'sessions', 'rows', 'records', 'list', 'content', 'docs', 'elements', 'payload', 'result'];

const asText = (value: unknown): string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= MAX_TEXT ? clean(value) : '';

const firstText = (obj: Json, keys: readonly string[]): string => {
  for (const key of keys) {
    const value = asText(obj[key]);
    if (value) return value;
  }
  return '';
};

const firstValue = (obj: Json, keys: readonly string[]): unknown => {
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

const nameOf = (value: unknown): string =>
  typeof value === 'string' ? asText(value) : isRecord(value) ? firstText(value, NAME_KEYS) : '';

const courseOf = (item: Json): string => {
  const direct = firstText(item, COURSE_TEXT_KEYS);
  if (direct) return direct;
  for (const key of COURSE_OBJECT_KEYS) {
    const value = item[key];
    if (isRecord(value)) {
      const nested = CLASS_KEYS.has(key)
        ? nameOf(value.course) || nameOf(value.teaching) || nameOf(value.insegnamento) || firstText(value, COURSE_TEXT_KEYS)
        : '';
      const own = nested || nameOf(value);
      if (own) return own;
    } else if (key !== 'subject') {
      // "subject" come stringa è più spesso l'argomento che il corso.
      const own = asText(value);
      if (own) return own;
    }
  }
  return '';
};

const titleOf = (item: Json, course: string): string => {
  const courseKey = plain(course);
  for (const key of TITLE_KEYS) {
    const value = asText(item[key]);
    if (value && value.length <= MAX_TITLE && plain(value) !== courseKey) return value;
  }
  return '';
};

const personOf = (value: unknown): string => {
  if (typeof value === 'string') return asText(value);
  if (!isRecord(value)) return '';
  const full = firstText(value, ['full_name', 'fullName', 'fullname', 'display_name', 'displayName', 'name']);
  if (full) return full;
  const first = firstText(value, ['first_name', 'firstName', 'firstname', 'given_name', 'givenName', 'nome']);
  const last = firstText(value, ['last_name', 'lastName', 'lastname', 'surname', 'family_name', 'familyName', 'cognome']);
  return clean(`${first} ${last}`);
};

const teacherOf = (item: Json): string | null => {
  for (const key of TEACHER_KEYS) {
    const value = item[key];
    const names = (Array.isArray(value) ? value : [value]).map(personOf).filter(Boolean);
    if (names.length > 0) return [...new Set(names)].join(', ');
  }
  return null;
};

/** Giorno da un campo "solo data", per gli orari che arrivano a parte (start_date + start_time). */
const dayFrom = (obj: Json, keys: readonly string[]): DayParts | null => {
  for (const key of keys) {
    const day = parseDayOnly(obj[key]);
    if (day) return day;
  }
  return null;
};

const timesIn = (obj: Json, zone: string): { start: Date; end: Date } | null => {
  const day = dayFrom(obj, DAY_KEYS) ?? dayFrom(obj, START_KEYS);
  let start: Date | null = null;
  for (const key of [...START_KEYS, ...DAY_KEYS]) {
    start = parseApiDate(obj[key], day, zone);
    if (start) break;
  }
  if (!start) return null;

  const endDay = dayFrom(obj, END_KEYS) ?? day ?? dayInZone(start, zone);
  let end: Date | null = null;
  for (const key of END_KEYS) {
    end = parseApiDate(obj[key], endDay, zone);
    if (end) break;
  }
  if (!end) {
    const amount = Number(firstValue(obj, DURATION_KEYS));
    // Oltre un giorno in minuti non ha senso: allora sono secondi.
    if (Number.isFinite(amount) && amount > 0) end = new Date(start.getTime() + amount * (amount > 1440 ? 1000 : 60000));
  }
  return end ? { start, end } : null;
};

/** Inizio e fine nell'elemento o in un suo sotto-oggetto ({ slot: { start, end } }). */
const timesOf = (item: Json): { start: Date; end: Date } | null => {
  const zone = resolveZone(firstValue(item, ZONE_KEYS));
  const direct = timesIn(item, zone);
  if (direct) return direct;
  for (const [key, value] of Object.entries(item)) {
    if (!isRecord(value) || NOT_TIMES.has(key)) continue;
    const nested = timesIn(value, resolveZone(firstValue(value, ZONE_KEYS) ?? firstValue(item, ZONE_KEYS)));
    if (nested) return nested;
  }
  return null;
};

export const sortSessions = (sessions: readonly ScheduledSession[]): ScheduledSession[] =>
  [...sessions].sort(
    (a, b) => a.start.localeCompare(b.start) || a.course.localeCompare(b.course, 'it') || a.title.localeCompare(b.title, 'it'),
  );

export const dedupeSessions = (sessions: readonly ScheduledSession[]): ScheduledSession[] => {
  const byKey = new Map<string, ScheduledSession>();
  for (const session of sessions) if (!byKey.has(session.key)) byKey.set(session.key, session);
  return [...byKey.values()];
};

/**
 * Elenco delle sessioni in una pagina dell'API: array diretto oppure dentro
 * data/items/results… Restituisce null se la risposta non contiene alcun elenco
 * (formato cambiato o messaggio d'errore), da non confondere con un elenco vuoto.
 */
export const extractItems = (json: unknown, depth = 0): Json[] | null => {
  if (Array.isArray(json)) return json.filter(isRecord);
  if (!isRecord(json) || depth > 3) return null;
  for (const key of LIST_KEYS) {
    const value = json[key];
    if (Array.isArray(value)) return value.filter(isRecord);
    if (isRecord(value)) {
      const inner = extractItems(value, depth + 1);
      if (inner) return inner;
    }
  }
  for (const value of Object.values(json)) {
    if (Array.isArray(value) && value.some(isRecord)) return value.filter(isRecord);
  }
  return null;
};

/** Identità di un elemento grezzo, per accorgersi se l'API ripete la stessa pagina. */
export const rawIdentity = (item: Json): string => {
  const id = firstValue(item, ID_KEYS);
  if (typeof id === 'string' || typeof id === 'number') return `id:${id}`;
  try {
    return `json:${hashString(JSON.stringify(item))}`;
  } catch {
    return `json:${Object.keys(item).join(',')}`;
  }
};

/** Struttura di un elemento, solo nomi dei campi (mai i valori): diagnostica un formato nuovo. */
export const describeShape = (item: Json, depth = 0): string[] =>
  Object.entries(item)
    .slice(0, 30)
    .map(([key, value]) =>
      isRecord(value) && depth < 1
        ? `${key}{${describeShape(value, depth + 1).join(',')}}`
        : Array.isArray(value)
          ? `${key}[]`
          : key,
    );

export const mapApiSession = (item: Json): ScheduledSession | null => {
  const times = timesOf(item);
  if (!times) return null;
  const duration = times.end.getTime() - times.start.getTime();
  const year = times.start.getUTCFullYear();
  if (!(duration > 0 && duration <= MAX_DURATION_MS) || year < 2000 || year > 2100) return null;

  const course = courseOf(item);
  const title = titleOf(item, course);
  if (!course && !title) return null;

  const rawId = firstValue(item, ID_KEYS);
  const apiId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  const start = times.start.toISOString();
  return {
    key: apiId ? `api-${apiId}` : `api-${hashString(contentKey(course, title, start))}`,
    apiId: apiId || null,
    course,
    title,
    start,
    end: times.end.toISOString(),
    teacher: teacherOf(item),
  };
};

export interface MappedSessions {
  sessions: ScheduledSession[];
  skipped: number;
  /** Struttura del primo elemento, per i messaggi d'errore. */
  shape: string[];
}

export const mapApiSessions = (items: readonly Json[]): MappedSessions => {
  const sessions: ScheduledSession[] = [];
  let skipped = 0;
  for (const item of items) {
    const session = mapApiSession(item);
    if (session) sessions.push(session);
    else skipped += 1;
  }
  return { sessions: sortSessions(dedupeSessions(sessions)), skipped, shape: items[0] ? describeShape(items[0]) : [] };
};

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
  const hint = clean(titleHint);
  const course = rest[0] ?? '';
  const title = hint || rest[1] || '';
  if (!course && !title) return null;
  return { course, title, start, end };
};

export const sessionFromRow = (row: ParsedScheduleRow): ScheduledSession => {
  const start = row.start.toISOString();
  return {
    key: `page-${hashString(contentKey(row.course, row.title, start))}`,
    apiId: null,
    course: row.course,
    title: row.title,
    start,
    end: row.end.toISOString(),
    teacher: null,
  };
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
    session.teacher && `Docente: ${session.teacher}`,
    `Accedi alla lezione: ${link}`,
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
 * Registra un'esportazione. Riusa l'UID già assegnato alla lezione (anche se era
 * stata letta da un'altra fonte) e aumenta SEQUENCE quando orario o titolo sono
 * cambiati: così il calendario riconosce l'evento invece di duplicarlo.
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
