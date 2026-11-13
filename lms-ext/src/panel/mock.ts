// ─── Dati finti per l'anteprima in sviluppo (`npm run dev`) ──────────────────
// Fuori da Chrome le API dell'estensione non esistono: il panel gira comunque
// così si può lavorare sulla UI. I titoli sono volutamente lunghissimi per
// verificare che non vengano mai troncati.

import type { LessonDTO, LmsState, ScheduleFetch, ScheduledSession } from '../shared/types';
import { emptyState } from '../shared/types';

/**
 * Anteprima «vetrina», per gli screenshot dello store e della pagina di
 * presentazione (`npm run store:assets`): il pannello appare collegato a un
 * corso, senza le etichette d'anteprima. Si attiva con
 * localStorage.setItem('uniboost-preview-showcase', '1').
 */
export const isShowcase = (): boolean => {
  try {
    return localStorage.getItem('uniboost-preview-showcase') === '1';
  } catch {
    return false;
  }
};

const MODULES: [string, string[]][] = [
  [
    '1 - Introduzione al diritto commerciale e allo statuto dell’imprenditore',
    [
      'Obiettivi',
      'Il diritto commerciale - gli incerti confini di una materia in continua evoluzione',
      'Lo sviluppo storico del diritto commerciale - dal Medioevo agli Stati Nazionali moderni',
      'Il diritto commerciale oggi e le linee di tendenza per il futuro della disciplina',
      'Test di fine lezione',
    ],
  ],
  [
    '2 - La nozione di imprenditore commerciale e i criteri di qualificazione',
    [
      'Obiettivi',
      'Lo statuto dell’imprenditore e l’art. 2082 del codice civile: analisi sistematica',
      'L’attività economica di produzione e scambio di beni e servizi sul mercato',
      'Dispensa del modulo',
    ],
  ],
  [
    '3 - Le società di persone: costituzione, amministrazione e scioglimento',
    [
      'Obiettivi',
      'La società semplice: conferimenti, responsabilità dei soci e rapporti con i terzi',
      'La società in nome collettivo e la società in accomandita semplice a confronto',
    ],
  ],
];

const buildLessons = (): LessonDTO[] => {
  const lessons: LessonDTO[] = [];
  MODULES.forEach(([moduleName, titles], moduleIdx) => {
    titles.forEach((title, pillowIdx) => {
      const lower = title.toLowerCase();
      const kind = lower.includes('test')
        ? 'test'
        : lower.includes('obiettivi')
          ? 'obiettivi'
          : lower.includes('dispensa')
            ? 'dispensa'
            : 'video';
      lessons.push({
        id: lessons.length,
        title,
        moduleName,
        moduleNumber: (moduleIdx + 1).toString().padStart(2, '0'),
        pillowNumber: (pillowIdx + 1).toString().padStart(2, '0'),
        durationMs: kind === 'video' ? (480 + pillowIdx * 137) * 1000 : null,
        completionPercent: moduleIdx === 0 ? 100 : moduleIdx === 1 && pillowIdx < 2 ? 45 : 0,
        kind,
        filename: `${moduleIdx + 1} - ${pillowIdx + 1} - ${moduleName} - ${title}`,
        hasMediaLink: kind === 'video' && moduleIdx === 0,
        hasTranscript: kind === 'video',
      });
    });
  });
  return lessons;
};

export const mockState = (): LmsState => {
  const lessons = buildLessons();
  return {
    ...emptyState(),
    attached: true,
    courseName: isShowcase() ? 'Diritto commerciale' : 'Diritto commerciale (anteprima locale)',
    lessons,
    scannedAt: Date.now() - 120000,
    totalDurationMs: lessons.reduce((acc, l) => acc + (l.durationMs ?? 0), 0),
    completedDurationMs: lessons
      .filter((l) => l.completionPercent >= 100)
      .reduce((acc, l) => acc + (l.durationMs ?? 0), 0),
    media: {
      slides: 3,
      mediaLinks: 4,
      transcripts: lessons.filter((l) => l.kind === 'video').length,
      transcriptsTotal: lessons.filter((l) => l.kind === 'video').length,
      transcriptsUnavailable: 0,
    },
  };
};

// ─── Agenda: lezioni live finte, su tre corsi e due mesi ─────────────────────

const MOCK_COURSES = [
  'Sicurezza delle reti e Cyber Security',
  'Diritto commerciale',
  'Economia e gestione delle imprese digitali e dei servizi innovativi per la pubblica amministrazione',
];

export const mockSchedule = (): ScheduleFetch => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sessions: ScheduledSession[] = Array.from({ length: 16 }, (_, i) => {
    const courseIndex = i % MOCK_COURSES.length;
    const start = new Date(today);
    start.setDate(today.getDate() + 1 + i * 3);
    start.setHours([18, 15, 10][courseIndex], courseIndex === 1 ? 30 : 0, 0, 0);
    const end = new Date(start);
    end.setMinutes(start.getMinutes() + (courseIndex === 2 ? 120 : 60));
    return {
      key: `page-mock-${i}`,
      course: MOCK_COURSES[courseIndex],
      title: `DS${String(Math.floor(i / MOCK_COURSES.length) + 10).padStart(2, '0')}`,
      start: start.toISOString(),
      end: end.toISOString(),
    };
  });
  return { sessions, fetchedAt: Date.now() - 5 * 60_000, skipped: 0 };
};
