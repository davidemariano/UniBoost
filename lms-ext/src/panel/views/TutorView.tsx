// ─── Tutor Ambra ─────────────────────────────────────────────────────────────
// Due modelli: Gemini Nano, integrato in Chrome e gratuito, risponde dal
// dispositivo; in alternativa il modello cloud che lo studente collega in
// Opzioni con la propria chiave API (Gemini, OpenAI o Claude).

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Send, Sparkles, Trash2, User } from 'lucide-react';
import type { CloudAiConfig } from '../../shared/ai-providers';
import { AI_PROVIDERS } from '../../shared/ai-providers';
import type { Inclusion } from '../../shared/prompts';
import { buildNanoSystem } from '../../shared/prompts';
import type { AiContext, ChatMessage, Settings, TutorEngine } from '../../shared/types';
import { readStorage, writeStorage } from '../bridge';
import type { AmbraResult } from '../ai';
import {
  AMBRA_SYSTEM,
  buildOpeningMessage,
  contextKeyOf,
  extractPdfText,
  streamAmbra,
} from '../ai';
import { askNano, closeNanoChat } from '../nano';
import type { Bridge } from '../hooks/useBridge';
import type { Nano } from '../hooks/useNano';
import { Card, Toggle } from '../components/ui';
import { EngineSwitch } from '../components/EngineSwitch';
import { NanoSetup } from '../components/NanoSetup';

const CHAT_KEY = 'uniboostChat';
const MAX_HISTORY = 40;

const SUGGESTIONS = [
  'Riassumi la lezione che sto guardando',
  'Fammi 3 domande di verifica sull’argomento',
  'Spiegami questo concetto con un esempio pratico',
];

/** Conversazione salvata. I messaggi restano qui; la memoria del modello dipende
 *  dal motore: il modello cloud la ritrova da `interactionId`, Gemini Nano
 *  nel browser e, se il pannello si chiude, la ricostruisce dai messaggi
 *  successivi a `since`. */
interface ChatRecord {
  messages: ChatMessage[];
  interactionId?: string;
  contextKey?: string;
  /** Modello della conversazione in corso (assente: cloud, versioni precedenti). */
  engine?: TutorEngine;
  /** Inizio della conversazione in corso (ms). */
  since?: number;
}

type Chain = Omit<ChatRecord, 'messages'>;

type ChatDb = Record<string, ChatRecord | ChatMessage[]>;

const asRecord = (stored: ChatRecord | ChatMessage[] | undefined): ChatRecord =>
  Array.isArray(stored) ? { messages: stored } : (stored ?? { messages: [] });

const describeSource = (name: string, inclusion: Inclusion | undefined): string | null =>
  inclusion === 'full' ? name : inclusion === 'partial' ? `${name} (estratto)` : null;

const authorOf = (engine: TutorEngine | undefined) => (engine === 'nano' ? 'Ambra · Nano' : 'Ambra');

interface Props {
  bridge: Bridge;
  /** Modello già risolto (Gemini Nano o il modello cloud collegato). */
  engine: TutorEngine;
  cloud: CloudAiConfig | null;
  settings: Settings;
  onSettings: (patch: Partial<Settings>) => void;
  nano: Nano;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
  /** Porta a Opzioni → Modello cloud. */
  onConfigureCloud: () => void;
}

export const TutorView = ({ bridge, engine, cloud, settings, onSettings, nano, notify, onConfigureCloud }: Props) => {
  const courseKey = bridge.state.courseName || 'generico';
  const ready = engine === 'cloud' || nano.status.state === 'available';
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chain, setChain] = useState<Chain>({});
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [contextNote, setContextNote] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      const stored = await readStorage<ChatDb>(CHAT_KEY);
      const { messages: saved, ...savedChain } = asRecord(stored?.[courseKey]);
      setMessages(saved);
      setChain(savedChain);
    })();
  }, [courseKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  // Lasciando Gemini Nano si libera la memoria della sua sessione.
  useEffect(() => {
    if (engine !== 'nano') closeNanoChat();
  }, [engine]);

  const persist = useCallback(
    async (next: ChatMessage[], nextChain: Chain) => {
      const stored = (await readStorage<ChatDb>(CHAT_KEY)) ?? {};
      stored[courseKey] = { messages: next.slice(-MAX_HISTORY), ...nextChain };
      await writeStorage(CHAT_KEY, stored);
    },
    [courseKey],
  );

  const submit = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || streaming !== null || !ready) return;

      const asked: ChatMessage = { role: 'user', text: question, at: Date.now() };
      const withUser: ChatMessage[] = [...messages, asked];
      setMessages(withUser);
      setInput('');
      setStreaming('');
      setContextNote('');

      // Il contesto della lezione viaggia una sola volta per conversazione.
      let context: AiContext | null = null;
      let pdfText = '';
      if (settings.useLessonContext) {
        const res = await bridge.send({ type: 'GET_AI_CONTEXT' });
        context = res?.ok ? (res.context ?? null) : null;
        if (context?.pdfUrl) pdfText = await extractPdfText(context.pdfUrl);
      }

      // Stessa lezione e stesso modello: la conversazione prosegue, altrimenti ne inizia una nuova.
      const key = contextKeyOf(context, !!pdfText);
      const sameThread = chain.contextKey === key && (chain.engine ?? 'cloud') === engine;
      const since = sameThread ? (chain.since ?? 0) : asked.at;
      const thread: Chain = { contextKey: key, engine, since };

      let result: AmbraResult;
      let nextChain = chain;
      let sources: (string | null)[];

      if (engine === 'nano') {
        const lessonContext = context;
        const answer = await askNano({
          id: `${courseKey}|${key}|${since}`,
          italian: nano.status.italian,
          buildSystem: (maxChars) => buildNanoSystem(lessonContext, pdfText, maxChars),
          history: messages.filter((message) => message.at >= since),
          question,
          onChunk: setStreaming,
        });
        result = answer;
        if (answer.text) nextChain = thread;
        sources = [
          describeSource('trascrizione', answer.system?.transcript),
          describeSource('dispensa', answer.system?.pdf),
        ];
      } else {
        const continues = sameThread && !!chain.interactionId;
        result = await streamAmbra({
          prompt: continues ? question : buildOpeningMessage(question, context, pdfText),
          systemInstruction: AMBRA_SYSTEM,
          previousInteractionId: continues ? chain.interactionId : null,
          onChunk: setStreaming,
        });

        // La conversazione precedente non c'è più (scaduta o con un altro modello): la riapriamo col contesto.
        const reopened = continues && !!result.retryWithoutState;
        if (reopened) {
          result = await streamAmbra({
            prompt: buildOpeningMessage(question, context, pdfText),
            systemInstruction: AMBRA_SYSTEM,
            previousInteractionId: null,
            onChunk: setStreaming,
          });
        }
        if (result.interactionId) nextChain = { ...thread, interactionId: result.interactionId };
        sources = [
          continues && !reopened ? 'conversazione precedente' : null,
          context?.transcript ? 'trascrizione' : null,
          pdfText ? 'dispensa' : null,
        ];
      }

      const reply: ChatMessage = result.text
        ? { role: 'assistant', text: result.text, at: Date.now(), engine }
        : {
            role: 'assistant',
            text: `Mi dispiace, si è verificato un errore: ${result.error ?? 'sconosciuto'}`,
            at: Date.now(),
            engine,
            failed: true,
          };
      const next: ChatMessage[] = [...withUser, reply];

      setMessages(next);
      setChain(nextChain);
      setStreaming(null);
      void persist(next, nextChain);

      if (settings.useLessonContext) {
        const used = sources.filter(Boolean);
        setContextNote(used.length > 0 ? `Contesto: ${used.join(', ')}.` : 'Nessun contesto disponibile.');
      }
    },
    [
      bridge,
      chain,
      courseKey,
      engine,
      messages,
      nano.status.italian,
      persist,
      ready,
      settings.useLessonContext,
      streaming,
    ],
  );

  const clear = useCallback(() => {
    setMessages([]);
    setChain({});
    closeNanoChat();
    void persist([], {});
  }, [persist]);

  const welcome =
    engine === 'nano' ? (
      <>
        Ciao! Sono <strong className="text-ink">Ambra</strong>, la tua tutor digitale. Chiedimi chiarimenti
        sulla lezione, un riassunto o delle domande di verifica.
        <span className="mt-1.5 block text-[11px] text-ink-faint">
          Rispondo con Gemini Nano, direttamente dal tuo computer
          {nano.status.italian
            ? '.'
            : ": l'italiano non è ancora tra le sue lingue ufficiali, quindi qualche risposta può essere imprecisa."}{' '}
          {cloud
            ? `Per risposte più accurate passa a ${AI_PROVIDERS[cloud.provider].short} qui sopra.`
            : 'Per risposte più accurate puoi collegare in Opzioni un modello cloud (Gemini, OpenAI o Claude) con la tua chiave API.'}
        </span>
      </>
    ) : (
      <>
        Ciao! Sono <strong className="text-ink">Ambra</strong>, la tua tutor digitale. Chiedimi chiarimenti
        sulla lezione, un riassunto o delle domande di verifica.
      </>
    );

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="card flex flex-shrink-0 flex-col gap-1.5 py-2.5">
        <EngineSwitch
          engine={engine}
          cloud={cloud}
          onChange={(choice) => onSettings({ tutorEngine: choice })}
          onConfigure={onConfigureCloud}
        />
        <Toggle
          checked={settings.useLessonContext}
          onChange={(value) => onSettings({ useLessonContext: value })}
          label="Usa il contesto della lezione"
          description="Allega trascrizione e dispensa della pillola aperta; poi la conversazione prosegue senza rispedirle."
        />
      </div>

      {!ready ? (
        <div className="flex-1 overflow-y-auto pr-0.5">
          <NanoSetup
            nano={nano}
            cloud={cloud}
            onUseCloud={() => onSettings({ tutorEngine: 'cloud' })}
            onConfigureCloud={onConfigureCloud}
            notify={notify}
          />
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto pr-0.5">
            {messages.length === 0 && streaming === null ? (
              <div className="flex flex-col gap-2">
                <Card>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-tutor-soft text-tutor">
                      <Sparkles size={15} />
                    </span>
                    <p className="text-[12px] leading-relaxed text-ink-soft">{welcome}</p>
                  </div>
                </Card>
                <div className="flex flex-col gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" className="btn justify-start text-left" onClick={() => void submit(s)}>
                      <BookOpen size={13} className="flex-shrink-0 text-tutor" /> {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {messages.map((msg, index) => (
                  <li key={`${msg.at}-${index}`} className={msg.role === 'user' ? 'flex justify-end' : 'flex'}>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'rounded-br-sm bg-brand text-on-brand'
                          : 'rounded-bl-sm border border-line bg-surface text-ink'
                      }`}
                    >
                      <span
                        className={`mb-1 flex items-center gap-1 text-[9.5px] font-bold tracking-[0.08em] uppercase ${
                          msg.role === 'user' ? 'text-on-brand/70' : 'text-tutor'
                        }`}
                      >
                        {msg.role === 'user' ? <User size={9} /> : <Sparkles size={9} />}
                        {msg.role === 'user' ? 'Tu' : authorOf(msg.engine)}
                      </span>
                      {msg.text}
                    </div>
                  </li>
                ))}

                {streaming !== null && (
                  <li className="flex">
                    <div className="max-w-[88%] rounded-2xl rounded-bl-sm border border-line bg-surface px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap text-ink">
                      <span className="mb-1 flex items-center gap-1 text-[9.5px] font-bold tracking-[0.08em] text-tutor uppercase">
                        <Sparkles size={9} /> {authorOf(engine)}
                      </span>
                      {streaming}
                      {streaming === '' ? (
                        <span className="flex items-center gap-1 py-0.5">
                          {[0, 0.15, 0.3].map((delay) => (
                            <span
                              key={delay}
                              className="dot-bounce h-1.5 w-1.5 rounded-full bg-tutor"
                              style={{ animationDelay: `${delay}s` }}
                            />
                          ))}
                        </span>
                      ) : (
                        <span className="ml-0.5 inline-block h-3 w-[2px] translate-y-[2px] animate-pulse bg-tutor" />
                      )}
                    </div>
                  </li>
                )}
              </ul>
            )}
            <div ref={endRef} />
          </div>

          {contextNote && <p className="flex-shrink-0 text-[10.5px] text-ink-faint">{contextNote}</p>}

          <div className="flex flex-shrink-0 items-end gap-1.5">
            <textarea
              className="field max-h-24 min-h-[38px] resize-none"
              rows={1}
              placeholder="Scrivi ad Ambra…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submit(input);
                }
              }}
            />
            {messages.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={clear} aria-label="Svuota conversazione">
                <Trash2 size={14} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!input.trim() || streaming !== null}
              onClick={() => void submit(input)}
              aria-label="Invia"
            >
              <Send size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
};
