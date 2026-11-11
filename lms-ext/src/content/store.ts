// ─── Stato del content script ────────────────────────────────────────────────
// Il content script è la fonte di verità: possiede i riferimenti ai nodi del
// DOM e pubblica al side panel una copia serializzabile dello stato.

import type { ContentEvent } from '../shared/messages';
import type { LessonDTO, LmsState, LogLevel, Settings, TaskState } from '../shared/types';
import { DEFAULT_SETTINGS, emptyState } from '../shared/types';

export const state: LmsState = { ...emptyState(), attached: true };

/** Riferimenti ai nodi del DOM, tenuti fuori dallo stato serializzabile. */
export const rows = new Map<number, HTMLElement>();

export let settings: Settings = { ...DEFAULT_SETTINGS };

export const applySettings = (next: Partial<Settings>) => {
  settings = { ...settings, ...next };
  state.playback.filter = settings.filter;
};

const send = (event: ContentEvent) => {
  try {
    chrome.runtime.sendMessage(event, () => void chrome.runtime.lastError);
  } catch {
    // Il panel può essere chiuso: gli eventi sono best effort.
  }
};

let pushScheduled = false;

/** Pubblica lo stato al panel, accorpando gli aggiornamenti ravvicinati. */
export const pushState = () => {
  if (pushScheduled) return;
  pushScheduled = true;
  setTimeout(() => {
    pushScheduled = false;
    send({ type: 'UNIBOOST_STATE', state: snapshot() });
  }, 60);
};

export const snapshot = (): LmsState => JSON.parse(JSON.stringify(state)) as LmsState;

export const log = (level: LogLevel, text: string) => {
  send({
    type: 'UNIBOOST_LOG',
    entry: { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now(), level, text },
  });
  const prefix = '[UniBoost]';
  if (level === 'error') console.error(prefix, text);
  else if (level === 'warn') console.warn(prefix, text);
  else console.log(prefix, text);
};

export const setLessons = (lessons: LessonDTO[]) => {
  state.lessons = lessons;
  state.scannedAt = Date.now();
  state.totalDurationMs = lessons.reduce((acc, l) => acc + (l.durationMs ?? 0), 0);
  state.completedDurationMs = lessons
    .filter((l) => l.completionPercent >= 100)
    .reduce((acc, l) => acc + (l.durationMs ?? 0), 0);
  pushState();
};

export const startTask = (task: Omit<TaskState, 'startedAt'>) => {
  state.task = { ...task, startedAt: Date.now() };
  pushState();
};

export const updateTask = (patch: Partial<Omit<TaskState, 'startedAt'>>) => {
  if (!state.task) return;
  state.task = { ...state.task, ...patch };
  pushState();
};

export const endTask = () => {
  state.task = null;
  pushState();
};

/** true se l'utente ha chiesto di annullare l'operazione in corso. */
export let cancelRequested = false;

export const requestCancel = () => {
  cancelRequested = true;
};

export const clearCancel = () => {
  cancelRequested = false;
};
