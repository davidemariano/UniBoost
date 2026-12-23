// ─── Memoria delle trascrizioni ──────────────────────────────────────────────
// Il testo dei sottotitoli viene salvato in locale una volta sola: serve al
// tutor per preparare l'utente al test senza riscaricare nulla ogni volta.

import type { TranscriptBundle } from '../shared/types';
import { readSubtitleUrls, needsTranscript, readTranscripts, saveTranscripts, syncMediaStats } from './storage';
import { cancelRequested, endTask, log, startTask, state, updateTask } from './store';
import { vttToPlainText } from './vtt';

/** Limite prudenziale per pillola: lo storage locale di Chrome è ~10 MB. */
const MAX_CHARS = 20000;

const fetchTranscript = async (urls: string[]): Promise<string> => {
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const text = vttToPlainText(await res.text());
      if (text) return text.slice(0, MAX_CHARS);
    } catch {
      // Proviamo l'URL successivo.
    }
  }
  return '';
};

/**
 * Scarica e salva il testo dei sottotitoli mancanti per tutta la materia.
 * @param retry ripassa anche le pillole già marcate come "senza sottotitoli".
 */
export const memorizeTranscripts = async (retry = false): Promise<void> => {
  const lessons = state.lessons.filter(needsTranscript);
  if (lessons.length === 0) {
    log('warn', 'Nessuna pillola video: esegui prima la scansione.');
    return;
  }

  const stored = await readTranscripts();
  const missing = lessons.filter((lesson) =>
    retry ? !stored[lesson.filename] : stored[lesson.filename] === undefined,
  );
  if (missing.length === 0) {
    log('success', 'Tutti i sottotitoli della materia sono già in memoria.');
    await syncMediaStats();
    return;
  }

  const urls = await readSubtitleUrls(missing);
  startTask({ kind: 'transcripts', label: 'Memorizzo i sottotitoli', current: 0, total: missing.length });

  const batch: Record<string, string> = {};
  let saved = 0;
  let failed = 0;

  for (let i = 0; i < missing.length; i += 1) {
    if (cancelRequested) {
      log('warn', 'Memorizzazione annullata.');
      break;
    }
    const lesson = missing[i];
    updateTask({ current: i, label: `Sottotitoli ${i + 1}/${missing.length}: ${lesson.title}` });

    const text = await fetchTranscript(urls.get(lesson.id) ?? []);
    // La stringa vuota marca la pillola come verificata e priva di sottotitoli.
    batch[lesson.filename] = text;
    if (text) saved += 1;
    else failed += 1;

    // Salviamo a blocchi: un'interruzione non fa perdere il lavoro fatto.
    if (Object.keys(batch).length >= 5) {
      await saveTranscripts({ ...batch });
      Object.keys(batch).forEach((key) => delete batch[key]);
    }
    updateTask({ current: i + 1 });
  }

  await saveTranscripts(batch);
  await syncMediaStats();
  endTask();

  if (failed > 0) {
    log(
      'warn',
      `Memorizzate ${saved} trascrizioni. ${failed} pillole non hanno sottotitoli disponibili: sono escluse dal conteggio, puoi riprovarle dalla scheda Test.`,
    );
  } else {
    log('success', `Memorizzate ${saved} trascrizioni.`);
  }
};

/**
 * Testo unito delle pillole richieste, nell'ordine dell'elenco.
 * Serve a contestualizzare il tutor sull'**intera lezione**: prendiamo tutte le
 * pillole indicate (il test, che non ha trascrizione, resta fuori).
 */
export const collectTranscripts = async (lessonIds: number[]): Promise<TranscriptBundle> => {
  const wanted = state.lessons.filter(
    (lesson) => lessonIds.includes(lesson.id) && lesson.kind !== 'test',
  );
  const stored = await readTranscripts();

  const parts: string[] = [];
  const titles: string[] = [];
  const missing: string[] = [];
  const fresh: Record<string, string> = {};

  const urls = await readSubtitleUrls(
    wanted.filter((lesson) => !stored[lesson.filename] && needsTranscript(lesson)),
  );

  for (const lesson of wanted) {
    let text = stored[lesson.filename];
    if (!text && needsTranscript(lesson)) {
      text = await fetchTranscript(urls.get(lesson.id) ?? []);
      if (text) fresh[lesson.filename] = text;
    }

    if (text) {
      parts.push(`[${lesson.title}]\n${text}`);
      titles.push(lesson.title);
    } else if (needsTranscript(lesson)) {
      // Obiettivi e dispense non hanno sottotitoli: non sono "mancanti".
      missing.push(lesson.title);
    }
  }

  if (Object.keys(fresh).length > 0) {
    await saveTranscripts(fresh);
    await syncMediaStats();
  }

  return { text: parts.join('\n\n'), lessons: parts.length, titles, missing };
};
