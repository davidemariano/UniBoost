// ─── Download di dispense, video e sottotitoli ───────────────────────────────

import type { ReactNode } from 'react';
import { Ban, Download, FileText, Presentation, TriangleAlert, Video } from 'lucide-react';
import type { Bridge } from '../hooks/useBridge';
import { Badge, Card, ProgressBar, Spinner } from '../components/ui';

interface Props {
  bridge: Bridge;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
}

const ActionRow = ({
  icon,
  title,
  description,
  badge,
  disabled,
  onRun,
  cta,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  badge?: ReactNode;
  disabled: boolean;
  onRun: () => void;
  cta: string;
}) => (
  <Card>
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-surface-soft">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <h3 className="text-[12.5px] font-bold text-ink">{title}</h3>
          {badge}
        </div>
        <p className="mt-0.5 text-[11.5px] leading-snug text-ink-soft">{description}</p>
      </div>
    </div>

    <button type="button" className="btn btn-lg mt-2.5" disabled={disabled} onClick={onRun}>
      <Download size={14} /> {cta}
    </button>
  </Card>
);

export const DownloadsView = ({ bridge, notify }: Props) => {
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
      {/* Lo spiega anche il passo «Download» della guida, con un esempio di norma (MATERIAL_RULE). */}
      <Card className="border-warn/40 bg-warn-soft">
        <p className="flex gap-2 text-[11.5px] leading-snug text-ink-soft">
          <Ban size={14} className="mt-[1px] flex-shrink-0 text-warn" aria-hidden />
          <span>
            <strong className="text-ink">Solo per il tuo studio personale.</strong> I regolamenti d'Ateneo vietano di
            divulgare il materiale delle lezioni: non condividere né pubblicare i file scaricati.
          </span>
        </p>
        <p className="flex gap-2 text-[11.5px] leading-snug text-ink-soft">
          <TriangleAlert size={14} className="mt-[1px] flex-shrink-0 text-warn" aria-hidden />
          <span>
            <strong className="text-ink">La visualizzazione offline non sostituisce la visione dei video sulla piattaforma.</strong> La frequenza viene conteggiata solo se guardi le pillole sul sito dell'Ateneo. I video visualizzati offline non vengono registrati come visti, quindi non sostituiscono la frequenza obbligatoria per accedere all'esame.
          </span>
        </p>
      </Card>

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
        disabled={busy}
        cta="Scarica video"
        onRun={() => run(() => send({ type: 'HARVEST_MEDIA', media: 'video' }), 'Preparo il download dei video.')}
      />

      <ActionRow
        icon={<FileText size={16} className="text-tutor" />}
        title="Sottotitoli in TXT"
        description="Converte i sottotitoli in testo continuo (senza timestamp): comodi per ripassare o per far leggere la lezione ad Ambra."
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
