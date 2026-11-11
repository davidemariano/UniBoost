// ─── Panoramica: stato del corso, riproduzione e statistiche ─────────────────

import { useEffect, useState } from 'react';
import {
  Clock,
  Crown,
  Filter,
  ListTree,
  Pause,
  Play,
  RefreshCw,
  SkipForward,
  Trash2,
  Zap,
} from 'lucide-react';
import { PREMIUM_CHECKOUT_URL, PREMIUM_FEATURES } from '../../shared/messages';
import { msToClock, msToHuman, formatTime, clampPercent } from '../../shared/format';
import type { PlaybackFilter, Settings } from '../../shared/types';
import type { Bridge } from '../hooks/useBridge';
import { Badge, Card, EmptyState, ProgressBar, Spinner, StatTile } from '../components/ui';

const FILTERS: { value: PlaybackFilter; label: string; hint: string }[] = [
  { value: 'ALL', label: 'Tutte', hint: 'Riproduce tutte le pillole in ordine' },
  { value: 'INCOMPLETE', label: 'Da completare', hint: 'Solo le pillole sotto il 100%' },
  { value: 'VIDEO_ONLY', label: 'Solo video', hint: 'Salta obiettivi, test e dispense' },
];

const Countdown = ({ endsAt }: { endsAt: number }) => {
  const [remainingMs, setRemainingMs] = useState(0);
  useEffect(() => {
    const tick = () => setRemainingMs(Math.max(0, endsAt - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);
  return <span className="font-mono">{msToClock(remainingMs)}</span>;
};

interface Props {
  bridge: Bridge;
  settings: Settings;
  onSettings: (patch: Partial<Settings>) => void;
  isPremium: boolean;
  onOpenLessons: () => void;
  onOpenSettings: () => void;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

export const OverviewView = ({
  bridge,
  settings,
  onSettings,
  isPremium,
  onOpenLessons,
  onOpenSettings,
  notify,
}: Props) => {
  const { state, logs, send, clearLogs } = bridge;
  const { lessons, playback, task } = state;

  const scanned = lessons.length > 0;
  const completed = lessons.filter((l) => l.completionPercent >= 100).length;
  const remainingMs = Math.max(0, state.totalDurationMs - state.completedDurationMs);
  const completionPercent = state.totalDurationMs > 0
    ? clampPercent((state.completedDurationMs / state.totalDurationMs) * 100)
    : scanned
      ? clampPercent((completed / lessons.length) * 100)
      : 0;

  const current = lessons.find((l) => l.id === playback.currentLessonId);
  const queueTotal = playback.queueIds.length;
  const queuePercent = queueTotal > 0 ? clampPercent(((playback.queueIndex + 1) / queueTotal) * 100) : 0;

  const scanning = task?.kind === 'scan';

  const runScan = async () => {
    notify('info', 'Scansione avviata: apro le sezioni del corso…');
    await send({ type: 'SCAN' });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <Card
        title="Corso"
        icon={<ListTree size={12} />}
        action={
          scanned ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenLessons}>
              Vedi lezioni
            </button>
          ) : undefined
        }
      >
        <p className="text-[13px] leading-snug font-semibold text-ink">
          {state.courseName || 'Corso non riconosciuto'}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge tone={scanned ? 'play' : 'neutral'}>{lessons.length} pillole</Badge>
          <Badge tone="neutral">{new Set(lessons.map((l) => l.moduleName)).size} sezioni</Badge>
          {state.media.slides > 0 && <Badge tone="brand">{state.media.slides} dispense</Badge>}
          {state.scannedAt && (
            <span className="text-[10.5px] text-ink-faint">Scansione {formatTime(state.scannedAt)}</span>
          )}
        </div>

        <button
          type="button"
          className={`btn btn-lg mt-3 ${scanned ? '' : 'btn-primary'}`}
          disabled={!!task}
          onClick={() => void runScan()}
        >
          {scanning ? <Spinner /> : <RefreshCw size={14} />}
          {scanning ? 'Scansione in corso…' : scanned ? 'Aggiorna scansione' : 'Scansiona le pillole'}
        </button>
      </Card>

      {task && (
        <Card title={task.label} icon={<Spinner size={12} />}>
          <ProgressBar value={task.total > 0 ? (task.current / task.total) * 100 : 0} tone="brand" />
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-soft">
            <span>
              {task.current} / {task.total}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => void send({ type: 'CANCEL_TASK' })}>
              Annulla
            </button>
          </div>
        </Card>
      )}

      <Card title="Riproduzione automatica" icon={<Play size={12} />}>
        {!scanned ? (
          <EmptyState
            icon={<ListTree size={18} />}
            title="Nessuna pillola in memoria"
            description="Esegui la scansione: UniBoost apre tutte le sezioni del corso e legge titoli, durate e percentuali di completamento."
          />
        ) : playback.isPlaying ? (
          <div className="flex flex-col gap-2.5">
            <div className="rounded-xl border border-line bg-play-soft p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.06em] text-play uppercase">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-play opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-play" />
                </span>
                In riproduzione {playback.queueIndex + 1} / {queueTotal}
              </div>
              {/* Titolo integrale, su più righe: non lo tronchiamo mai. */}
              <p className="mt-1 text-[12.5px] leading-snug font-semibold text-ink">
                {current?.title ?? 'Pillola in corso'}
              </p>
              {current && <p className="mt-0.5 text-[11px] text-ink-soft">{current.moduleName}</p>}
              {playback.currentEndsAt && (
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-soft">
                  <Clock size={11} /> Passa alla successiva tra <Countdown endsAt={playback.currentEndsAt} />
                </p>
              )}
            </div>
            <ProgressBar value={queuePercent} tone="play" />
            <div className="flex gap-2">
              <button type="button" className="btn btn-danger flex-1" onClick={() => void send({ type: 'PAUSE' })}>
                <Pause size={14} /> Pausa
              </button>
              <button type="button" className="btn" onClick={() => void send({ type: 'SKIP' })}>
                <SkipForward size={14} /> Salta
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink-soft">
                <Filter size={12} /> Cosa riprodurre
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    title={f.hint}
                    className={`chip ${settings.filter === f.value ? 'chip-active' : ''}`}
                    onClick={() => onSettings({ filter: f.value })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-ink-faint">
                {FILTERS.find((f) => f.value === settings.filter)?.hint}. Riparte dalla pillola successiva
                all'ultima riprodotta; per scegliere un punto esatto usa la scheda <strong>Lezioni</strong>.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-lg btn-play"
              disabled={!!task}
              onClick={() => void send({ type: 'START' })}
            >
              <Play size={15} /> Avvia studio
            </button>
          </div>
        )}
      </Card>

      {scanned && (
        <Card title="Statistiche materia" icon={<Zap size={12} />}>
          <div className="grid grid-cols-2 gap-2">
            <StatTile label="Durata totale" value={msToClock(state.totalDurationMs)} />
            <StatTile label="Da guardare" value={msToClock(remainingMs)} />
            <StatTile label="Completate" value={`${completed}/${lessons.length}`} hint="pillole al 100%" />
            <StatTile label="Link media" value={`${state.media.mediaLinks}`} hint="video già indicizzati" />
          </div>
          <div className="mt-2.5">
            <div className="mb-1 flex justify-between text-[11px] text-ink-soft">
              <span>Avanzamento del corso</span>
              <span className="font-bold text-ink">{completionPercent}%</span>
            </div>
            <ProgressBar value={completionPercent} />
          </div>
          <p className="mt-2.5 rounded-xl bg-warn-soft px-2.5 py-2 text-[11px] leading-relaxed text-warn">
            Guardando i video a <strong>1.25x</strong> risparmieresti circa{' '}
            <strong>{msToHuman(state.totalDurationMs * 0.2)}</strong> sul totale.
          </p>
        </Card>
      )}

      {!isPremium && (
        <Card className="border-gold/40 bg-gold-soft">
          <div className="flex items-start gap-2.5">
            <Crown size={16} className="mt-0.5 flex-shrink-0 text-gold" />
            <div>
              <h3 className="text-[12.5px] font-bold text-ink">Stai usando UniBoost gratuito</h3>
              <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">
                Scansione, riproduzione automatica, elenco lezioni, download delle dispense e la tutor
                Ambra con Gemini Nano sono inclusi. Con la licenza Premium sblocchi anche:
              </p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {PREMIUM_FEATURES.map((feature) => (
                  <li key={feature} className="text-[11.5px] leading-snug text-ink-soft">
                    • {feature}
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <a
                  className="btn btn-primary btn-sm no-underline"
                  href={PREMIUM_CHECKOUT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Acquista Premium
                </a>
                <button type="button" className="btn btn-sm" onClick={onOpenSettings}>
                  Ho già una licenza
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card
        title="Attività"
        icon={<Clock size={12} />}
        action={
          logs.length > 0 ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearLogs} aria-label="Svuota registro">
              <Trash2 size={12} />
            </button>
          ) : undefined
        }
      >
        {logs.length === 0 ? (
          <p className="text-[11.5px] text-ink-faint">
            Qui compaiono in tempo reale le operazioni eseguite sulla pagina dell'LMS.
          </p>
        ) : (
          <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto">
            {[...logs].reverse().map((entry) => (
              <li key={entry.id} className="flex gap-2 text-[11.5px] leading-snug">
                <span className="mt-[1px] font-mono text-[10px] text-ink-faint">{formatTime(entry.at)}</span>
                <span
                  className={
                    entry.level === 'error'
                      ? 'text-danger'
                      : entry.level === 'warn'
                        ? 'text-warn'
                        : entry.level === 'success'
                          ? 'text-play'
                          : 'text-ink-soft'
                  }
                >
                  {entry.text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
