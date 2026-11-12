// ─── Guida al primo utilizzo ─────────────────────────────────────────────────
// Finestra a passi sopra intestazione e contenuto del pannello. La barra di
// navigazione resta visibile (inerte) e la shell vi evidenzia la scheda di cui
// parla il passo, così lo studente vede dove trovarla. Il primo passo sono le
// avvertenze: finché non le accetta la guida non si chiude e non va avanti.

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleCheck, CircleHelp, ExternalLink, X } from 'lucide-react';
import { formatDate } from '../../shared/format';
import type { GuideNotice } from '../guide';
import { GUIDE_STEPS } from '../guide';
import { Toggle } from './ui';

interface Props {
  step: number;
  /** Momento in cui sono state accettate le avvertenze; null se non ancora. */
  acceptedAt: number | null;
  showOnStartup: boolean;
  onStep: (step: number) => void;
  onAccept: () => void;
  onClose: () => void;
  onShowOnStartup: (value: boolean) => void;
}

const NOTICE_TONE = {
  warn: { box: 'border-warn/40 bg-warn-soft', icon: 'text-warn' },
  tip: { box: 'border-line bg-tutor-soft', icon: 'text-tutor' },
} as const;

const Notice = ({ notice }: { notice: GuideNotice }) => {
  const tone = NOTICE_TONE[notice.tone];
  const Icon = notice.icon;
  return (
    <div className={`mt-4 rounded-xl border px-3 py-2.5 ${tone.box}`}>
      <p className="flex items-center gap-1.5 text-[12px] font-bold text-ink">
        <Icon size={14} className={`flex-shrink-0 ${tone.icon}`} aria-hidden />
        {notice.title}
      </p>
      <p className="mt-1 text-[11.5px] leading-relaxed text-ink-soft">{notice.text}</p>
      {notice.source && <p className="mt-1.5 text-[10.5px] leading-snug text-ink-faint">{notice.source}</p>}
      {notice.link && (
        <a
          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand underline underline-offset-2"
          href={notice.link.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {notice.link.label} <ExternalLink size={10} aria-hidden />
        </a>
      )}
    </div>
  );
};

export const GuideWizard = ({
  step,
  acceptedAt,
  showOnStartup,
  onStep,
  onAccept,
  onClose,
  onShowOnStartup,
}: Props) => {
  const current = GUIDE_STEPS[step];
  const total = GUIDE_STEPS.length;
  const accepted = acceptedAt !== null;
  const isFirst = step === 0;
  const isLast = step === total - 1;
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Alla chiusura il focus torna a chi ha aperto la guida (di solito il punto
  // interrogativo). Va letto nel primo render: dopo il commit l'intestazione è
  // già inerte e il pulsante ha perso il focus.
  const [opener] = useState(() => document.activeElement);

  useEffect(
    () => () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    },
    [opener],
  );

  // A ogni passo si riparte dall'alto; se il focus era su un elemento sparito
  // (o fuori dalla finestra, all'apertura) passa al titolo, che viene letto.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
    if (!dialogRef.current?.contains(document.activeElement)) titleRef.current?.focus({ preventScroll: true });
  }, [step]);

  // Esc chiude, le frecce cambiano passo. In ascolto sulla finestra: funziona
  // anche se un clic sul testo ha tolto il focus ai pulsanti. Il resto del
  // pannello è inerte, quindi non ci sono campi di testo da disturbare.
  useEffect(() => {
    if (!accepted) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight' && !isLast) {
        event.preventDefault();
        onStep(step + 1);
      } else if (event.key === 'ArrowLeft' && !isFirst) {
        event.preventDefault();
        onStep(step - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [accepted, isFirst, isLast, step, onClose, onStep]);

  const next = () => {
    if (!accepted) onAccept();
    else if (isLast) onClose();
    else onStep(step + 1);
  };

  const Icon = current.icon;
  const nextLabel = !accepted ? 'Ho letto e accetto' : isLast ? 'Inizia a studiare' : 'Avanti';
  const NextIcon = !accepted || isLast ? Check : ArrowRight;

  return (
    <div className="fade-in absolute inset-0 z-30 flex flex-col bg-canvas/80 p-2.5 backdrop-blur-[3px]">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_12px_32px_rgba(47,36,24,0.18)]"
      >
        {/* Altezza fissa: non cambia quando compare «Chiudi», dopo l'accettazione. */}
        <header className="flex min-h-10 flex-shrink-0 items-center gap-2 border-b border-line py-1.5 pr-1.5 pl-3.5">
          <CircleHelp size={13} className="text-brand" aria-hidden />
          <span className="flex-1 text-[10.5px] font-bold tracking-[0.08em] text-ink-faint uppercase">
            Guida · {step + 1} di {total}
          </span>
          {accepted && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Chiudi la guida">
              Chiudi <X size={12} aria-hidden />
            </button>
          )}
        </header>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-3">
          <div className="flex items-center gap-3">
            <span
              key={`icon-${step}`}
              className="fade-in flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand"
            >
              <Icon size={20} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold tracking-[0.08em] text-brand uppercase">{current.kicker}</p>
              {/* Fuori dal blocco che si rimonta a ogni passo: se ha il focus, lo conserva. */}
              <h2
                id={titleId}
                ref={titleRef}
                tabIndex={-1}
                className="mt-0.5 text-[15.5px] leading-tight font-extrabold text-ink focus:outline-none"
              >
                {current.title}
              </h2>
            </div>
          </div>

          <div key={`body-${step}`} className="fade-in">
            <p className="mt-3 text-[12.5px] leading-relaxed text-ink-soft">{current.lead}</p>

            <ul className="mt-3.5 flex flex-col gap-2.5">
              {current.points.map(({ icon: PointIcon, title, text }) => (
                <li key={title} className="flex gap-2.5">
                  <span className="mt-[1px] flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-surface-soft text-brand">
                    <PointIcon size={13} aria-hidden />
                  </span>
                  <p className="text-[12px] leading-snug text-ink-soft">
                    <strong className="font-semibold text-ink">{title}</strong> {text}
                  </p>
                </li>
              ))}
            </ul>

            {current.notice && <Notice notice={current.notice} />}

            {current.id === 'welcome' && acceptedAt !== null && (
              <p className="mt-4 flex items-center gap-1.5 text-[11px] font-medium text-play">
                <CircleCheck size={12} aria-hidden /> Avvertenze accettate il {formatDate(acceptedAt)}.
              </p>
            )}

            {current.id === 'done' && (
              <div className="mt-4 rounded-xl border border-line bg-surface-soft px-2 py-1">
                <Toggle
                  checked={showOnStartup}
                  onChange={onShowOnStartup}
                  label="Mostra la guida all'avvio"
                  description="A ogni apertura del pannello. Puoi cambiarlo anche in Opzioni."
                />
              </div>
            )}
          </div>
        </div>

        <footer className="flex-shrink-0 border-t border-line px-3.5 pt-1.5 pb-3">
          <div className="flex gap-1" role="group" aria-label="Passi della guida">
            {GUIDE_STEPS.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className="group flex-1 cursor-pointer py-1.5 disabled:cursor-default"
                disabled={!accepted}
                onClick={() => onStep(index)}
                aria-label={`Passo ${index + 1}: ${item.title}`}
                aria-current={index === step ? 'step' : undefined}
                title={item.kicker}
              >
                <span
                  className={`block h-1.5 rounded-full transition-colors ${
                    index === step
                      ? 'bg-brand'
                      : index < step
                        ? 'bg-brand/55'
                        : 'bg-line group-enabled:group-hover:bg-ink-faint/50'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            {!isFirst && (
              <button key="back" type="button" className="btn" onClick={() => onStep(step - 1)}>
                <ArrowLeft size={14} aria-hidden /> Indietro
              </button>
            )}
            {/* Stesso elemento a ogni passo (key fissa): chi avanza da tastiera non perde il focus. */}
            <button
              key="next"
              type="button"
              className={`btn btn-primary ${isFirst ? 'flex-1' : 'ml-auto'}`}
              onClick={next}
            >
              {nextLabel} <NextIcon size={14} aria-hidden />
            </button>
          </div>
        </footer>

        <p className="sr-only" aria-live="polite">
          Passo {step + 1} di {total}: {current.title}
        </p>
      </section>
    </div>
  );
};
