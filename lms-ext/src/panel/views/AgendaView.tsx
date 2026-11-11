// ─── Agenda della didattica sincrona ─────────────────────────────────────────
// Le lezioni live programmate, con filtri per corso e per periodo, selezione
// singola o in blocco ed esportazione in un file .ics. Niente parte da solo:
// il file si scarica soltanto con il pulsante.

import { useEffect, useMemo, useRef } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  Download,
  FolderOpen,
  ListChecks,
  RefreshCw,
  RotateCcw,
  ScrollText,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react';
import type { ExportStatus, ReminderId } from '../../shared/agenda';
import {
  REMINDERS,
  addDays,
  courseCounts,
  exportStatus,
  filterSessions,
  groupByMonth,
  indexByContent,
  sessionDescription,
  sessionSummary,
  toDayInput,
} from '../../shared/agenda';
import { googleCalendarTemplateUrl } from '../../shared/ics';
import { LMS_CLASS_URL } from '../../shared/messages';
import type { ScheduledSession } from '../../shared/types';
import type { Agenda, AgendaDownload, AgendaError } from '../hooks/useAgenda';
import { Badge, Card, EmptyState, Spinner } from '../components/ui';

const GOOGLE_IMPORT_URL = 'https://calendar.google.com/calendar/r/settings/export';
const GOOGLE_NEW_CALENDAR_URL = 'https://calendar.google.com/calendar/r/settings/createcalendar';

const clock = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const weekday = (iso: string) => new Date(iso).toLocaleDateString('it-IT', { weekday: 'short' }).replace('.', '');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const fetchedLabel = (at: number) => {
  const date = new Date(at);
  if (toDayInput(date) === toDayInput(new Date())) return `oggi alle ${clock(date.toISOString())}`;
  return `il ${date.toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;
};

type PresetId = 'from-today' | 'week' | 'month' | 'all';

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'from-today', label: 'Da oggi' },
  { id: 'week', label: '7 giorni' },
  { id: 'month', label: '30 giorni' },
  { id: 'all', label: 'Tutto' },
];

const presetRange = (id: PresetId): { from: string; to: string } => {
  const today = new Date();
  if (id === 'week') return { from: toDayInput(today), to: toDayInput(addDays(today, 6)) };
  if (id === 'month') return { from: toDayInput(today), to: toDayInput(addDays(today, 29)) };
  if (id === 'all') return { from: '', to: '' };
  return { from: toDayInput(today), to: '' };
};

const StatusBadge = ({ status }: { status: ExportStatus }) => {
  if (status === 'exported')
    return (
      <Badge tone="play">
        <CircleCheck size={10} aria-hidden /> esportata
      </Badge>
    );
  if (status === 'changed') return <Badge tone="warn">orario cambiato</Badge>;
  return null;
};

const SessionRow = ({
  session,
  checked,
  status,
  onToggle,
  onGoogle,
}: {
  session: ScheduledSession;
  checked: boolean;
  status: ExportStatus;
  onToggle: () => void;
  onGoogle: () => void;
}) => {
  const summary = sessionSummary(session);
  const googleUrl = googleCalendarTemplateUrl({
    summary,
    start: session.start,
    end: session.end,
    description: sessionDescription(session, LMS_CLASS_URL),
    location: LMS_CLASS_URL,
  });

  return (
    <li className={`flex items-start gap-2 px-3 py-2.5 row-hover ${checked ? 'bg-brand-soft/50' : ''}`}>
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 flex-shrink-0 cursor-pointer accent-brand"
          checked={checked}
          onChange={onToggle}
        />
        <span className="w-8 flex-shrink-0 text-center">
          <span className="block text-[17px] leading-none font-extrabold text-ink">{new Date(session.start).getDate()}</span>
          <span className="mt-0.5 block text-[10px] font-semibold text-ink-faint uppercase">{weekday(session.start)}</span>
        </span>
        <span className="min-w-0 flex-1">
          {/* Corso e titolo integrali: vanno a capo, mai troncati. */}
          <span className="block text-[12.5px] leading-snug font-bold break-words text-ink">
            {session.course || 'Corso non indicato'}
          </span>
          {session.title && (
            <span className="block text-[12px] leading-snug break-words text-ink-soft">{session.title}</span>
          )}
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10.5px] text-ink-faint">
              {clock(session.start)}–{clock(session.end)}
            </span>
            {session.teacher && <span className="text-[10.5px] text-ink-faint">· {session.teacher}</span>}
            <StatusBadge status={status} />
          </span>
        </span>
      </label>
      <a
        className="btn btn-sm flex-shrink-0 px-1.5 no-underline"
        href={googleUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Aggiungi a Google Calendar"
        aria-label={`Aggiungi a Google Calendar: ${summary}`}
        onClick={onGoogle}
      >
        <CalendarPlus size={12} />
      </a>
    </li>
  );
};

const ErrorCard = ({
  error,
  onRetry,
  onReadPage,
  onDismiss,
}: {
  error: AgendaError;
  onRetry: () => void;
  onReadPage: () => void;
  onDismiss: () => void;
}) => (
  <Card className="border-warn/40 bg-warn-soft">
    <div className="flex items-start gap-2.5">
      <TriangleAlert size={16} className="mt-0.5 flex-shrink-0 text-warn" />
      <div className="min-w-0 flex-1">
        <h3 className="text-[12.5px] font-bold text-ink">
          {error.source === 'api'
            ? "La chiamata all'API delle lezioni non è andata a buon fine"
            : 'Non sono riuscito a leggere la pagina delle lezioni'}
        </h3>
        <p className="mt-0.5 text-[11.5px] leading-snug break-words text-ink-soft">Motivo: {error.message}.</p>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
          Puoi riprovare oppure leggere le lezioni direttamente dalla pagina «Lezioni programmate».
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" className="btn btn-sm" onClick={onRetry}>
            <RotateCcw size={12} /> Riprova
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onReadPage}>
            <ScrollText size={12} /> {error.source === 'api' ? 'Leggi dalla pagina' : 'Rileggi la pagina'}
          </button>
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-ink-faint">
          La lettura apre «Lezioni programmate» in questa scheda e scorre tutto l'elenco: se stavi seguendo un corso,
          la scansione delle pillole andrà ripetuta.
        </p>
      </div>
      <button type="button" className="btn btn-ghost btn-sm px-1" onClick={onDismiss} aria-label="Chiudi avviso">
        <X size={12} />
      </button>
    </div>
  </Card>
);

const ImportHelp = ({
  download,
  reminders,
  onDismiss,
}: {
  download: AgendaDownload;
  reminders: readonly ReminderId[];
  onDismiss: () => void;
}) => {
  const reminderText = REMINDERS.filter((r) => reminders.includes(r.id))
    .map((r) => r.label)
    .join(' e ');
  const link = 'font-semibold text-brand underline underline-offset-2';

  return (
    <Card
      title="Aggiungi al calendario"
      icon={<CalendarCheck size={12} />}
      action={
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDismiss} aria-label="Chiudi le istruzioni">
          <X size={12} />
        </button>
      }
    >
      <p className="text-[11.5px] leading-snug text-ink-soft">
        Ho scaricato <strong className="break-words text-ink">{download.filename}</strong> (
        {plural(download.count, 'lezione', 'lezioni')}) in Download › UniBoost_Calendario.
      </p>
      {download.id !== null && (
        <button
          type="button"
          className="btn btn-sm mt-2"
          onClick={() => {
            if (download.id !== null) chrome.downloads.show(download.id);
          }}
        >
          <FolderOpen size={12} /> Mostra il file
        </button>
      )}

      <h4 className="mt-3 text-[12px] font-bold text-ink">Google Calendar, dal computer</h4>
      <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4 text-[11.5px] leading-snug text-ink-soft">
        <li>
          Facoltativo:{' '}
          <a className={link} href={GOOGLE_NEW_CALENDAR_URL} target="_blank" rel="noopener noreferrer">
            crea un calendario
          </a>{' '}
          «Mercatorum – Lezioni live», così le lezioni si nascondono o si eliminano in un colpo.
        </li>
        <li>
          <a className={link} href={GOOGLE_IMPORT_URL} target="_blank" rel="noopener noreferrer">
            Apri «Importa ed esporta»
          </a>
          , scegli il file appena scaricato e il calendario, poi Importa.
        </li>
        {reminderText && (
          <li>
            Google di norma non importa i promemoria del file: imposta «{reminderText}» tra le notifiche predefinite di
            quel calendario.
          </li>
        )}
      </ol>

      <h4 className="mt-3 text-[12px] font-bold text-ink">Calendario di Apple e Outlook</h4>
      <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
        Apri il file scaricato: il programma propone di aggiungere tutte le lezioni.
      </p>
    </Card>
  );
};

export const AgendaView = ({ agenda }: { agenda: Agenda }) => {
  const {
    schedule,
    phase,
    error,
    filters,
    setFilters,
    selected,
    registry,
    reminders,
    download,
    returnUrl,
    autoRefresh,
  } = agenda;
  const sessions = useMemo(() => schedule?.sessions ?? [], [schedule]);
  const busy = phase !== 'idle';
  const helpRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    autoRefresh();
  }, [autoRefresh]);

  // Dopo il download le istruzioni compaiono in cima: le portiamo in vista.
  useEffect(() => {
    if (download) helpRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [download]);

  const byContent = useMemo(() => indexByContent(registry), [registry]);
  const courses = useMemo(() => courseCounts(sessions), [sessions]);
  const visible = useMemo(() => filterSessions(sessions, filters), [sessions, filters]);
  const statuses = useMemo(
    () => new Map(visible.map((s) => [s.key, exportStatus(s, registry, byContent)] as const)),
    [visible, registry, byContent],
  );
  const months = useMemo(() => groupByMonth(visible), [visible]);

  // Si esportano solo le selezionate tra quelle visibili.
  const chosen = visible.filter((s) => selected.has(s.key));
  const hiddenChosen = sessions.filter((s) => selected.has(s.key)).length - chosen.length;
  const pending = visible.filter((s) => statuses.get(s.key) !== 'exported');
  const activePreset = PRESETS.find(({ id }) => {
    const range = presetRange(id);
    return range.from === filters.from && range.to === filters.to;
  })?.id;

  const toggleCourse = (course: string) =>
    setFilters((prev) => ({
      ...prev,
      courses: prev.courses.includes(course) ? prev.courses.filter((c) => c !== course) : [...prev.courses, course],
    }));

  return (
    <div className="flex flex-col gap-2.5">
      <Card
        title="Didattica sincrona"
        icon={<CalendarDays size={12} />}
        action={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void agenda.fetchFromApi()}
            disabled={busy}
            aria-label="Aggiorna l'elenco"
            title="Aggiorna l'elenco"
          >
            <RefreshCw size={13} className={phase === 'loading' ? 'spin' : undefined} />
          </button>
        }
      >
        <p className="text-[12px] leading-snug text-ink-soft">
          {schedule ? (
            <>
              <strong className="text-ink">{plural(sessions.length, 'lezione programmata', 'lezioni programmate')}</strong>
              {` · aggiornate ${fetchedLabel(schedule.fetchedAt)}`}
              {schedule.source === 'page' ? ' (lette dalla pagina)' : ''}
            </>
          ) : (
            "Le lezioni live dell'ateneo, da portare nel tuo calendario."
          )}
        </p>
        {returnUrl && !busy && (
          <button type="button" className="btn btn-sm mt-2" onClick={agenda.returnToPrevious}>
            <Undo2 size={12} /> Torna alla pagina di prima
          </button>
        )}
      </Card>

      {phase === 'loading' && (
        <Card>
          <p className="flex items-center gap-2 text-[12px] text-ink-soft">
            <Spinner /> Scarico le lezioni programmate…
          </p>
        </Card>
      )}

      {phase === 'reading' && (
        <Card>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-[12px] text-ink-soft">
              <Spinner /> Scorro la pagina e leggo le lezioni…
            </p>
            <button type="button" className="btn btn-sm" onClick={agenda.cancelRead}>
              Annulla
            </button>
          </div>
        </Card>
      )}

      {error && !busy && (
        <ErrorCard
          error={error}
          onRetry={() => void agenda.fetchFromApi()}
          onReadPage={() => void agenda.readFromPage()}
          onDismiss={agenda.dismissError}
        />
      )}

      {download && (
        <div ref={helpRef} className="scroll-mt-2.5">
          <ImportHelp download={download} reminders={reminders} onDismiss={agenda.dismissDownload} />
        </div>
      )}

      {!busy && !error && !schedule && (
        <Card>
          <EmptyState
            icon={<CalendarDays size={18} />}
            title="Agenda vuota"
            description="Scarica l'elenco delle lezioni live programmate dall'ateneo."
            action={
              <button type="button" className="btn btn-primary" onClick={() => void agenda.fetchFromApi()}>
                <RefreshCw size={14} /> Scarica l'elenco
              </button>
            }
          />
        </Card>
      )}

      {!busy && schedule && sessions.length === 0 && (
        <Card>
          <EmptyState
            icon={<CalendarDays size={18} />}
            title="Nessuna lezione live programmata"
            description="Quando l'ateneo ne pubblica di nuove le trovi qui: aggiorna l'elenco con il pulsante in alto."
          />
        </Card>
      )}

      {sessions.length > 0 && (
        <>
          <section className="card flex flex-col gap-3">
            <div>
              <h3 className="card-title mb-1.5">Corso</h3>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className={`chip ${filters.courses.length === 0 ? 'chip-active' : ''}`}
                  aria-pressed={filters.courses.length === 0}
                  onClick={() => setFilters((prev) => ({ ...prev, courses: [] }))}
                >
                  Tutti · {sessions.length}
                </button>
                {courses.map(({ course, count }) => {
                  const on = filters.courses.includes(course);
                  return (
                    <button
                      key={course || '-'}
                      type="button"
                      className={`chip rounded-2xl text-left ${on ? 'chip-active' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggleCourse(course)}
                    >
                      {course || 'Corso non indicato'} · {count}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="card-title mb-1.5">Periodo</h3>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-ink-soft">
                  Dal
                  <input
                    type="date"
                    className="field"
                    value={filters.from}
                    max={filters.to || undefined}
                    onChange={(e) => setFilters((prev) => ({ ...prev, from: e.target.value }))}
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-ink-soft">
                  Al
                  <input
                    type="date"
                    className="field"
                    value={filters.to}
                    min={filters.from || undefined}
                    onChange={(e) => setFilters((prev) => ({ ...prev, to: e.target.value }))}
                  />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRESETS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={`chip ${activePreset === id ? 'chip-active' : ''}`}
                    aria-pressed={activePreset === id}
                    onClick={() => setFilters((prev) => ({ ...prev, ...presetRange(id) }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
              <p className="w-full text-[11px] text-ink-faint">
                {plural(visible.length, 'lezione visibile', 'lezioni visibili')} ·{' '}
                {plural(chosen.length, 'selezionata', 'selezionate')}
              </p>
              <button
                type="button"
                className="btn btn-sm"
                disabled={visible.length === 0}
                onClick={() => agenda.selectOnly(visible.map((s) => s.key))}
              >
                <ListChecks size={12} /> Tutte
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={pending.length === 0}
                title="Mai esportate, oppure con l'orario cambiato dopo l'esportazione"
                onClick={() => agenda.selectOnly(pending.map((s) => s.key))}
              >
                Solo nuove · {pending.length}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={selected.size === 0}
                onClick={() => agenda.selectOnly([])}
              >
                Nessuna
              </button>
            </div>
          </section>

          {visible.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CalendarDays size={18} />}
                title="Nessuna lezione con questi filtri"
                description="Allarga il periodo oppure scegli altri corsi."
                action={
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setFilters({ courses: [], from: '', to: '' })}
                  >
                    Mostra tutte
                  </button>
                }
              />
            </Card>
          ) : (
            months.map((month) => (
              <section key={month.key} className="overflow-hidden rounded-2xl border border-line bg-surface">
                <header className="flex items-center justify-between gap-2 bg-surface-soft px-3 py-2">
                  <h3 className="text-[12.5px] font-bold text-ink">{month.label}</h3>
                  <span className="text-[10.5px] text-ink-faint">
                    {plural(month.sessions.length, 'lezione', 'lezioni')}
                  </span>
                </header>
                <ul className="divide-y divide-line">
                  {month.sessions.map((session) => (
                    <SessionRow
                      key={session.key}
                      session={session}
                      checked={selected.has(session.key)}
                      status={statuses.get(session.key) ?? 'new'}
                      onToggle={() => agenda.toggleSelected(session.key)}
                      onGoogle={() => agenda.markAddedToGoogle(session)}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}

          <div className="card sticky bottom-0 z-10 flex flex-col gap-2 shadow-[0_-6px_16px_rgba(47,36,24,0.12)]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[10.5px] font-bold tracking-[0.06em] text-ink-faint uppercase">
                Promemoria
              </span>
              {REMINDERS.map(({ id, label }) => {
                const on = reminders.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`chip ${on ? 'chip-active' : ''}`}
                    aria-pressed={on}
                    onClick={() => agenda.toggleReminder(id)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={chosen.length === 0 || busy}
              onClick={() => void agenda.exportIcs(chosen)}
            >
              <Download size={14} />
              {chosen.length > 0
                ? `Scarica .ics · ${plural(chosen.length, 'lezione', 'lezioni')}`
                : 'Seleziona le lezioni da esportare'}
            </button>
            {hiddenChosen > 0 && (
              <p className="text-[10.5px] leading-snug text-warn">
                {plural(hiddenChosen, 'lezione selezionata è', 'lezioni selezionate sono')} fuori dai filtri: non{' '}
                {hiddenChosen === 1 ? 'finirà' : 'finiranno'} nel file.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};
