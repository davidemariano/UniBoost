// ─── Lettura del DOM dell'LMS ────────────────────────────────────────────────
// Tutta la fragilità del progetto è concentrata qui: se l'ateneo cambia il
// markup si aggiorna solo questo file.

import type { LessonKind } from '../shared/types';

export const SELECTORS = {
  pillowBox: '.border-t.hover\\:bg-platform-hover-light',
  pillowRow: '.pr-3.py-2.flex.items-center.font-normal.cursor-pointer',
  /** Nodi che possono contenere il titolo della pillola, in ordine di preferenza. */
  pillowTitle: ['.w-full .mb-2', '.mb-2', '.w-full > div:first-child'],
  pillowDuration: '.text-sm.text-platform-gray',
  pillowPercent: '.text-xs.md\\:text-xs',
  accordion: '.bg-white.text-base.border.font-sans.font-semibold',
  accordionButton: '.block.w-11\\/12',
  courseTitle: 'h1.text-lg.line-clamp-2.font-medium',
  lessonList: '.w-full.text-lg.mb-4.overflow-auto',
  slideRow: '.flex.items-center.justify-between.pr-3.py-3.text-base.border-t.font-normal',
  video: 'video#video',
  videoSource: 'video#video source',
  videoTrack: 'video#video track',
  warningModal: '.bg-black\\/20.w-screen.h-screen.fixed.top-0.z-\\[9999\\]',
} as const;

const ELLIPSIS_RE = /\s*(?:\.{2,}|…|·{2,})\s*$/;
const DURATION_RE = /^\d{1,2}:\d{2}$/;
const PERCENT_RE = /\d{1,3}\s*%/;
/** Righe di servizio che accompagnano i titoli (durata, completamento, conteggi). */
const NOISE_RE = /^(?:\d{1,2}:\d{2}|\d{1,3}\s*%|\d+\s*(?:pillole|lezioni|video|min|minuti))$/i;

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Attesa perché l'LMS avvii la pillola e renda disponibili player, link del
 * video e traccia dei sottotitoli. Su connessioni lente i 5 secondi iniziali
 * non bastavano: ora sono 10.
 */
export const MEDIA_READY_MS = 10000;

/** Normalizza gli spazi e rimuove i puntini di sospensione finali. */
const normalize = (raw: string): string =>
  raw
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(ELLIPSIS_RE, '')
    .trim();

/**
 * Restituisce il testo **integrale** di un nodo.
 *
 * L'LMS mostra spesso i titoli accorciati (con i puntini di sospensione) e
 * conserva la versione completa negli attributi `title`/`aria-label`/`data-*`
 * del nodo o del suo contenitore. Qui raccogliamo tutti i candidati e teniamo
 * il più lungo tra quelli coerenti con il testo visibile, così il titolo non
 * viene mai tagliato: né dal markup dell'ateneo, né da noi.
 */
export const readFullText = (el: Element | null | undefined): string => {
  if (!el) return '';

  const visible = normalize(el.textContent ?? '');
  const stem = visible.length > 4 ? visible.slice(0, Math.max(4, Math.floor(visible.length * 0.6))) : visible;

  const candidates: string[] = [];
  const push = (value: string | null | undefined) => {
    if (!value) return;
    const text = normalize(value);
    if (text) candidates.push(text);
  };

  let node: Element | null = el;
  for (let depth = 0; node && depth < 3; depth += 1, node = node.parentElement) {
    push(node.getAttribute('title'));
    push(node.getAttribute('aria-label'));
    push(node.getAttribute('data-title'));
    push(node.getAttribute('data-tooltip'));
    push(node.getAttribute('data-full-title'));
  }
  // textContent legge il DOM grezzo, quindi ignora eventuali tagli via CSS.
  push(visible);

  if (candidates.length === 0) return '';

  // Un titolo accorciato è sempre un prefisso di quello integrale: accettiamo
  // solo i candidati coerenti, per non ereditare etichette di altri elementi.
  const coherent = stem ? candidates.filter((c) => c.includes(stem) || stem.includes(c)) : candidates;
  const pool = coherent.length > 0 ? coherent : [visible];
  return pool.reduce((best, cur) => (cur.length > best.length ? cur : best), '');
};

/** Righe "vere" di un nodo: il testo renderizzato (o, se nascosto, quello grezzo). */
const linesOf = (el: Element): string[] => {
  const rendered = (el as HTMLElement).innerText ?? '';
  const raw = (rendered || el.textContent || '').replace(/↵/g, '\n');
  return raw
    .split('\n')
    .map((line) => normalize(line))
    .filter((line) => line.length > 0);
};

/**
 * Titolo **integrale** di un nodo che contiene anche righe di servizio
 * (durata, percentuale di completamento, conteggi).
 *
 * Prende la prima riga utile come riferimento e, se il markup dell'ateneo la
 * mostra accorciata, recupera la versione completa dagli attributi.
 */
export const readFullTitle = (el: Element | null | undefined): string => {
  if (!el) return '';
  const line = linesOf(el).find((candidate) => !NOISE_RE.test(candidate)) ?? '';
  if (!line) return readFullText(el);

  const stem = line.length > 6 ? line.slice(0, Math.max(6, Math.floor(line.length * 0.6))) : line;
  const attributes: string[] = [];
  let node: Element | null = el;
  for (let depth = 0; node && depth < 3; depth += 1, node = node.parentElement) {
    for (const name of ['title', 'aria-label', 'data-title', 'data-tooltip', 'data-full-title']) {
      const value = node.getAttribute(name);
      if (value) attributes.push(normalize(value));
    }
  }

  const coherent = attributes.filter((value) => value.includes(stem));
  return coherent.reduce((best, cur) => (cur.length > best.length ? cur : best), line);
};

/** Sanifica un segmento di percorso per i download (senza tagliare i titoli mostrati a schermo). */
export const sanitizeSegment = (raw: string, maxLength = 120): string => {
  const clean = raw
    .replace(/[:\\/*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Il filesystem (e chrome.downloads) rifiuta i segmenti troppo lunghi.
  return clean.length > maxLength ? clean.slice(0, maxLength).trim() : clean;
};

/** "12:34" → millisecondi. */
export const parseDuration = (raw: string): number | null => {
  const text = raw.trim();
  if (!DURATION_RE.test(text)) return null;
  const [minutes, seconds] = text.split(':').map(Number);
  if (Number.isNaN(minutes) || Number.isNaN(seconds)) return null;
  return (minutes * 60 + seconds) * 1000;
};

export const getCourseMetadata = () => {
  const platformName = document.title ? document.title.split('-')[0].trim() : 'Universitas Mercatorum';
  const h1 = document.querySelector(SELECTORS.courseTitle);
  const courseName = readFullText(h1) || document.title || 'Corso';
  return { platformName, courseName };
};

export const queryAll = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] =>
  Array.from(root.querySelectorAll<T>(selector));

/** Il contenitore della sezione (accordion) a cui appartiene una pillola. */
export const sectionContainerOf = (el: HTMLElement): HTMLElement | null =>
  (el.offsetParent as HTMLElement | null) ?? el.closest<HTMLElement>(SELECTORS.accordion);

/** Titolo integrale della sezione che contiene la pillola. */
export const readSectionTitle = (row: HTMLElement): string => {
  const container = sectionContainerOf(row);
  if (!container) return '';
  const header = (container.firstElementChild as HTMLElement | null) ?? container;
  // Il titolo sta nel pulsante che apre l'accordion; l'intestazione è il fallback.
  const fromButton = readFullTitle(header.querySelector(SELECTORS.accordionButton));
  if (fromButton) return fromButton;
  return readFullTitle(header);
};

/** Titolo integrale della pillola, ripulito da durata e percentuale. */
export const readPillowTitle = (row: HTMLElement): string => {
  for (const selector of SELECTORS.pillowTitle) {
    const node = row.querySelector<HTMLElement>(selector);
    if (!node) continue;
    const text = readFullTitle(node);
    if (text && !DURATION_RE.test(text) && !PERCENT_RE.test(text)) return text;
  }
  // Fallback: la riga intera, da cui scartiamo durata e percentuale.
  return readFullTitle(row) || 'Titolo non disponibile';
};

export const readCompletionPercent = (box: HTMLElement): number => {
  const node = box.querySelector<HTMLElement>(SELECTORS.pillowPercent);
  if (!node) return 100; // senza indicatore la consideriamo già completata
  const value = parseInt((node.textContent ?? '').replace('%', '').trim(), 10);
  return Number.isNaN(value) ? 100 : Math.max(0, Math.min(100, value));
};

export const readDurationMs = (row: HTMLElement): number | null => {
  const node = row.querySelector<HTMLElement>(SELECTORS.pillowDuration);
  return node ? parseDuration(node.textContent ?? '') : null;
};

export const classifyLesson = (title: string): LessonKind => {
  const lower = title.toLowerCase();
  if (lower.includes('test di fine lezione') || lower.includes('test finale')) return 'test';
  if (lower.includes('obiettivi')) return 'obiettivi';
  if (lower.includes('dispensa')) return 'dispensa';
  return 'video';
};

/** Numero del modulo ("3 - La società…" → "03") e titolo senza numerazione. */
export const splitModuleTitle = (moduleName: string) => {
  const match = moduleName.match(/^(\d+)\s*[-.)]?\s*/);
  const number = match ? match[1].padStart(2, '0') : '00';
  const title = moduleName.replace(/^\d+\s*[-.)]\s*/, '').trim() || moduleName;
  return { number, title };
};

export const scrollLessonIntoView = (row: HTMLElement) => {
  const list = document.querySelector<HTMLElement>(SELECTORS.lessonList);
  const container = sectionContainerOf(row);
  if (list && container) {
    list.scrollTo({ top: container.offsetTop - 100, behavior: 'smooth' });
  } else {
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
};

/** Rimuove il modale "riproduzione simultanea" e riavvia il video se in pausa. */
export const dismissWarningModal = (): boolean => {
  const modal = document.querySelector(SELECTORS.warningModal);
  if (!modal) return false;
  modal.remove();
  const video = document.querySelector<HTMLVideoElement>(SELECTORS.video);
  if (video && video.paused) void video.play().catch(() => undefined);
  return true;
};

export const readCurrentMedia = () => {
  const source = document.querySelector<HTMLSourceElement>(SELECTORS.videoSource);
  const track = document.querySelector<HTMLTrackElement>(SELECTORS.videoTrack);
  const mp4 = source?.src ?? '';
  let trackUrl = '';
  if (track?.src) {
    try {
      trackUrl = decodeURIComponent(track.src);
    } catch {
      trackUrl = track.src;
    }
  }
  return {
    mp4,
    vtt: mp4 ? mp4.replace(/\.mp4(\?.*)?$/i, '.vtt') : '',
    trackUrl,
  };
};

// ─── Lezioni programmate (/class?caller=scheduled) ───────────────────────────
// Ogni riga mostra giorno, giorno della settimana, mese, anno, «Inizio hh:mm»,
// «Fine hh:mm», corso e titolo. Ci agganciamo alle etichette «Inizio»/«Fine» e
// all'ordine dei testi, non alle classi Tailwind, che cambiano a ogni restyling.

const SCHEDULE_LEAVES = 'span, div, p, small, strong, b, dt, dd, label, td, th';
/** «Inizio», «Inizio:» o «Inizio 18:00», ma non un testo che comincia per «Inizio». */
const SCHEDULE_LABEL_RE = /^inizio:?(?:\s*\d{1,2}[:.]\d{2})?$/i;
const SCHEDULE_START_RE = /^inizio(?![a-z])/i;
const SCHEDULE_END_RE = /^fine(?![a-z])/i;
const CLOCK_TEXT_RE = /\d{1,2}[:.]\d{2}/;
const MONTH_HINT_RE = /\b(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)/i;

/** Etichette «Inizio»: una per lezione. */
const scheduleLabels = (root: ParentNode = document): HTMLElement[] =>
  queryAll<HTMLElement>(SCHEDULE_LEAVES, root).filter(
    (el) => el.childElementCount === 0 && SCHEDULE_LABEL_RE.test(normalize(el.textContent ?? '')),
  );

export const countScheduleRows = (): number => scheduleLabels().length;

/** Testi "foglia" di un nodo nell'ordine del documento, indipendenti dal layout. */
export const textTokens = (root: Element): string[] => {
  const tokens: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('script, style, template, noscript')) continue;
    const text = normalize(node.textContent ?? '');
    if (text) tokens.push(text);
  }
  return tokens;
};

/** true se i testi formano una riga intera: data, «Inizio», «Fine» e qualcosa dopo gli orari. */
const looksLikeScheduleRow = (tokens: readonly string[]): boolean => {
  const start = tokens.findIndex((token) => SCHEDULE_START_RE.test(token));
  if (start < 1) return false;
  const end = tokens.findIndex((token, i) => i > start && SCHEDULE_END_RE.test(token));
  if (end < 0) return false;
  const lastClock = tokens.findIndex((token, i) => i >= end && CLOCK_TEXT_RE.test(token));
  return lastClock >= 0 && lastClock < tokens.length - 1 && MONTH_HINT_RE.test(tokens.slice(0, start).join(' '));
};

/** Contenitore di ogni riga: il più piccolo antenato dell'etichetta che la contiene tutta. */
export const findScheduleRows = (): HTMLElement[] => {
  const rows = new Set<HTMLElement>();
  for (const label of scheduleLabels()) {
    let node = label.parentElement;
    for (let depth = 0; node && depth < 8; depth += 1, node = node.parentElement) {
      if (scheduleLabels(node).length > 1) break; // superato il confine della riga
      if (looksLikeScheduleRow(textTokens(node))) {
        rows.add(node);
        break;
      }
    }
  }
  return [...rows];
};

/**
 * Testi della riga e titolo della lezione. Il titolo è l'ultimo testo e, se la
 * pagina lo accorcia, l'attributo `title` lo riporta intero: lo togliamo dai
 * testi e lo restituiamo a parte.
 */
export const readScheduleRow = (row: HTMLElement): { tokens: string[]; title: string } => {
  const tokens = textTokens(row);
  const last = tokens[tokens.length - 1] ?? '';
  const holder = queryAll<HTMLElement>('[title]', row)
    .reverse()
    .find((el) => {
      const own = textTokens(el);
      return own.length > 0 && own.length <= 4 && own[own.length - 1] === last;
    });
  if (!holder) return { tokens, title: '' };

  const own = textTokens(holder);
  const visible = own.join(' ');
  const full = normalize(holder.getAttribute('title') ?? '');
  return {
    tokens: tokens.slice(0, tokens.length - own.length),
    title: full && full.startsWith(visible) ? full : visible,
  };
};

const scrollableAncestor = (el: Element | null): HTMLElement | null => {
  for (let node = el?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight + 4) return node;
  }
  return null;
};

/** Porta in fondo l'elenco: lo scroll infinito carica le lezioni successive. */
export const scrollScheduleToEnd = () => {
  const labels = scheduleLabels();
  const last = labels[labels.length - 1] ?? null;
  last?.scrollIntoView({ block: 'end' });
  const list = scrollableAncestor(last);
  if (list) list.scrollTop = list.scrollHeight;
  const page = document.scrollingElement ?? document.documentElement;
  page.scrollTop = page.scrollHeight;
};

/** Riporta l'elenco all'inizio, come l'aveva lasciato l'utente. */
export const scrollScheduleToTop = () => {
  const list = scrollableAncestor(scheduleLabels()[0] ?? null);
  if (list) list.scrollTop = 0;
  (document.scrollingElement ?? document.documentElement).scrollTop = 0;
};
