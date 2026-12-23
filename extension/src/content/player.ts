// ─── Riproduzione automatica delle pillole ───────────────────────────────────

import type { LessonDTO, PlaybackFilter } from '../shared/types';
import { MEDIA_READY_MS, readCurrentMedia, scrollLessonIntoView, sleep } from './dom';
import { saveMediaLinks, sectionKeyOf, syncMediaStats } from './storage';
import { log, pushState, rows, settings, state } from './store';

/** Margine di sicurezza: l'LMS considera vista la pillola poco prima della fine. */
const DURATION_FACTOR = 0.95;
const STEP_PAUSE_MS = MEDIA_READY_MS;
const FALLBACK_DURATION_MS = 15000;
const OBIETTIVI_DURATION_MS = 5000;

let timer: number | null = null;
let generation = 0;

const LAST_VIEWED_KEY = 'uniboost:lastViewedId';

export const filterLessons = (lessons: LessonDTO[], filter: PlaybackFilter): LessonDTO[] => {
  if (filter === 'INCOMPLETE') return lessons.filter((l) => l.completionPercent < 100);
  if (filter === 'VIDEO_ONLY') return lessons.filter((l) => l.kind === 'video');
  return lessons;
};

const clearTimer = () => {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
};

export const pause = () => {
  clearTimer();
  generation += 1;
  state.playback.isPlaying = false;
  state.playback.currentEndsAt = null;
  pushState();
  log('info', 'Riproduzione in pausa.');
};

const waitTimeFor = (lesson: LessonDTO): number => {
  if (lesson.kind === 'obiettivi') return STEP_PAUSE_MS + OBIETTIVI_DURATION_MS;
  if (lesson.durationMs) return STEP_PAUSE_MS + lesson.durationMs * DURATION_FACTOR;
  return STEP_PAUSE_MS + FALLBACK_DURATION_MS;
};

/** Registra i link media della pillola aperta (serve ai download successivi). */
const captureMedia = async (lesson: LessonDTO) => {
  await sleep(STEP_PAUSE_MS);
  const media = readCurrentMedia();
  if (!media.mp4) return;
  await saveMediaLinks(sectionKeyOf(lesson), lesson.filename, media);
  await syncMediaStats();
};

export const start = async (fromLessonId?: number | null) => {
  if (state.lessons.length === 0) {
    log('warn', 'Prima esegui la scansione delle pillole.');
    return;
  }

  let queue = filterLessons(state.lessons, settings.filter);
  if (queue.length === 0) {
    log('warn', 'Nessuna pillola corrisponde al filtro selezionato.');
    return;
  }

  let startIndex = 0;
  if (fromLessonId !== undefined && fromLessonId !== null) {
    let index = queue.findIndex((l) => l.id === fromLessonId);
    if (index === -1) {
      // La pillola scelta è esclusa dal filtro: vince la scelta esplicita.
      queue = state.lessons;
      index = queue.findIndex((l) => l.id === fromLessonId);
      if (index !== -1) log('info', 'Filtro ignorato: parto dalla pillola che hai scelto.');
    }
    startIndex = index === -1 ? 0 : index;
  } else {
    // Riparte dalla pillola successiva all'ultima riprodotta.
    const lastViewed = Number(localStorage.getItem(LAST_VIEWED_KEY) ?? localStorage.getItem('lastViewed'));
    if (!Number.isNaN(lastViewed)) {
      const index = queue.findIndex((l) => l.id === lastViewed);
      if (index !== -1) startIndex = Math.min(index + 1, queue.length - 1);
    }
  }

  clearTimer();
  generation += 1;
  const run = generation;

  state.playback.isPlaying = true;
  state.playback.queueIds = queue.map((l) => l.id);
  state.playback.queueIndex = startIndex;
  pushState();
  log('success', `Avvio riproduzione: ${queue.length - startIndex} pillole in coda.`);

  const playAt = async (index: number) => {
    if (run !== generation || !state.playback.isPlaying) return;

    if (index >= queue.length) {
      state.playback.isPlaying = false;
      state.playback.currentLessonId = null;
      state.playback.currentEndsAt = null;
      pushState();
      log('success', 'Coda completata: tutte le pillole selezionate sono state riprodotte.');
      return;
    }

    const lesson = queue[index];
    const row = rows.get(lesson.id);
    state.playback.queueIndex = index;
    state.playback.currentLessonId = lesson.id;
    localStorage.setItem(LAST_VIEWED_KEY, lesson.id.toString());

    if (!row) {
      log('warn', `Pillola "${lesson.title}" non più presente nel DOM: la salto.`);
      void playAt(index + 1);
      return;
    }

    scrollLessonIntoView(row);
    row.click();

    if (lesson.kind === 'test') {
      // Il test lo sostiene lo studente: la coda lo salta e va avanti.
      log('info', `Test di fine lezione saltato ("${lesson.moduleName}"): preparalo dalla scheda Test.`);
      void playAt(index + 1);
      return;
    }

    const waitMs = waitTimeFor(lesson);
    state.playback.currentEndsAt = Date.now() + waitMs;
    pushState();
    log('info', `In riproduzione (${index + 1}/${queue.length}): ${lesson.title}`);

    void captureMedia(lesson);

    timer = window.setTimeout(() => {
      void playAt(index + 1);
    }, waitMs);
  };

  await playAt(startIndex);
};

/** Passa subito alla pillola successiva della coda. */
export const skip = () => {
  if (!state.playback.isPlaying) return;
  const nextId = state.playback.queueIds[state.playback.queueIndex + 1];
  clearTimer();
  if (nextId === undefined) {
    pause();
    return;
  }
  log('info', 'Passo alla pillola successiva.');
  void start(nextId);
};

/** Apre una pillola nell'LMS senza avviare la coda. */
export const openLesson = (lessonId: number) => {
  const row = rows.get(lessonId);
  if (!row) {
    log('warn', 'Pillola non trovata: rilancia la scansione.');
    return;
  }
  scrollLessonIntoView(row);
  row.click();
  const lesson = state.lessons.find((l) => l.id === lessonId);
  if (lesson) {
    log('info', `Apro: ${lesson.title}`);
    void captureMedia(lesson);
  }
};
