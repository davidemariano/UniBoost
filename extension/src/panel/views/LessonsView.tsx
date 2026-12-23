// ─── Elenco navigabile delle sezioni e delle pillole ─────────────────────────

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, ListTree, Play, RefreshCw, Search, X } from 'lucide-react';
import { msToClock } from '../../shared/format';
import type { LessonDTO } from '../../shared/types';
import type { Bridge } from '../hooks/useBridge';
import { KIND_LABEL } from '../components/tokens';
import { Badge, Card, CompletionBadge, EmptyState, KindIcon, Spinner } from '../components/ui';

type Quick = 'ALL' | 'TODO' | 'VIDEO' | 'TEST';

const QUICK_FILTERS: { value: Quick; label: string }[] = [
  { value: 'ALL', label: 'Tutte' },
  { value: 'TODO', label: 'Da completare' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'TEST', label: 'Test' },
];

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const matchesQuick = (lesson: LessonDTO, quick: Quick) => {
  if (quick === 'TODO') return lesson.completionPercent < 100;
  if (quick === 'VIDEO') return lesson.kind === 'video';
  if (quick === 'TEST') return lesson.kind === 'test';
  return true;
};

interface Props {
  bridge: Bridge;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

export const LessonsView = ({ bridge, notify }: Props) => {
  const { state, send } = bridge;
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState<Quick>('ALL');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => {
    const needle = normalize(query.trim());
    const map = new Map<string, LessonDTO[]>();
    for (const lesson of state.lessons) {
      if (!matchesQuick(lesson, quick)) continue;
      if (needle && !normalize(`${lesson.title} ${lesson.moduleName}`).includes(needle)) continue;
      const list = map.get(lesson.moduleName) ?? [];
      list.push(lesson);
      map.set(lesson.moduleName, list);
    }
    return [...map.entries()];
  }, [state.lessons, query, quick]);

  const shown = groups.reduce((acc, [, list]) => acc + list.length, 0);
  const allCollapsed = groups.length > 0 && groups.every(([name]) => collapsed[name]);

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    if (!allCollapsed) groups.forEach(([name]) => (next[name] = true));
    setCollapsed(next);
  };

  if (state.lessons.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<ListTree size={18} />}
          title="Elenco vuoto"
          description="Esegui la scansione dalla scheda Panoramica: leggeremo tutte le sezioni con i titoli completi, le durate e le percentuali di completamento."
          action={
            <button type="button" className="btn btn-primary" onClick={() => void send({ type: 'SCAN' })}>
              <RefreshCw size={14} /> Scansiona ora
            </button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="card sticky top-0 z-10 flex flex-col gap-2">
        <div className="relative">
          <Search size={13} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-faint" aria-hidden />
          <input
            className="field pl-7"
            placeholder="Cerca per titolo o sezione…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-ink-faint hover:text-ink"
              onClick={() => setQuery('')}
              aria-label="Cancella ricerca"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`chip ${quick === f.value ? 'chip-active' : ''}`}
              onClick={() => setQuick(f.value)}
            >
              {f.label}
            </button>
          ))}
          <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={toggleAll}>
            {allCollapsed ? 'Espandi tutto' : 'Comprimi tutto'}
          </button>
        </div>
        <p className="text-[11px] text-ink-faint">
          {shown} pillole in {groups.length} sezioni
          {state.task ? ' · operazione in corso…' : ''}
        </p>
      </div>

      {groups.length === 0 && (
        <Card>
          <EmptyState
            icon={<Search size={18} />}
            title="Nessun risultato"
            description="Prova con un'altra parola chiave oppure cambia filtro."
          />
        </Card>
      )}

      {groups.map(([moduleName, list]) => {
        const isCollapsed = !!collapsed[moduleName];
        const done = list.filter((l) => l.completionPercent >= 100).length;
        const duration = list.reduce((acc, l) => acc + (l.durationMs ?? 0), 0);

        return (
          <section key={moduleName} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <button
              type="button"
              className="flex w-full cursor-pointer items-start gap-2 bg-surface-soft px-3 py-2.5 text-left row-hover"
              onClick={() => setCollapsed((prev) => ({ ...prev, [moduleName]: !prev[moduleName] }))}
            >
              <span className="mt-[2px] text-ink-faint">
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </span>
              <span className="flex-1">
                {/* Titolo di sezione integrale, mandato a capo se serve. */}
                <span className="block text-[12.5px] leading-snug font-bold break-words text-ink">{moduleName}</span>
                <span className="mt-0.5 block text-[10.5px] text-ink-faint">
                  {list.length} pillole · {done} complete · {msToClock(duration)}
                </span>
              </span>
            </button>

            {!isCollapsed && (
              <ul className="divide-y divide-line">
                {list.map((lesson) => {
                  const isCurrent = state.playback.currentLessonId === lesson.id;
                  return (
                    <li
                      key={lesson.id}
                      className={`flex items-start gap-2 px-3 py-2.5 row-hover ${isCurrent ? 'bg-play-soft' : ''}`}
                    >
                      <span className="mt-[3px]" title={KIND_LABEL[lesson.kind]}>
                        <KindIcon kind={lesson.kind} />
                      </span>
                      <div className="min-w-0 flex-1">
                        {/* Titolo completo: nessun troncamento, va a capo. */}
                        <p className="text-[12.5px] leading-snug font-medium break-words text-ink">
                          {lesson.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <CompletionBadge percent={lesson.completionPercent} />
                          {lesson.durationMs && (
                            <span className="font-mono text-[10.5px] text-ink-faint">
                              {msToClock(lesson.durationMs)}
                            </span>
                          )}
                          {lesson.hasMediaLink && <Badge tone="brand">link salvato</Badge>}
                          {isCurrent && <Badge tone="play">in corso</Badge>}
                        </div>
                      </div>
                      <div className="flex flex-shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          className="btn btn-sm px-1.5"
                          title="Apri questa pillola nell'LMS"
                          aria-label={`Apri ${lesson.title}`}
                          onClick={() => void send({ type: 'OPEN_LESSON', lessonId: lesson.id })}
                        >
                          <ExternalLink size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-play px-1.5"
                          title="Avvia la riproduzione da questa pillola"
                          aria-label={`Riproduci da ${lesson.title}`}
                          onClick={() => {
                            notify('info', 'Riproduzione avviata da questa pillola.');
                            void send({ type: 'START', fromLessonId: lesson.id });
                          }}
                        >
                          <Play size={12} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}

      {state.task?.kind === 'scan' && (
        <p className="flex items-center justify-center gap-2 py-2 text-[11.5px] text-ink-faint">
          <Spinner /> Scansione in corso: l'elenco si aggiorna da solo.
        </p>
      )}
    </div>
  );
};
