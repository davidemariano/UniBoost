// ─── Tutor Ambra ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Crown, Send, Sparkles, Trash2, User } from 'lucide-react';
import { PREMIUM_CHECKOUT_URL } from '../../shared/messages';
import type { AiContext, ChatMessage, Settings } from '../../shared/types';
import { readStorage, writeStorage } from '../bridge';
import {
  AMBRA_SYSTEM,
  buildOpeningMessage,
  contextKeyOf,
  extractPdfText,
  streamAmbra,
} from '../ai';
import type { Bridge } from '../hooks/useBridge';
import { Card, EmptyState, Toggle } from '../components/ui';

const CHAT_KEY = 'uniboostChat';
const MAX_HISTORY = 40;

const SUGGESTIONS = [
  'Riassumi la lezione che sto guardando',
  'Fammi 3 domande di verifica sull’argomento',
  'Spiegami questo concetto con un esempio pratico',
];

/** Conversazione salvata: i messaggi restano qui, la cronologia per il modello
 *  vive sul server ed è raggiunta tramite `interactionId`. */
interface ChatRecord {
  messages: ChatMessage[];
  interactionId?: string;
  contextKey?: string;
}

type ChatDb = Record<string, ChatRecord | ChatMessage[]>;

const asRecord = (stored: ChatRecord | ChatMessage[] | undefined): ChatRecord =>
  Array.isArray(stored) ? { messages: stored } : (stored ?? { messages: [] });

interface Props {
  bridge: Bridge;
  isPremium: boolean;
  settings: Settings;
  onSettings: (patch: Partial<Settings>) => void;
}

export const TutorView = ({ bridge, isPremium, settings, onSettings }: Props) => {
  const courseKey = bridge.state.courseName || 'generico';
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chain, setChain] = useState<{ interactionId?: string; contextKey?: string }>({});
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [contextNote, setContextNote] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void (async () => {
      const stored = await readStorage<ChatDb>(CHAT_KEY);
      const record = asRecord(stored?.[courseKey]);
      setMessages(record.messages);
      setChain({ interactionId: record.interactionId, contextKey: record.contextKey });
    })();
  }, [courseKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const persist = useCallback(
    async (next: ChatMessage[], nextChain: { interactionId?: string; contextKey?: string }) => {
      const stored = (await readStorage<ChatDb>(CHAT_KEY)) ?? {};
      stored[courseKey] = { messages: next.slice(-MAX_HISTORY), ...nextChain };
      await writeStorage(CHAT_KEY, stored);
    },
    [courseKey],
  );

  const submit = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || streaming !== null || !isPremium) return;

      const withUser: ChatMessage[] = [...messages, { role: 'user', text: question, at: Date.now() }];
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

      const key = contextKeyOf(context, !!pdfText);
      const continues = !!chain.interactionId && chain.contextKey === key;

      let result = await streamAmbra({
        prompt: continues ? question : buildOpeningMessage(question, context, pdfText),
        systemInstruction: AMBRA_SYSTEM,
        previousInteractionId: continues ? chain.interactionId : null,
        onChunk: setStreaming,
      });

      // La conversazione sul server scade: in quel caso la riapriamo col contesto.
      if (result.retryWithoutState && continues) {
        result = await streamAmbra({
          prompt: buildOpeningMessage(question, context, pdfText),
          systemInstruction: AMBRA_SYSTEM,
          previousInteractionId: null,
          onChunk: setStreaming,
        });
      }

      const answer = result.text || `Mi dispiace, si è verificato un errore: ${result.error ?? 'sconosciuto'}`;
      const next: ChatMessage[] = [...withUser, { role: 'assistant', text: answer, at: Date.now() }];
      const nextChain = result.interactionId
        ? { interactionId: result.interactionId, contextKey: key }
        : chain;

      setMessages(next);
      setChain(nextChain);
      setStreaming(null);
      void persist(next, nextChain);

      if (settings.useLessonContext) {
        const sources = [
          continues ? 'conversazione già sul server' : null,
          context?.transcript ? 'trascrizione' : null,
          pdfText ? 'dispensa' : null,
        ].filter(Boolean);
        setContextNote(sources.length > 0 ? `Contesto: ${sources.join(', ')}.` : 'Nessun contesto disponibile.');
      }
    },
    [bridge, chain, isPremium, messages, persist, settings.useLessonContext, streaming],
  );

  const clear = useCallback(() => {
    setMessages([]);
    setChain({});
    void persist([], {});
  }, [persist]);

  if (!isPremium) {
    return (
      <Card className="border-tutor/40 bg-tutor-soft">
        <EmptyState
          icon={<Sparkles size={18} />}
          title="Ambra è una funzione Premium"
          description="Ambra legge la trascrizione del video e la dispensa della pillola aperta, poi risponde alle tue domande sul programma."
          action={
            <a
              className="btn btn-primary no-underline"
              href={PREMIUM_CHECKOUT_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Crown size={14} /> Acquista Premium
            </a>
          }
        />
      </Card>
    );
  }

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="card flex-shrink-0 py-2.5">
        <Toggle
          checked={settings.useLessonContext}
          onChange={(value) => onSettings({ useLessonContext: value })}
          label="Usa il contesto della lezione"
          description="Allega trascrizione e dispensa della pillola aperta; poi la conversazione prosegue senza rispedirle."
        />
      </div>

      <div className="flex-1 overflow-y-auto pr-0.5">
        {messages.length === 0 && streaming === null ? (
          <div className="flex flex-col gap-2">
            <Card>
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-tutor-soft text-tutor">
                  <Sparkles size={15} />
                </span>
                <p className="text-[12px] leading-relaxed text-ink-soft">
                  Ciao! Sono <strong className="text-ink">Ambra</strong>, la tua tutor digitale. Chiedimi
                  chiarimenti sulla lezione, un riassunto o delle domande di verifica.
                </p>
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
                    {msg.role === 'user' ? 'Tu' : 'Ambra'}
                  </span>
                  {msg.text}
                </div>
              </li>
            ))}

            {streaming !== null && (
              <li className="flex">
                <div className="max-w-[88%] rounded-2xl rounded-bl-sm border border-line bg-surface px-3 py-2 text-[12px] leading-relaxed whitespace-pre-wrap text-ink">
                  <span className="mb-1 flex items-center gap-1 text-[9.5px] font-bold tracking-[0.08em] text-tutor uppercase">
                    <Sparkles size={9} /> Ambra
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
    </div>
  );
};
