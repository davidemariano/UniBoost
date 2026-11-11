// ─── Attivazione guidata di Gemini Nano ──────────────────────────────────────
// Quando si può basta un clic: Chrome scarica il modello e qui se ne segue
// l'avanzamento. Altrimenti una guida passo passo, con le pagine di Chrome a
// portata di pulsante (gli indirizzi chrome:// si aprono solo dall'estensione).

import type { ReactNode } from 'react';
import {
  Cloud,
  Cpu,
  Download,
  ExternalLink,
  Gauge,
  HardDrive,
  KeyRound,
  MonitorSmartphone,
  RefreshCw,
  Sparkles,
  TriangleAlert,
  Wifi,
} from 'lucide-react';
import type { CloudAiConfig } from '../../shared/ai-providers';
import { AI_PROVIDERS } from '../../shared/ai-providers';
import { openBrowserPage } from '../bridge';
import type { Nano } from '../hooks/useNano';
import { NANO_MIN_CHROME } from '../nano';
import { Card, ProgressBar, Spinner } from './ui';

type Notify = (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;

const PAGES = {
  promptApiFlag: 'chrome://flags/#prompt-api-for-gemini-nano',
  modelFlag: 'chrome://flags/#optimization-guide-on-device-model',
  internals: 'chrome://on-device-internals',
  update: 'chrome://settings/help',
  policy: 'chrome://policy',
  getChrome: 'https://www.google.com/chrome/',
};

const ChromePage = ({ url, notify }: { url: string; notify: Notify }) => {
  const open = async () => {
    if (await openBrowserPage(url)) return;
    try {
      await navigator.clipboard.writeText(url);
      notify('info', 'Indirizzo copiato: incollalo nella barra degli indirizzi di Chrome.');
    } catch {
      notify('warn', `Apri a mano questo indirizzo: ${url}`);
    }
  };
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <code className="min-w-0 flex-1 rounded-lg bg-surface-soft px-2 py-1 font-mono text-[10.5px] break-all text-ink">
        {url}
      </code>
      <button type="button" className="btn btn-sm flex-shrink-0" onClick={() => void open()}>
        <ExternalLink size={11} /> Apri
      </button>
    </div>
  );
};

const Header = ({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) => (
  <div className="flex items-start gap-2.5">
    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-tutor-soft text-tutor">
      {icon}
    </span>
    <div className="min-w-0">
      <h3 className="text-[13px] font-bold text-ink">{title}</h3>
      <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">{children}</p>
    </div>
  </div>
);

const Steps = ({ children }: { children: ReactNode }) => (
  <ol className="mt-3 flex flex-col gap-2.5">{children}</ol>
);

const Step = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex gap-2">
    <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10.5px] font-bold text-brand">
      {n}
    </span>
    <div className="min-w-0 flex-1 text-[11.5px] leading-snug text-ink-soft">{children}</div>
  </li>
);

const Fact = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <li className="flex items-start gap-2 text-[11.5px] leading-snug text-ink-soft">
    <span className="mt-[1px] flex-shrink-0 text-tutor">{icon}</span>
    <span>{children}</span>
  </li>
);

const ErrorNote = ({ children }: { children: ReactNode }) => (
  <p className="mt-2.5 rounded-xl bg-danger-soft px-2.5 py-2 text-[11px] leading-snug font-medium text-danger">
    {children}
  </p>
);

/** Quel poco che il browser lascia sapere dell'hardware (la RAM è arrotondata e limitata). */
const hardwareHint = (): string | null => {
  const cores = navigator.hardwareConcurrency;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const parts = [
    cores ? `${cores} core` : null,
    memory ? `${memory >= 8 ? 'almeno' : 'circa'} ${memory} GB di RAM` : null,
  ].filter(Boolean);
  return parts.length > 0 ? `Rilevati su questo computer: ${parts.join(', ')}.` : null;
};

interface Props {
  nano: Nano;
  /** Modello cloud collegato in Opzioni, se c'è. */
  cloud: CloudAiConfig | null;
  /** Passa al modello cloud collegato. */
  onUseCloud: () => void;
  /** Porta a Opzioni → Modello cloud. */
  onConfigureCloud: () => void;
  notify: Notify;
}

export const NanoSetup = ({ nano, cloud, onUseCloud, onConfigureCloud, notify }: Props) => {
  const { status, progress, error, activate, refresh } = nano;
  const { state, browser } = status;
  const chromeVersion = browser.version ? `Chrome ${browser.version}` : 'Questo Chrome';

  const recheck = (
    <button type="button" className="btn mt-3 w-full" onClick={() => void refresh()}>
      <RefreshCw size={13} /> Ricontrolla
    </button>
  );

  const alternative = cloud ? (
    <button type="button" className="btn mt-2 w-full" onClick={onUseCloud}>
      <Cloud size={13} /> Intanto usa {AI_PROVIDERS[cloud.provider].short}
    </button>
  ) : (
    <div className="mt-3 rounded-xl bg-surface-soft px-3 py-2.5">
      <p className="text-[11.5px] leading-snug text-ink-soft">
        <strong className="text-ink">In alternativa</strong> puoi collegare un modello cloud (Gemini, OpenAI o
        Claude) con la tua chiave API: funziona su qualsiasi computer e legge trascrizione e dispensa complete.
      </p>
      <button type="button" className="btn btn-sm mt-2" onClick={onConfigureCloud}>
        <KeyRound size={12} /> Collega una chiave API
      </button>
    </div>
  );

  switch (state) {
    case 'available':
      return null;

    case 'checking':
      return (
        <Card>
          <div className="flex items-center justify-center gap-2 py-6 text-[12px] text-ink-soft">
            <Spinner /> Verifico Gemini Nano su questo Chrome…
          </div>
        </Card>
      );

    case 'downloadable':
      return (
        <Card>
          <Header
            icon={<Sparkles size={15} />}
            title="Attiva Ambra gratis, sul tuo computer"
          >
            Ambra usa Gemini Nano, l'intelligenza artificiale integrata in Chrome: le risposte vengono elaborate
            dal tuo computer. Basta scaricare il modello, una volta sola.
          </Header>
          <ul className="mt-3 flex flex-col gap-1.5">
            <Fact icon={<HardDrive size={12} />}>Servono almeno 22 GB liberi sul disco: il modello ne occupa alcuni.</Fact>
            <Fact icon={<Wifi size={12} />}>Meglio una connessione senza limiti di traffico, come il Wi-Fi di casa.</Fact>
            <Fact icon={<Download size={12} />}>Mentre scarica puoi usare le altre schede di UniBoost.</Fact>
          </ul>
          <button type="button" className="btn btn-primary btn-lg mt-3" onClick={activate}>
            <Download size={15} /> Attiva Gemini Nano
          </button>
          {error && <ErrorNote>{error}</ErrorNote>}
          {cloud && alternative}
        </Card>
      );

    case 'downloading':
      return (
        <Card>
          <Header icon={<Download size={15} />} title="Sto scaricando Gemini Nano">
            {progress === null
              ? 'Chrome sta scaricando il modello: quando ha finito, Ambra si attiva da sola.'
              : progress >= 1
                ? 'Download completato: Chrome sta preparando il modello…'
                : 'Il modello si scarica una volta sola. Intanto puoi usare le altre schede di UniBoost.'}
          </Header>
          {progress !== null ? (
            <div className="mt-3">
              <ProgressBar value={progress * 100} tone="tutor" />
              <p className="mt-1 text-right font-mono text-[10.5px] text-ink-faint">{Math.round(progress * 100)}%</p>
            </div>
          ) : (
            <>
              <div className="mt-3 flex items-center gap-2 text-[11.5px] text-ink-soft">
                <Spinner /> Download in corso…
              </div>
              <button type="button" className="btn mt-3 w-full" onClick={activate}>
                Mostra l'avanzamento
              </button>
            </>
          )}
          {error && <ErrorNote>{error}</ErrorNote>}
          {cloud && alternative}
        </Card>
      );

    case 'unavailable': {
      const hint = hardwareHint();
      return (
        <Card>
          <Header icon={<TriangleAlert size={15} />} title="Gemini Nano non è disponibile su questo computer">
            Chrome non riesce ad attivare il modello: di solito manca spazio sul disco, oppure il computer non
            raggiunge i requisiti minimi.
          </Header>
          <ul className="mt-3 flex flex-col gap-1.5">
            <Fact icon={<MonitorSmartphone size={12} />}>
              Windows 10 o 11, macOS 13 o successivo, Linux oppure Chromebook Plus.
            </Fact>
            <Fact icon={<HardDrive size={12} />}>
              Almeno 22 GB liberi sul disco del profilo di Chrome (sotto i 10 GB Chrome rimuove il modello).
            </Fact>
            <Fact icon={<Gauge size={12} />}>
              Scheda video con più di 4 GB di memoria, oppure 16 GB di RAM e almeno 4 core.
            </Fact>
            <Fact icon={<Wifi size={12} />}>Una connessione senza limiti di traffico per il primo download.</Fact>
          </ul>
          {hint && <p className="mt-2 text-[10.5px] text-ink-faint">{hint}</p>}
          <Steps>
            <Step n={1}>Libera spazio sul disco fino ad avere almeno 22 GB disponibili, poi premi «Ricontrolla».</Step>
            <Step n={2}>
              Per conoscere il motivo esatto apri la pagina di diagnostica di Chrome:
              <ChromePage url={PAGES.internals} notify={notify} />
            </Step>
            <Step n={3}>
              Computer al limite dei requisiti? Puoi forzare l'attivazione: scegli «Enabled BypassPerfRequirement» e
              premi «Relaunch». Ambra potrebbe rispondere più lentamente.
              <ChromePage url={PAGES.modelFlag} notify={notify} />
            </Step>
          </Steps>
          {recheck}
          {alternative}
        </Card>
      );
    }

    case 'disabled':
      return (
        <Card>
          <Header icon={<Cpu size={15} />} title="Gemini Nano è spento in questo Chrome">
            {chromeVersion} include Gemini Nano, ma la funzione non risulta attiva. Si accende in tre passaggi:
          </Header>
          <Steps>
            <Step n={1}>
              Apri la prima impostazione e scegli «Enabled».
              <ChromePage url={PAGES.promptApiFlag} notify={notify} />
            </Step>
            <Step n={2}>
              Apri la seconda e scegli «Enabled» (oppure «Enabled BypassPerfRequirement» se il computer è al limite
              dei requisiti).
              <ChromePage url={PAGES.modelFlag} notify={notify} />
            </Step>
            <Step n={3}>
              Premi «Relaunch» in fondo alla pagina: Chrome si riavvia. Poi riapri UniBoost e premi «Ricontrolla».
            </Step>
          </Steps>
          <p className="mt-3 text-[10.5px] leading-snug text-ink-faint">
            Su un computer della scuola o del lavoro l'amministratore può aver bloccato l'intelligenza artificiale
            integrata (criterio GenAILocalFoundationalModelSettings):
          </p>
          <ChromePage url={PAGES.policy} notify={notify} />
          {recheck}
          {alternative}
        </Card>
      );

    case 'outdated':
      return (
        <Card>
          <Header icon={<RefreshCw size={15} />} title="Aggiorna Chrome per usare Ambra gratis">
            Gemini Nano richiede Chrome {NANO_MIN_CHROME} o successivo: questo è Chrome {browser.version}.
          </Header>
          <Steps>
            <Step n={1}>
              Apri la pagina degli aggiornamenti: Chrome scarica da solo l'ultima versione.
              <ChromePage url={PAGES.update} notify={notify} />
            </Step>
            <Step n={2}>Premi «Riavvia» quando compare.</Step>
            <Step n={3}>Riapri UniBoost: Ambra ti proporrà di attivare Gemini Nano con un clic.</Step>
          </Steps>
          {recheck}
          {alternative}
        </Card>
      );

    case 'unsupported':
      return (
        <Card>
          <Header icon={<MonitorSmartphone size={15} />} title="Ambra gratuita richiede Google Chrome per computer">
            Gemini Nano è integrato solo in Google Chrome per Windows, macOS, Linux e Chromebook Plus: questo
            browser non lo include.
          </Header>
          <a
            className="btn mt-3 w-full no-underline"
            href={PAGES.getChrome}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={13} /> Scarica Google Chrome
          </a>
          {alternative}
        </Card>
      );
  }
};
