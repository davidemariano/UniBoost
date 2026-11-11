// ─── Persistenza dei media del corso ─────────────────────────────────────────
// Manteniamo le chiavi storiche (courseMediaData, chatbotMemory) per non
// perdere i dati già raccolti dalle versioni precedenti dell'estensione.

import type { LessonDTO } from '../shared/types';
import { getCourseMetadata, sanitizeSegment } from './dom';
import { state, pushState } from './store';

export interface MediaEntry {
  mp4: string;
  vtt: string;
}

export interface CourseBucket {
  slides?: { name: string; url: string }[];
  sections?: Record<string, Record<string, MediaEntry>>;
  totalLessons?: number;
}

type MediaDb = Record<string, Record<string, CourseBucket>>;

/** platform → corso → nome file della pillola → testo dei sottotitoli.
 *  Una stringa vuota significa "verificato: la piattaforma non li fornisce". */
export type TranscriptDb = Record<string, Record<string, Record<string, string>>>;

/** Solo le pillole video hanno sottotitoli: obiettivi, test e dispense no. */
export const needsTranscript = (lesson: LessonDTO): boolean => lesson.kind === 'video';

const getLocal = <T extends Record<string, unknown>>(keys: string[]): Promise<T> =>
  new Promise((resolve) => chrome.storage.local.get(keys, (res) => resolve(res as T)));

const setLocal = (items: Record<string, unknown>): Promise<void> =>
  new Promise((resolve) => chrome.storage.local.set(items, () => resolve()));

export const readTranscripts = async (): Promise<Record<string, string>> => {
  const { platformName, courseName } = getCourseMetadata();
  const res = await getLocal<{ uniboostTranscripts?: TranscriptDb }>(['uniboostTranscripts']);
  return res.uniboostTranscripts?.[platformName]?.[courseName] ?? {};
};

export const saveTranscripts = async (entries: Record<string, string>) => {
  // Le stringhe vuote sono significative: "verificata, senza sottotitoli".
  if (Object.keys(entries).length === 0) return;
  const { platformName, courseName } = getCourseMetadata();
  const res = await getLocal<{ uniboostTranscripts?: TranscriptDb }>(['uniboostTranscripts']);
  const db = res.uniboostTranscripts ?? {};
  db[platformName] ??= {};
  db[platformName][courseName] = { ...(db[platformName][courseName] ?? {}), ...entries };
  await setLocal({ uniboostTranscripts: db });
};

export const readCourseBucket = async () => {
  const { platformName, courseName } = getCourseMetadata();
  const res = await getLocal<{ courseMediaData?: MediaDb }>(['courseMediaData']);
  const db = res.courseMediaData ?? {};
  return { platformName, courseName, db, bucket: db[platformName]?.[courseName] ?? {} };
};

const ensure = (db: MediaDb, platform: string, course: string): CourseBucket => {
  db[platform] ??= {};
  db[platform][course] ??= {};
  return db[platform][course];
};

export const saveSlides = async (slides: { name: string; url: string }[], totalLessons: number) => {
  const { platformName, courseName, db } = await readCourseBucket();
  const bucket = ensure(db, platformName, courseName);
  bucket.slides = slides;
  bucket.totalLessons = totalLessons;
  await setLocal({ courseMediaData: db });
};

export const saveDurations = (totalMs: number, completedMs: number) =>
  setLocal({ savedTotalDurationMs: totalMs, savedCompletedDurationMs: completedMs });

/** Registra i link media della pillola attualmente aperta. */
export const saveMediaLinks = async (
  section: string,
  lesson: string,
  media: { mp4: string; vtt: string; trackUrl: string },
) => {
  if (!media.mp4) return;
  const { platformName, courseName } = getCourseMetadata();
  const res = await getLocal<{ courseMediaData?: MediaDb; chatbotMemory?: MediaDb }>([
    'courseMediaData',
    'chatbotMemory',
  ]);
  const db = res.courseMediaData ?? {};
  const memory = res.chatbotMemory ?? {};

  const bucket = ensure(db, platformName, courseName);
  bucket.sections ??= {};
  bucket.sections[section] ??= {};
  bucket.sections[section][lesson] = { mp4: media.mp4, vtt: media.vtt };

  const memoryBucket = ensure(memory, platformName, courseName);
  memoryBucket.sections ??= {};
  memoryBucket.sections[section] ??= {};
  memoryBucket.sections[section][lesson] = { mp4: '', vtt: media.trackUrl };

  await setLocal({ courseMediaData: db, chatbotMemory: memory });
};

/** URL dei sottotitoli di una pillola, in ordine di preferenza:
 *  prima la traccia vera (chatbotMemory), poi quella derivata dall'mp4. */
export const readSubtitleUrls = async (lessons: LessonDTO[]): Promise<Map<number, string[]>> => {
  const { platformName, courseName } = getCourseMetadata();
  const res = await getLocal<{ courseMediaData?: MediaDb; chatbotMemory?: MediaDb }>([
    'courseMediaData',
    'chatbotMemory',
  ]);
  const media = res.courseMediaData?.[platformName]?.[courseName]?.sections ?? {};
  const memory = res.chatbotMemory?.[platformName]?.[courseName]?.sections ?? {};

  const urls = new Map<number, string[]>();
  for (const lesson of lessons) {
    const section = sectionKeyOf(lesson);
    const candidates = [memory[section]?.[lesson.filename]?.vtt, media[section]?.[lesson.filename]?.vtt]
      .filter((url): url is string => !!url && /^https?:/i.test(url));
    urls.set(lesson.id, [...new Set(candidates)]);
  }
  return urls;
};

export const countMediaLinks = (bucket: CourseBucket): number =>
  Object.values(bucket.sections ?? {}).reduce((acc, section) => acc + Object.keys(section).length, 0);

/** Chiave usata nello storage (e nei percorsi di download) per una sezione. */
export const sectionKeyOf = (lesson: LessonDTO): string => sanitizeSegment(lesson.moduleName);

/** Allinea `state.media` e i flag di ogni pillola a quanto c'è nello storage. */
export const syncMediaStats = async (lessons: LessonDTO[] = state.lessons) => {
  const { platformName, courseName, bucket } = await readCourseBucket();
  const res = await getLocal<{ uniboostTranscripts?: TranscriptDb }>(['uniboostTranscripts']);
  const texts = res.uniboostTranscripts?.[platformName]?.[courseName] ?? {};

  let transcripts = 0;
  let transcriptsTotal = 0;
  let transcriptsUnavailable = 0;
  for (const lesson of lessons) {
    const section = bucket.sections?.[sectionKeyOf(lesson)];
    lesson.hasMediaLink = !!section?.[lesson.filename];
    lesson.hasTranscript = !!texts[lesson.filename];
    if (!needsTranscript(lesson)) continue;

    if (lesson.hasTranscript) {
      transcripts += 1;
      transcriptsTotal += 1;
    } else if (texts[lesson.filename] === '') {
      // Già verificata: senza sottotitoli non può sbloccare né bloccare la scheda.
      transcriptsUnavailable += 1;
    } else {
      transcriptsTotal += 1;
    }
  }

  state.media = {
    slides: bucket.slides?.length ?? 0,
    mediaLinks: countMediaLinks(bucket),
    transcripts,
    transcriptsTotal,
    transcriptsUnavailable,
  };
  pushState();
};
