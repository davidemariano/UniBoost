// ─── Download di dispense, video e sottotitoli ───────────────────────────────

import type { ReactNode } from 'react';
import { Crown, Download, FileText, Lock, Presentation, TriangleAlert, Video } from 'lucide-react';
import { PREMIUM_CHECKOUT_URL, PREMIUM_FEATURES } from '../../shared/messages';
import type { Bridge } from '../hooks/useBridge';
import { Badge, Card, ProgressBar, Spinner } from '../components/ui';

interface Props {
  bridge: Bridge;
  isPremium: boolean;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

const ActionRow = ({
  icon,
  title,
  description,
  badge,
  disabled,
  locked,
  onRun,
  cta,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  badge?: ReactNode;
  disabled: boolean;
  locked: boolean;
  onRun: () => void;
  cta: string;
}) => (
  <Card className={locked ? 'opacity-95' : undefined}>
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-surface-soft">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <h3 className="text-[12.5px] font-bold text-ink">{title}</h3>
          {locked ? <Badge tone="gold">Premium</Badge> : <Badge tone="play">incluso</Badge>}
          {badge}
        </div>
        <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">{description}</p>
      </div>
    </div>

    {locked ? (
      <a
        className="btn btn-lg mt-2.5 no-underline"
        href={PREMIUM_CHECKOUT_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Lock size={13} /> Sblocca con Premium
      </a>
    ) : (
      <button type="button" className="btn btn-lg mt-2.5" disabled={disabled} onClick={onRun}>
        <Download size={14} /> {cta}
      </button>
    )}
  </Card>
);

export const DownloadsView = ({ bridge, isPremium, notify }: Props) => {
  const { state, send } = bridge;
  const scanned = state.lessons.length > 0;
  const busy = !!state.task;
  const videoLessons = state.lessons.filter((l) => l.kind === 'video').length;

  const run = (action: () => Promise<unknown>, message: string) => {
    if (!scanned) {
      notify('warn', 'Prima esegui la scansione delle pillole.');
      return;
    }
    notify('info', message);
    void action();
  };

  return (
    <div className="flex flex-col gap-2.5">
      {!isPremium && (
        <Card className="border-gold/40 bg-gold-soft">
          <div className="flex items-start gap-2.5">
            <Crown size={16} className="mt-0.5 flex-shrink-0 text-gold" />
            <div>
              <h3 className="text-[12.5px] font-bold text-ink">Le dispense sono gratuite</h3>
              <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">
                Con la licenza Premium sblocchi anche:
              </p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {PREMIUM_FEATURES.map((feature) => (
                  <li key={feature} className="text-[11.5px] leading-snug text-ink-soft">
                    • {feature}
                  </li>
                ))}
              </ul>
              <a
                className="btn btn-primary btn-sm mt-2 no-underline"
                href={PREMIUM_CHECKOUT_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Acquista Premium
              </a>
              <p className="mt-1.5 text-[10.5px] text-ink-faint">
                Dopo l'acquisto incolla la chiave in Opzioni → Licenza.
              </p>
            </div>
          </div>
        </Card>
      )}

      {state.task && (
        <Card title={state.task.label} icon={<Spinner size={12} />}>
          <ProgressBar value={state.task.total > 0 ? (state.task.current / state.task.total) * 100 : 0} />
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-soft">
            <span>
              {state.task.current} / {state.task.total}
            </span>
            <button type="button" className="btn btn-sm" onClick={() => void send({ type: 'CANCEL_TASK' })}>
              Annulla
            </button>
          </div>
        </Card>
      )}

      <ActionRow
        icon={<Presentation size={16} className="text-brand" />}
        title="Dispense PDF"
        description="Scarica tutte le dispense del corso in UniBoost_Dispense, con il titolo completo della sezione nel nome file."
        badge={<Badge tone={state.media.slides > 0 ? 'brand' : 'neutral'}>{state.media.slides} trovate</Badge>}
        locked={false}
        disabled={busy}
        cta="Scarica dispense"
        onRun={() => run(() => send({ type: 'DOWNLOAD_SLIDES' }), 'Download delle dispense avviato.')}
      />

      <ActionRow
        icon={<Video size={16} className="text-danger" />}
        title="Video delle lezioni"
        description="Salva i video in Media_Corsi/Sezione/Pillola.mp4. Se i link non sono ancora stati raccolti, UniBoost apre le pillole una per una (puoi annullare)."
        badge={
          <Badge tone={state.media.mediaLinks >= videoLessons && videoLessons > 0 ? 'play' : 'neutral'}>
            {state.media.mediaLinks}/{videoLessons} link
          </Badge>
        }
        locked={!isPremium}
        disabled={busy}
        cta="Scarica video"
        onRun={() => run(() => send({ type: 'HARVEST_MEDIA', media: 'video' }), 'Preparo il download dei video.')}
      />

      <ActionRow
        icon={<FileText size={16} className="text-tutor" />}
        title="Sottotitoli in TXT"
        description="Converte i sottotitoli in testo continuo (senza timestamp): comodi per ripassare o per far leggere la lezione ad Ambra."
        locked={!isPremium}
        disabled={busy}
        cta="Scarica sottotitoli"
        onRun={() => run(() => send({ type: 'HARVEST_MEDIA', media: 'subs' }), 'Preparo il download dei sottotitoli.')}
      />

      <Card>
        <p className="flex gap-2 text-[11px] leading-relaxed text-ink-soft">
          <TriangleAlert size={13} className="mt-[1px] flex-shrink-0 text-warn" />
          I file finiscono nella cartella Download di Chrome. La raccolta dei link apre le pillole in sequenza:
          lascia la pagina dell'LMS aperta fino al termine.
        </p>
      </Card>
    </div>
  );
};
