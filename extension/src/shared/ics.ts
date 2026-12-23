// ─── Generatore iCalendar (RFC 5545) ─────────────────────────────────────────
// Funzioni pure, senza DOM né API di Chrome. Le righe finiscono con CRLF e sono
// ripiegate a 75 byte senza spezzare i caratteri multibyte; i testi hanno
// l'escape di \ ; , e degli a capo. Gli orari sono in UTC (suffisso Z): Google,
// Apple e Outlook li mostrano nel fuso di chi apre il file, senza bisogno di un
// blocco VTIMEZONE.

export interface IcsEvent {
  /** Identificativo stabile: reimportando, il calendario riconosce l'evento. */
  uid: string;
  start: Date | string;
  end: Date | string;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  /** Revisione dell'evento: va aumentata quando cambiano orario o titolo. */
  sequence?: number;
  /** Promemoria come durate ISO 8601 negative ("-P1D", "-PT1H"). */
  alarms?: readonly string[];
}

export interface IcsCalendar {
  /** Nome proposto per il calendario (Apple lo usa quando ne crea uno nuovo). */
  name: string;
  events: readonly IcsEvent[];
  /** Istante di generazione (DTSTAMP): fissarlo rende l'output deterministico. */
  now?: Date;
}

const CRLF = '\r\n';
const MAX_OCTETS = 75;
const encoder = new TextEncoder();

const toDate = (value: Date | string): Date => (value instanceof Date ? value : new Date(value));

/** 2027-06-18T16:00:00.000Z → 20270618T160000Z */
export const formatUtc = (value: Date | string): string => {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Data non valida: ${String(value)}`);
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
};

/** Escape dei valori TEXT: \ ; , e a capo. */
export const escapeText = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/**
 * Ripiega una riga oltre i 75 byte: le continuazioni iniziano con uno spazio
 * (che conta nei 75). Si itera per code point, quindi un carattere UTF-8 non
 * viene mai diviso tra due righe.
 */
export const foldLine = (line: string): string => {
  if (encoder.encode(line).length <= MAX_OCTETS) return line;

  const parts: string[] = [];
  let current = '';
  let octets = 0;
  let limit = MAX_OCTETS;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (octets + size > limit) {
      parts.push(current);
      current = char;
      octets = size;
      limit = MAX_OCTETS - 1;
    } else {
      current += char;
      octets += size;
    }
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
};

/** UID e URL non devono contenere a capo o caratteri che rompono la riga. */
const safeToken = (value: string): string => value.replace(/[\r\n]/g, '').trim();

const line = (name: string, value: string) => foldLine(`${name}:${value}`);

export const buildIcs = ({ name, events, now = new Date() }: IcsCalendar): string => {
  const stamp = formatUtc(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniBoost//Agenda Multiversity//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    line('X-WR-CALNAME', escapeText(name)),
  ];

  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      line('UID', safeToken(event.uid)),
      `DTSTAMP:${stamp}`,
      `DTSTART:${formatUtc(event.start)}`,
      `DTEND:${formatUtc(event.end)}`,
      line('SUMMARY', escapeText(event.summary)),
    );
    if (event.description) lines.push(line('DESCRIPTION', escapeText(event.description)));
    if (event.location) lines.push(line('LOCATION', escapeText(event.location)));
    if (event.url) lines.push(line('URL', safeToken(event.url)));
    if (event.sequence) lines.push(`SEQUENCE:${Math.max(0, Math.floor(event.sequence))}`);
    lines.push('STATUS:CONFIRMED', 'TRANSP:OPAQUE');

    for (const trigger of event.alarms ?? []) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        line('DESCRIPTION', escapeText(event.summary)),
        `TRIGGER:${trigger}`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join(CRLF) + CRLF;
};

/**
 * Link che apre su Google Calendar un evento già compilato (si salva con un
 * clic). Non accetta promemoria: valgono le notifiche predefinite del calendario.
 */
export const googleCalendarTemplateUrl = (
  event: Pick<IcsEvent, 'summary' | 'start' | 'end' | 'description' | 'location'>,
): string => {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.summary,
    dates: `${formatUtc(event.start)}/${formatUtc(event.end)}`,
  });
  if (event.description) params.set('details', event.description);
  if (event.location) params.set('location', event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};
