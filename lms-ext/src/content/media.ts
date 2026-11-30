// ─── Download di dispense, video e sottotitoli ───────────────────────────────
// Le dispense partono dalla scheda Download. Video e sottotitoli
// (harvestAndDownload) solo nella build personale, dalla console del pannello:
// la build per lo store non li include (vedi __MEDIA_TOOLS__ in content/index.ts).

import { MEDIA_READY_MS, readCurrentMedia, sanitizeSegment, sleep } from './dom';
import { vttToPlainText } from './vtt';
import {
  countMediaLinks,
  readCourseBucket,
  saveMediaLinks,
  sectionKeyOf,
  syncMediaStats,
} from './storage';
import { cancelRequested, clearCancel, endTask, log, rows, startTask, state, updateTask } from './store';

const download = (url: string, filename: string) => {
  try {
    chrome.runtime.sendMessage({ type: 'DOWNLOAD_FILE', url, filename }, (res?: { ok?: boolean; error?: string }) => {
      void chrome.runtime.lastError;
      if (res && res.ok === false) log('error', `${filename}: ${res.error ?? 'download rifiutato'}`);
    });
  } catch {
    log('error', `Download non avviato per ${filename}.`);
  }
};

export const downloadSlides = async () => {
  const { bucket } = await readCourseBucket();
  const slides = bucket.slides ?? [];
  if (slides.length === 0) {
    log('warn', 'Nessuna dispensa trovata: esegui prima la scansione delle pillole.');
    return;
  }

  startTask({ kind: 'slides', label: 'Download delle dispense', current: 0, total: slides.length });
  slides.forEach((slide, index) => {
    download(slide.url, `UniBoost_Dispense/${sanitizeSegment(slide.name)}.pdf`);
    updateTask({ current: index + 1 });
  });
  endTask();
  log('success', `Avviato il download di ${slides.length} dispense.`);
};

const downloadSubtitle = async (url: string, filename: string) => {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const text = vttToPlainText(await res.text());
    if (!text) throw new Error('trascrizione vuota');
    download(`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`, `${filename}.txt`);
  } catch {
    // Se la conversione non è possibile salviamo il VTT originale.
    download(url, `${filename}.vtt`);
  }
};

/** Percorre tutte le pillole per raccogliere i link dei media mancanti. */
export const harvestLinks = async () => {
  clearCancel();
  const lessons = state.lessons;
  startTask({ kind: 'harvest', label: 'Raccolta dei link media', current: 0, total: lessons.length });

  for (let i = 0; i < lessons.length; i += 1) {
    if (cancelRequested) {
      log('warn', 'Raccolta annullata.');
      break;
    }
    const lesson = lessons[i];
    updateTask({ current: i, label: `Apro ${i + 1}/${lessons.length}: ${lesson.title}` });

    const row = rows.get(lesson.id);
    if (!row) continue;
    row.click();
    await sleep(MEDIA_READY_MS);

    const media = readCurrentMedia();
    if (media.mp4) await saveMediaLinks(sectionKeyOf(lesson), lesson.filename, media);
    updateTask({ current: i + 1 });
  }

  await syncMediaStats();
  endTask();
};

export const harvestAndDownload = async (type: 'video' | 'subs') => {
  if (state.lessons.length === 0) {
    log('warn', 'Prima esegui la scansione delle pillole.');
    return;
  }

  const videoLessons = state.lessons.filter((l) => !(l.kind === 'obiettivi' && !l.durationMs)).length;
  let { bucket } = await readCourseBucket();

  if (countMediaLinks(bucket) < videoLessons) {
    log(
      'info',
      `Link media incompleti (${countMediaLinks(bucket)}/${videoLessons}): apro le pillole per raccoglierli. Puoi annullare quando vuoi.`,
    );
    await harvestLinks();
    if (cancelRequested) return;
    bucket = (await readCourseBucket()).bucket;
  }

  const sections = bucket.sections ?? {};
  const entries = Object.entries(sections).flatMap(([section, lessons]) =>
    Object.entries(lessons).map(([lesson, media]) => ({ section, lesson, media })),
  );

  if (entries.length === 0) {
    log('warn', 'Nessun link media disponibile per questo corso.');
    return;
  }

  const label = type === 'video' ? 'Download dei video' : 'Download dei sottotitoli';
  startTask({ kind: 'harvest', label, current: 0, total: entries.length });

  for (let i = 0; i < entries.length; i += 1) {
    const { section, lesson, media } = entries[i];
    const base = `Media_Corsi/${sanitizeSegment(section)}/${sanitizeSegment(lesson)}`;
    if (type === 'video') {
      if (media.mp4) download(media.mp4, `${base}.mp4`);
    } else if (media.vtt) {
      await downloadSubtitle(media.vtt, base);
    }
    updateTask({ current: i + 1 });
  }

  endTask();
  log('success', `${label}: ${entries.length} file in coda nei download di Chrome.`);
};

/** Contesto testuale della lezione aperta, usato dal tutor Ambra. */
export const readAiContext = async () => {
  const media = readCurrentMedia();
  let transcript = '';
  if (media.trackUrl) {
    try {
      const res = await fetch(media.trackUrl);
      if (res.ok) transcript = vttToPlainText(await res.text()).slice(0, 12000);
    } catch {
      transcript = '';
    }
  }

  const current = state.lessons.find((l) => l.id === state.playback.currentLessonId);
  const pdfLink = document.querySelector<HTMLAnchorElement>('a[href*=".pdf"]');

  return {
    lessonTitle: current?.title ?? '',
    moduleName: current?.moduleName ?? '',
    transcript,
    pdfUrl: pdfLink?.href ?? null,
  };
};
