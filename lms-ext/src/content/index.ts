// ─── Content script ──────────────────────────────────────────────────────────
// Nessuna interfaccia iniettata nella pagina: il content script è solo il
// "braccio" che agisce sul DOM dell'LMS su richiesta del side panel.

import type { CommandResult, PanelCommand } from '../shared/messages';
import type { Settings } from '../shared/types';
import { DEFAULT_SETTINGS } from '../shared/types';
import { dismissWarningModal, getCourseMetadata } from './dom';
import { fetchScheduleFromApi, readSchedulePage } from './agenda';
import { harvestAndDownload, downloadSlides, harvestLinks, readAiContext } from './media';
import { openLesson, pause, skip, start } from './player';
import { openTest } from './quiz';
import { expandAllSections, scanLessons } from './scanner';
import { syncMediaStats } from './storage';
import { collectTranscripts, memorizeTranscripts } from './transcripts';
import {
  applySettings,
  cancelRequested,
  clearCancel,
  endTask,
  log,
  pushState,
  requestCancel,
  rows,
  settings,
  snapshot,
  startTask,
  state,
} from './store';

/** Legge il flag al momento della chiamata (l'import è un binding vivo). */
const cancelRequestedNow = () => cancelRequested;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Avvia un'operazione lunga: la risposta al panel non attende il termine. */
const runInBackground = (label: string, task: () => Promise<unknown>) => {
  void task().catch((error: unknown) => {
    endTask();
    log('error', `${label}: ${error instanceof Error ? error.message : String(error)}`);
  });
};

const refreshMetadata = () => {
  const { platformName, courseName } = getCourseMetadata();
  state.platformName = platformName;
  state.courseName = courseName;
};

const loadSettings = () => {
  chrome.storage.local.get('uniboostSettings', (res) => {
    applySettings({ ...DEFAULT_SETTINGS, ...((res.uniboostSettings as Partial<Settings>) ?? {}) });
    pushState();
  });
};

/** L'LMS è una SPA: quando cambia corso le pillole scansionate non valgono più.
 *  Aprire una pillola cambia l'URL ma non il corso, quindi la scansione resta. */
const watchNavigation = () => {
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;

    const previousCourse = state.courseName;
    refreshMetadata();
    const courseChanged = previousCourse !== '' && state.courseName !== previousCourse;

    if (courseChanged && state.lessons.length > 0 && !state.playback.isPlaying) {
      state.lessons = [];
      state.scannedAt = null;
      rows.clear();
      log('info', 'Corso cambiato: esegui una nuova scansione delle pillole.');
    }
    pushState();
  }, 1500);
};

/** Rimuove l'avviso di riproduzione simultanea che metterebbe in pausa il video. */
const watchWarningModal = () => {
  setInterval(() => {
    if (!settings.autoDismissWarning) return;
    if (dismissWarningModal()) log('info', 'Rimosso l’avviso di riproduzione simultanea.');
  }, 3000);
};

const handle = async (command: PanelCommand): Promise<CommandResult> => {
  // Video e sottotitoli: solo build personale, dalle funzioni da console del
  // pannello (src/panel/console-tools.ts). Nella build per lo store il blocco
  // sparisce, e con lui harvestAndDownload.
  if (__MEDIA_TOOLS__ && command.type === 'HARVEST_MEDIA') {
    clearCancel();
    runInBackground('Download media', () => harvestAndDownload(command.media));
    return { ok: true, state: snapshot() };
  }

  switch (command.type) {
    case 'PING':
      return { ok: true, state: snapshot() };
    case 'GET_STATE':
      refreshMetadata();
      await syncMediaStats();
      return { ok: true, state: snapshot() };
    case 'SCAN':
      refreshMetadata();
      clearCancel();
      // Operazione lunga: rispondiamo subito, l'avanzamento arriva via eventi.
      runInBackground('Scansione', scanLessons);
      return { ok: true, state: snapshot() };
    case 'EXPAND_ALL':
      clearCancel();
      runInBackground('Apertura sezioni', expandAllSections);
      return { ok: true, state: snapshot() };
    case 'START':
      runInBackground('Riproduzione', () => start(command.fromLessonId ?? null));
      return { ok: true, state: snapshot() };
    case 'PAUSE':
      pause();
      return { ok: true, state: snapshot() };
    case 'SKIP':
      skip();
      return { ok: true, state: snapshot() };
    case 'OPEN_LESSON':
      openLesson(command.lessonId);
      return { ok: true, state: snapshot() };
    case 'APPLY_SETTINGS':
      applySettings(command.settings);
      pushState();
      return { ok: true, state: snapshot() };
    case 'SET_FILTER':
      applySettings({ filter: command.filter });
      pushState();
      return { ok: true, state: snapshot() };
    case 'DOWNLOAD_SLIDES':
      clearCancel();
      await downloadSlides();
      return { ok: true, state: snapshot() };
    case 'CANCEL_TASK':
      requestCancel();
      return { ok: true, state: snapshot() };
    case 'GET_AI_CONTEXT':
      return { ok: true, context: await readAiContext() };

    case 'MEMORIZE_TRANSCRIPTS':
      clearCancel();
      runInBackground('Memorizzazione sottotitoli', async () => {
        // Senza i link salvati non c'è nulla da scaricare: li raccogliamo prima.
        if (state.media.mediaLinks < state.media.transcriptsTotal) await harvestLinks();
        if (!cancelRequestedNow()) await memorizeTranscripts(command.retry ?? false);
      });
      return { ok: true, state: snapshot() };

    case 'OPEN_TEST': {
      const lesson = state.lessons.find((l) => l.id === command.lessonId);
      const row = rows.get(command.lessonId);
      if (!lesson || !row) return { ok: false, error: 'Lezione non trovata: rilancia la scansione.' };

      startTask({ kind: 'test', label: `Apro il test di ${lesson.moduleName}`, current: 0, total: 1 });
      const outcome = await openTest(row, lesson.moduleName, lesson.moduleNumber);
      endTask();
      if (outcome.error || !outcome.quiz) {
        log('warn', outcome.error ?? 'Test non disponibile.');
        return { ok: false, error: outcome.error ?? 'Test non disponibile.' };
      }
      return { ok: true, quiz: outcome.quiz, state: snapshot() };
    }

    case 'GET_TRANSCRIPTS':
      return { ok: true, transcript: await collectTranscripts(command.lessonIds) };

    // L'agenda risponde a operazione conclusa: l'API impiega pochi secondi, la
    // lettura della pagina si può interrompere con CANCEL_TASK.
    case 'FETCH_SCHEDULE':
      try {
        return { ok: true, schedule: await fetchScheduleFromApi() };
      } catch (error) {
        log('warn', `Agenda: ${errorText(error)}.`);
        return { ok: false, error: errorText(error) };
      }

    case 'READ_SCHEDULE_PAGE':
      clearCancel();
      try {
        return { ok: true, schedule: await readSchedulePage() };
      } catch (error) {
        log('warn', `Agenda: ${errorText(error)}.`);
        return { ok: false, error: errorText(error) };
      }

    default:
      return { ok: false, error: 'Comando non riconosciuto' };
  }
};

chrome.runtime.onMessage.addListener((message: PanelCommand, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return undefined;
  // Ignoriamo gli eventi che il panel invia a se stesso.
  if (message.type.startsWith('UNIBOOST_')) return undefined;

  handle(message)
    .then(sendResponse)
    .catch((error: unknown) => {
      const text = error instanceof Error ? error.message : String(error);
      log('error', `Errore durante "${message.type}": ${text}`);
      sendResponse({ ok: false, error: text });
    });
  return true; // risposta asincrona
});

refreshMetadata();
loadSettings();
watchNavigation();
watchWarningModal();
void syncMediaStats();
pushState();
console.log('[UniBoost] content script pronto su', location.href);
