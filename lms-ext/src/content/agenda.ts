// ─── Agenda della didattica sincrona (content script) ────────────────────────
// Prima scelta: l'API con cui la SPA riempie «Lezioni programmate», chiamata da
// dentro la pagina (stessa origine e quindi stesso CORS della SPA) con il token
// dell'utente. Ripiego: la pagina stessa, fatta scorrere finché non arrivano
// più righe.

import type { ScheduleFetch, ScheduledSession } from '../shared/types';
import {
  dedupeSessions,
  describeShape,
  extractItems,
  mapApiSessions,
  parseScheduleTokens,
  rawIdentity,
  sessionFromRow,
  sortSessions,
} from '../shared/agenda';
import { findBearerTokens } from './auth';
import {
  countScheduleRows,
  findScheduleRows,
  readScheduleRow,
  scrollScheduleToEnd,
  scrollScheduleToTop,
  sleep,
} from './dom';
import { cancelRequested, log } from './store';

const SESSIONS_URL = 'https://lms-api.prod.mercatorum.multiversity.click/student/class/sessions';
/** Tetto di sicurezza: 60 pagine da 10 sono ben oltre un semestre di lezioni. */
const MAX_PAGES = 60;
const MAX_TOKEN_ATTEMPTS = 4;
const REQUEST_TIMEOUT_MS = 15_000;
const PAUSE_BETWEEN_PAGES_MS = 120;

/** Errore con un messaggio pensato per l'utente (completa «…non è andata a buon fine:»). */
export class ScheduleError extends Error {}

/** Legge il flag al momento della chiamata (l'import è un binding vivo). */
const cancelled = () => cancelRequested;

const requestPage = async (token: string, offset: number): Promise<Response> => {
  const url = new URL(SESSIONS_URL);
  url.searchParams.set('status', 'scheduled');
  if (offset > 0) url.searchParams.set('offset', String(offset));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    // Come la SPA: Bearer nell'header e niente cookie.
    return await fetch(url, {
      headers: { Accept: 'application/json, text/plain, */*', Authorization: `Bearer ${token}` },
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch {
    throw new ScheduleError(
      controller.signal.aborted ? "l'API non ha risposto entro 15 secondi" : "connessione all'API non riuscita",
    );
  } finally {
    clearTimeout(timer);
  }
};

const readJson = async (res: Response): Promise<unknown> => {
  try {
    return await res.json();
  } catch {
    throw new ScheduleError("la risposta dell'API non è un JSON valido");
  }
};

export const fetchScheduleFromApi = async (): Promise<ScheduleFetch> => {
  const tokens = (await findBearerTokens()).slice(0, MAX_TOKEN_ATTEMPTS);
  if (tokens.length === 0) {
    throw new ScheduleError("non trovo la sessione di accesso all'LMS (prova a ricaricare la pagina)");
  }

  // Il primo token che l'API accetta è quello della SPA.
  let token = '';
  let firstPage: unknown = null;
  for (const candidate of tokens) {
    const res = await requestPage(candidate, 0);
    if (res.status === 401 || res.status === 403) continue;
    if (!res.ok) throw new ScheduleError(`l'API ha risposto con l'errore ${res.status}`);
    token = candidate;
    firstPage = await readJson(res);
    break;
  }
  if (!token) {
    throw new ScheduleError("l'API ha rifiutato l'accesso (sessione scaduta? ricarica la pagina dell'LMS)");
  }

  const items: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  const first = extractItems(firstPage);
  if (!first) {
    const fields = describeShape(typeof firstPage === 'object' && firstPage !== null ? (firstPage as Record<string, unknown>) : {});
    throw new ScheduleError(`la risposta dell'API non contiene un elenco di lezioni (campi: ${fields.slice(0, 12).join(', ') || 'nessuno'})`);
  }
  let page = first;
  const pageSize = page.length;
  let offset = 0;

  for (let pageNumber = 1; ; pageNumber += 1) {
    let fresh = 0;
    for (const item of page) {
      const identity = rawIdentity(item);
      if (seen.has(identity)) continue;
      seen.add(identity);
      items.push(item);
      fresh += 1;
    }
    // Fine: pagina vuota o incompleta, oppure l'API ripete gli stessi elementi.
    if (page.length === 0 || page.length < pageSize || fresh === 0) break;
    if (pageNumber >= MAX_PAGES) {
      log('warn', `Agenda: mi fermo dopo ${MAX_PAGES} pagine dell'API.`);
      break;
    }
    offset += page.length;
    await sleep(PAUSE_BETWEEN_PAGES_MS);
    const res = await requestPage(token, offset);
    if (!res.ok) throw new ScheduleError(`l'API ha risposto con l'errore ${res.status} alla pagina ${pageNumber + 1}`);
    // Una pagina successiva senza elenco chiude la paginazione.
    page = extractItems(await readJson(res)) ?? [];
  }

  const { sessions, skipped, shape } = mapApiSessions(items);
  // Solo i nomi dei campi, mai i valori: basta per adattare il parser a un formato nuovo.
  if (shape.length > 0) console.info('[UniBoost] Agenda: struttura delle sessioni →', shape.join(', '));
  if (items.length > 0 && sessions.length === 0) {
    throw new ScheduleError(`formato della risposta non riconosciuto (campi: ${shape.slice(0, 12).join(', ')})`);
  }
  if (skipped > 0) log('warn', `Agenda: ${skipped} lezioni scartate perché senza date valide.`);
  log('success', `Agenda: ${sessions.length} lezioni live scaricate dall'API.`);
  return { sessions, source: 'api', fetchedAt: Date.now(), skipped };
};

// ─── Ripiego: la pagina «Lezioni programmate» ────────────────────────────────

const FIRST_ROWS_TIMEOUT_MS = 15_000;
const MORE_ROWS_TIMEOUT_MS = 2_000;
const MAX_SCROLL_ROUNDS = 80;

const waitUntil = async (predicate: () => boolean, timeoutMs: number, stepMs = 250): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    if (cancelled()) return false;
    await sleep(stepMs);
  }
  return predicate();
};

export const readSchedulePage = async (): Promise<ScheduleFetch> => {
  if (!/^\/class\/?$/.test(location.pathname)) {
    throw new ScheduleError("questa non è la pagina «Lezioni programmate» dell'LMS");
  }
  log('info', 'Agenda: leggo le lezioni programmate dalla pagina…');

  const appeared = await waitUntil(() => countScheduleRows() > 0, FIRST_ROWS_TIMEOUT_MS);
  if (!appeared) {
    log('warn', 'Agenda: nella pagina non compare nessuna lezione programmata.');
    return { sessions: [], source: 'page', fetchedAt: Date.now(), skipped: 0 };
  }

  // Scroll infinito: si scende finché per due giri di fila non arrivano righe nuove.
  let count = countScheduleRows();
  let idleRounds = 0;
  for (let round = 0; round < MAX_SCROLL_ROUNDS && idleRounds < 2 && !cancelled(); round += 1) {
    scrollScheduleToEnd();
    if (await waitUntil(() => countScheduleRows() > count, MORE_ROWS_TIMEOUT_MS)) {
      count = countScheduleRows();
      idleRounds = 0;
    } else {
      idleRounds += 1;
    }
  }
  scrollScheduleToTop();

  const sessions: ScheduledSession[] = [];
  let skipped = 0;
  for (const row of findScheduleRows()) {
    const { tokens, title } = readScheduleRow(row);
    const parsed = parseScheduleTokens(tokens, title);
    if (parsed) sessions.push(sessionFromRow(parsed));
    else skipped += 1;
  }

  const unique = sortSessions(dedupeSessions(sessions));
  if (skipped > 0) log('warn', `Agenda: ${skipped} righe della pagina non interpretate.`);
  if (cancelled()) log('warn', `Agenda: lettura interrotta, tengo le ${unique.length} lezioni lette finora.`);
  else log('success', `Agenda: ${unique.length} lezioni live lette dalla pagina.`);
  return { sessions: unique, source: 'page', fetchedAt: Date.now(), skipped };
};
