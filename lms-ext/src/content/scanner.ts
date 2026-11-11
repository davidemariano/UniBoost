// ─── Scansione delle sezioni e delle pillole ─────────────────────────────────

import type { LessonDTO } from '../shared/types';
import {
  SELECTORS,
  classifyLesson,
  queryAll,
  readCompletionPercent,
  readDurationMs,
  readFullText,
  readPillowTitle,
  readSectionTitle,
  sanitizeSegment,
  sectionContainerOf,
  sleep,
  splitModuleTitle,
} from './dom';
import { saveDurations, saveSlides, syncMediaStats } from './storage';
import {
  cancelRequested,
  clearCancel,
  endTask,
  log,
  rows,
  setLessons,
  startTask,
  state,
  updateTask,
} from './store';

const pillowBoxes = () => queryAll<HTMLElement>(SELECTORS.pillowBox);

const pillowRowOf = (box: HTMLElement): HTMLElement | null =>
  box.querySelector<HTMLElement>(SELECTORS.pillowRow);

/** Chiude gli accordion già aperti, così la riapertura parte da uno stato noto. */
export const closeAllSections = async () => {
  const opened = pillowBoxes()
    .map(pillowRowOf)
    .filter((el): el is HTMLElement => !!el);
  if (opened.length === 0) return;

  let previous = '';
  for (const row of opened) {
    const container = sectionContainerOf(row);
    if (!container) continue;
    const title = readFullText(container.firstElementChild);
    if (!title || title === previous) continue;
    previous = title;
    container.querySelector<HTMLElement>(SELECTORS.accordionButton)?.click();
    await sleep(400);
  }
  await sleep(500);
};

/** Espande tutte le sezioni del corso, riportando l'avanzamento al panel. */
export const expandAllSections = async () => {
  clearCancel();
  if (pillowBoxes().length > 0) await closeAllSections();

  const accordions = queryAll<HTMLElement>(SELECTORS.accordion);
  if (accordions.length === 0) {
    log('warn', 'Nessuna sezione trovata: sei nella pagina del corso?');
    return;
  }

  startTask({ kind: 'scan', label: 'Apertura delle sezioni', current: 0, total: accordions.length + 1 });

  for (let i = 0; i < accordions.length; i += 1) {
    if (cancelRequested) {
      log('warn', 'Apertura sezioni annullata.');
      break;
    }
    const button = accordions[i].querySelector<HTMLElement>(SELECTORS.accordionButton);
    if (button) button.click();
    updateTask({ current: i + 1, label: `Apertura sezione ${i + 1} di ${accordions.length}` });
    await sleep(500);
  }

  // L'LMS carica le pillole in modo asincrono: aspettiamo che il DOM si popoli.
  updateTask({ label: 'Attendo il caricamento delle pillole…', current: accordions.length });
  await waitForPillows();
  updateTask({ current: accordions.length + 1 });
};

/** Aspetta che il numero di pillole si stabilizzi (max ~12s). */
const waitForPillows = async () => {
  let previous = -1;
  let stableFor = 0;
  for (let i = 0; i < 24; i += 1) {
    if (cancelRequested) return;
    const count = pillowBoxes().length;
    if (count > 0 && count === previous) {
      stableFor += 1;
      if (stableFor >= 2) return;
    } else {
      stableFor = 0;
    }
    previous = count;
    await sleep(500);
  }
};

const readSlides = (): { name: string; url: string }[] => {
  const slides: { name: string; url: string }[] = [];
  queryAll<HTMLElement>(SELECTORS.slideRow).forEach((row, index) => {
    const link = row.querySelector<HTMLAnchorElement>('a[href*=".pdf"]');
    if (!link?.href) return;
    const sectionTitle = readSectionTitle(row) || `modulo_${index + 1}`;
    const { number, title } = splitModuleTitle(sectionTitle);
    // Titolo completo: il numero serve solo a mantenere l'ordine dei file.
    slides.push({ name: sanitizeSegment(`${number} - ${title}`), url: link.href });
  });
  return slides;
};

/**
 * Legge tutte le pillole visibili nel DOM.
 * I titoli vengono letti in versione integrale (vedi `readFullText`).
 */
export const scanLessons = async (): Promise<LessonDTO[]> => {
  clearCancel();
  await expandAllSections();

  if (cancelRequested) {
    endTask();
    log('warn', 'Scansione annullata prima della lettura delle pillole.');
    return state.lessons;
  }

  const boxes = pillowBoxes();
  startTask({ kind: 'scan', label: 'Lettura delle pillole', current: 0, total: boxes.length });

  rows.clear();
  const lessons: LessonDTO[] = [];
  let currentModule = '';
  let pillowCounter = 1;

  boxes.forEach((box, index) => {
    const row = pillowRowOf(box);
    if (!row) return;

    const title = readPillowTitle(row);
    const moduleName = readSectionTitle(row);
    const { number: moduleNumber, title: moduleTitle } = splitModuleTitle(moduleName);

    if (moduleName !== currentModule) {
      currentModule = moduleName;
      pillowCounter = 1;
    }
    const pillowNumber = pillowCounter.toString().padStart(2, '0');
    pillowCounter += 1;

    const durationMs = readDurationMs(row);
    const id = lessons.length;

    rows.set(id, row);
    lessons.push({
      id,
      title,
      moduleName,
      moduleNumber,
      pillowNumber,
      durationMs,
      completionPercent: readCompletionPercent(box),
      kind: classifyLesson(title),
      filename: sanitizeSegment(`${moduleNumber} - ${pillowNumber} - ${moduleTitle} - ${title}`),
      hasMediaLink: false,
      hasTranscript: false,
    });

    updateTask({ current: index + 1 });
  });

  setLessons(lessons);

  const slides = readSlides();
  const videoLessons = lessons.filter((l) => !(l.kind === 'obiettivi' && !l.durationMs)).length;
  await saveSlides(slides, videoLessons);
  await saveDurations(
    lessons.reduce((acc, l) => acc + (l.durationMs ?? 0), 0),
    lessons.filter((l) => l.completionPercent >= 100).reduce((acc, l) => acc + (l.durationMs ?? 0), 0),
  );
  await syncMediaStats(lessons);

  endTask();
  log(
    'success',
    `Scansione completata: ${lessons.length} pillole in ${new Set(lessons.map((l) => l.moduleName)).size} sezioni, ${slides.length} dispense.`,
  );
  return lessons;
};
