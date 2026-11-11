// ─── Test di fine lezione: ripasso guidato da Ambra ──────────────────────────
// UniBoost non risponde al posto dello studente: apre il test, ne legge le
// domande e prepara un ripasso che copre tutti i concetti necessari.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Crown,
  Database,
  Lock,
  RefreshCw,
  Send,
  Sparkles,
  TriangleAlert,
  User,
} from 'lucide-react';
import { PREMIUM_CHECKOUT_URL } from '../../shared/messages';
import type { ChatMessage, LessonDTO, QuizExtraction } from '../../shared/types';
import { formatTime } from '../../shared/format';
import { readStorage, writeStorage } from '../bridge';
import { TEST_SYSTEM, buildTestFallback, buildTestOpening, streamAmbra } from '../ai';
import type { Bridge } from '../hooks/useBridge';
import { Badge, Card, EmptyState, ProgressBar, Spinner } from '../components/ui';

const PREP_KEY = 'uniboostTestPrep';

interface TestPrep {
  moduleName: string;
  summary: string;
  quiz: QuizExtraction;
  generatedAt: number;
  thread: ChatMessage[];
  /** Conversazione aperta sul server: le domande successive non rispediscono
   *  trascrizione e quiz, basta il riferimento all'interazione. */
  interactionId?: string;
}

type PrepDb = Record<string, Record<string, TestPrep>>;

interface TestSection {
  moduleNumber: string;
  moduleName: string;
  /** Pillola da cui aprire la lezione per raggiungere il pulsante "Esegui". */
  anchor: LessonDTO;
  /** Tutte le pillole della lezione: sono il contesto del ripasso. */
  contextLessons: LessonDTO[];
}

interface Props {
  bridge: Bridge;
  isPremium: boolean;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

export const TestView = ({ bridge, isPremium, notify }: Props) => {
  const { state, send } = bridge;
  const courseKey = state.courseName || 'generico';

  const [preps, setPreps] = useState<Record<string, TestPrep>>({});
  const [openModule, setOpenModule] = useState<string | null>(null);
  const [busyModule, setBusyModule] = useState<string | null>(null);
  const [step, setStep] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [streaming, setStreaming] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const stored = await readStorage<PrepDb>(PREP_KEY);
      setPreps(stored?.[courseKey] ?? {});
    })();
  }, [courseKey]);

  const persist = useCallback(
    async (next: Record<string, TestPrep>) => {
      const stored = (await readStorage<PrepDb>(PREP_KEY)) ?? {};
      stored[courseKey] = next;
      await writeStorage(PREP_KEY, stored);
    },
    [courseKey],
  );

  // Il "Test di fine lezione" non è una pillola dell'elenco: è un pulsante
  // dentro la pagina della lezione. Quindi elenchiamo le lezioni del corso e
  // apriamo il test dalla lezione, non da una pillola che porta quel titolo.
  const sections = useMemo<TestSection[]>(() => {
    const byModule = new Map<string, LessonDTO[]>();
    for (const lesson of state.lessons) {
      const list = byModule.get(lesson.moduleName) ?? [];
      list.push(lesson);
      byModule.set(lesson.moduleName, list);
    }

    // Da dove aprire la lezione: la pillola del test se l'ateneo la espone,
    // altrimenti un video (apre di sicuro la pagina con il pulsante "Esegui").
    const pickAnchor = (lessons: LessonDTO[]): LessonDTO =>
      lessons.find((l) => l.kind === 'test') ??
      lessons.find((l) => l.kind === 'video') ??
      lessons[0];

    return [...byModule.entries()]
      .map(([moduleName, lessons]) => ({
        moduleNumber: lessons[0].moduleNumber,
        moduleName,
        anchor: pickAnchor(lessons),
        contextLessons: lessons.filter((l) => l.kind !== 'test'),
      }))
      .filter((section) => section.contextLessons.length > 0);
  }, [state.lessons]);

  const { transcripts, transcriptsTotal, transcriptsUnavailable } = state.media;
  const ready = transcriptsTotal > 0 && transcripts >= transcriptsTotal;
  const memorizing = state.task?.kind === 'transcripts' || state.task?.kind === 'harvest';

  const prepare = async (section: TestSection) => {
    setBusyModule(section.moduleName);
    setError(null);
    setOpenModule(section.moduleName);

    try {
      setStep('Apro la lezione e il suo test…');
      const opened = await send({ type: 'OPEN_TEST', lessonId: section.anchor.id });
      if (!opened?.ok || !opened.quiz) {
        setError(opened && 'error' in opened ? opened.error : 'Non sono riuscito ad aprire il test.');
        return;
      }

      setStep('Recupero le trascrizioni della lezione…');
      // Il test verifica tutta la lezione: passiamo le sue pillole, non il test.
      const collected = await send({
        type: 'GET_TRANSCRIPTS',
        lessonIds: section.contextLessons.map((lesson) => lesson.id),
      });
      const transcript = collected?.ok ? collected.transcript : undefined;
      if (!transcript?.text) {
        setError('Trascrizioni non disponibili per questa lezione: rilancia la memorizzazione.');
        return;
      }
      if (transcript.missing.length > 0) {
        notify('warn', `${transcript.missing.length} pillole senza trascrizione: il ripasso potrebbe essere parziale.`);
      }

      setStep('Ambra sta preparando il ripasso…');
      setStreaming('');
      const result = await streamAmbra({
        prompt: buildTestOpening(opened.quiz, transcript.text, transcript.titles),
        systemInstruction: TEST_SYSTEM,
        onChunk: setStreaming,
      });
      if (!result.text) {
        setError(result.error ?? 'Ambra non ha risposto. Riprova fra poco.');
        return;
      }

      const prep: TestPrep = {
        moduleName: section.moduleName,
        summary: result.text,
        quiz: opened.quiz,
        generatedAt: Date.now(),
        thread: [],
        interactionId: result.interactionId,
      };
      const next = { ...preps, [section.moduleName]: prep };
      setPreps(next);
      void persist(next);
      notify('success', 'Ripasso pronto. Il test resta aperto nella pagina: le risposte le scegli tu.');
    } finally {
      setBusyModule(null);
      setStep('');
      setStreaming(null);
    }
  };

  const ask = async (section: TestSection) => {
    const prep = preps[section.moduleName];
    const text = question.trim();
    if (!prep || !text || streaming !== null) return;

    setQuestion('');
    setStreaming('');
    const withUser: ChatMessage[] = [...prep.thread, { role: 'user', text, at: Date.now() }];
    setPreps((prev) => ({ ...prev, [section.moduleName]: { ...prep, thread: withUser } }));

    let result = await streamAmbra({
      prompt: prep.interactionId ? text : buildTestFallback(text, prep.quiz, prep.summary),
      systemInstruction: TEST_SYSTEM,
      previousInteractionId: prep.interactionId ?? null,
      onChunk: setStreaming,
    });

    // Se la conversazione sul server è scaduta ripartiamo dal ripasso salvato.
    if (result.retryWithoutState && prep.interactionId) {
      result = await streamAmbra({
        prompt: buildTestFallback(text, prep.quiz, prep.summary),
        systemInstruction: TEST_SYSTEM,
        onChunk: setStreaming,
      });
    }

    const thread: ChatMessage[] = [
      ...withUser,
      { role: 'assistant', text: result.text || `Errore: ${result.error ?? 'sconosciuto'}`, at: Date.now() },
    ];
    const next = {
      ...preps,
      [section.moduleName]: {
        ...prep,
        thread,
        interactionId: result.interactionId ?? prep.interactionId,
      },
    };
    setPreps(next);
    setStreaming(null);
    void persist(next);
  };

  if (!isPremium) {
    return (
      <Card className="border-tutor/40 bg-tutor-soft">
        <EmptyState
          icon={<BookOpenCheck size={18} />}
          title="Preparazione al test: funzione Premium"
          description="Ambra legge le domande del test e la trascrizione della lezione, poi prepara un ripasso che copre tutti i concetti necessari — senza mai svelare le risposte."
          action={
            <a className="btn btn-primary no-underline" href={PREMIUM_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">
              <Crown size={14} /> Acquista Premium
            </a>
          }
        />
      </Card>
    );
  }

  if (state.lessons.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<BookOpenCheck size={18} />}
          title="Nessuna lezione in memoria"
          description="Esegui la scansione dalla scheda Home: servono l'elenco delle pillole e i sottotitoli della materia."
        />
      </Card>
    );
  }

  if (!ready) {
    return (
      <div className="flex flex-col gap-2.5">
        <Card className="border-warn/40 bg-warn-soft">
          <div className="flex items-start gap-2.5">
            <Lock size={16} className="mt-0.5 flex-shrink-0 text-warn" />
            <div>
              <h3 className="text-[12.5px] font-bold text-ink">Scheda bloccata</h3>
              <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">
                Per preparare i test servono i sottotitoli di <strong>tutta la materia</strong> in memoria: Ambra
                usa la trascrizione della lezione per costruire il ripasso.
              </p>
            </div>
          </div>
        </Card>

        <Card title="Sottotitoli memorizzati" icon={<Database size={12} />}>
          <ProgressBar
            value={transcriptsTotal > 0 ? (transcripts / transcriptsTotal) * 100 : 0}
            tone={ready ? 'play' : 'warn'}
          />
          <p className="mt-1.5 text-[11.5px] text-ink-soft">
            {transcripts} di {transcriptsTotal} pillole video
            {transcriptsUnavailable > 0 &&
              ` · ${transcriptsUnavailable} senza sottotitoli sulla piattaforma ${
                transcriptsUnavailable === 1 ? '(esclusa)' : '(escluse)'
              }`}
          </p>

          {state.task ? (
            <div className="mt-2.5">
              <p className="mb-1 flex items-center gap-1.5 text-[11.5px] text-ink-soft">
                <Spinner /> {state.task.label}
              </p>
              <ProgressBar value={state.task.total > 0 ? (state.task.current / state.task.total) * 100 : 0} />
              <button
                type="button"
                className="btn btn-sm mt-1.5"
                onClick={() => void send({ type: 'CANCEL_TASK' })}
              >
                Annulla
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-lg btn-primary mt-2.5"
              disabled={memorizing}
              onClick={() => {
                notify('info', 'Memorizzazione avviata: lascia aperta la pagina dell’LMS.');
                void send({ type: 'MEMORIZE_TRANSCRIPTS' });
              }}
            >
              <Database size={14} /> Memorizza i sottotitoli della materia
            </button>
          )}

          {!state.task && transcriptsUnavailable > 0 && (
            <button
              type="button"
              className="btn mt-1.5 w-full"
              onClick={() => {
                notify('info', 'Riprovo le pillole senza sottotitoli.');
                void send({ type: 'MEMORIZE_TRANSCRIPTS', retry: true });
              }}
            >
              <RefreshCw size={13} />{' '}
              {transcriptsUnavailable === 1
                ? 'Riprova la pillola esclusa'
                : `Riprova le ${transcriptsUnavailable} pillole escluse`}
            </button>
          )}

          <p className="mt-2 flex gap-2 text-[11px] leading-relaxed text-ink-faint">
            <TriangleAlert size={12} className="mt-[1px] flex-shrink-0" />
            La prima volta UniBoost apre le pillole una per una per recuperare i link: può volerci qualche
            minuto. Il testo resta salvato, le volte successive è immediato.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Card className="bg-tutor-soft">
        <div className="flex gap-2">
          <Sparkles size={13} className="mt-[2px] flex-shrink-0 text-tutor" />
          <p className="text-[11.5px] leading-relaxed text-ink-soft">
            Scegli una lezione: Ambra apre il suo test di fine lezione, legge le domande e prepara un
            ripasso di tutta la lezione.{' '}
            <strong className="text-ink">Non indica le risposte corrette</strong>: il test lo sostieni tu.
            Non tutte le lezioni ne hanno uno: se manca, te lo dice appena apre la pagina.
          </p>
        </div>
      </Card>

      {sections.length === 0 && (
        <Card>
          <EmptyState
            icon={<BookOpenCheck size={18} />}
            title="Nessuna lezione da preparare"
            description="L'elenco delle pillole è vuoto: esegui la scansione dalla scheda Home, poi torna qui."
          />
        </Card>
      )}

      {sections.map((section) => {
        const prep = preps[section.moduleName];
        const isOpen = openModule === section.moduleName;
        const isBusy = busyModule === section.moduleName;

        return (
          <Card key={section.moduleName}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-[12.5px] leading-snug font-bold break-words text-ink">{section.moduleName}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="neutral">{section.contextLessons.length} pillole</Badge>
                  {prep ? (
                    <>
                      <Badge tone="play">ripasso pronto</Badge>
                      <span className="text-[10.5px] text-ink-faint">{formatTime(prep.generatedAt)}</span>
                    </>
                  ) : (
                    <Badge tone="warn">da preparare</Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex gap-1.5">
              <button
                type="button"
                className={`btn flex-1 ${prep ? '' : 'btn-primary'}`}
                disabled={!!busyModule || !!state.task}
                onClick={() => void prepare(section)}
              >
                {isBusy ? <Spinner /> : <RefreshCw size={13} />}
                {prep ? 'Rigenera ripasso' : 'Preparami al test'}
              </button>
              {prep && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setOpenModule(isOpen ? null : section.moduleName)}
                >
                  {isOpen ? 'Chiudi' : 'Apri ripasso'}
                </button>
              )}
            </div>

            {isBusy && step && (
              <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-ink-soft">
                <Spinner /> {step}
              </p>
            )}
            {isOpen && error && <p className="mt-2 text-[11.5px] font-medium text-danger">{error}</p>}

            {isOpen && !prep && isBusy && streaming !== null && (
              <div className="mt-2.5 border-t border-line pt-2.5">
                <p className="mb-1.5 text-[10px] font-bold tracking-[0.06em] text-ink-faint uppercase">
                  Ripasso in arrivo
                </p>
                <div className="max-h-80 overflow-y-auto rounded-xl bg-surface-soft p-2.5 text-[12px] leading-relaxed whitespace-pre-wrap text-ink">
                  {streaming || 'Ambra sta scrivendo…'}
                </div>
              </div>
            )}

            {isOpen && prep && (
              <div className="mt-2.5 flex flex-col gap-2 border-t border-line pt-2.5">
                <p className="text-[10px] font-bold tracking-[0.06em] text-ink-faint uppercase">
                  Ripasso · {prep.quiz.domande.length} domande analizzate
                </p>
                <div className="max-h-80 overflow-y-auto rounded-xl bg-surface-soft p-2.5 text-[12px] leading-relaxed whitespace-pre-wrap text-ink">
                  {isBusy && streaming !== null ? streaming : prep.summary}
                </div>

                {prep.thread.length > 0 && (
                  <ul className="flex flex-col gap-2">
                    {prep.thread.map((message, index) => (
                      <li
                        key={`${message.at}-${index}`}
                        className={message.role === 'user' ? 'flex justify-end' : 'flex'}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap ${
                            message.role === 'user'
                              ? 'rounded-br-sm bg-brand text-on-brand'
                              : 'rounded-bl-sm border border-line bg-surface text-ink'
                          }`}
                        >
                          <span
                            className={`mb-1 flex items-center gap-1 text-[9.5px] font-bold tracking-[0.08em] uppercase ${
                              message.role === 'user' ? 'text-on-brand/70' : 'text-tutor'
                            }`}
                          >
                            {message.role === 'user' ? <User size={9} /> : <Sparkles size={9} />}
                            {message.role === 'user' ? 'Tu' : 'Ambra'}
                          </span>
                          {message.text}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {streaming !== null && !isBusy && (
                  <div className="flex">
                    <div className="max-w-[88%] rounded-2xl rounded-bl-sm border border-line bg-surface px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap text-ink">
                      <span className="mb-1 flex items-center gap-1 text-[9.5px] font-bold tracking-[0.08em] text-tutor uppercase">
                        <Sparkles size={9} /> Ambra
                      </span>
                      {streaming || '…'}
                    </div>
                  </div>
                )}

                <div className="flex items-end gap-1.5">
                  <textarea
                    className="field max-h-24 min-h-[38px] resize-none"
                    rows={1}
                    placeholder="Chiedi un chiarimento su questo argomento…"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void ask(section);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!question.trim() || streaming !== null}
                    onClick={() => void ask(section)}
                    aria-label="Invia"
                  >
                    {streaming !== null ? <Spinner /> : <Send size={14} />}
                  </button>
                </div>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
};
