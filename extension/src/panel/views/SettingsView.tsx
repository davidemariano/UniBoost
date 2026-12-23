// ─── Impostazioni e informazioni ─────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CircleCheck,
  CircleHelp,
  Cloud,
  Info,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { formatDate } from '../../shared/format';
import type { Settings, TutorEngine } from '../../shared/types';
import { hasExtensionApis } from '../bridge';
import { DISCLAIMER } from '../guide';
import type { CloudAi } from '../hooks/useCloudAi';
import type { Guide } from '../hooks/useGuide';
import type { Nano } from '../hooks/useNano';
import { AboutCard } from '../components/About';
import { CloudAiSettings } from '../components/CloudAiSettings';
import { EngineSwitch } from '../components/EngineSwitch';
import { Card, Spinner, Toggle } from '../components/ui';

export type ThemeChoice = 'system' | 'light' | 'dark';

const THEMES: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'Sistema', icon: Monitor },
  { value: 'light', label: 'Chiaro', icon: Sun },
  { value: 'dark', label: 'Scuro', icon: Moon },
];

interface Props {
  settings: Settings;
  onSettings: (patch: Partial<Settings>) => void;
  /** Modello di Ambra già risolto (Gemini Nano o il modello cloud collegato). */
  engine: TutorEngine;
  cloud: CloudAi;
  nano: Nano;
  /** Aperta da «Collega una chiave API»: porta subito al riquadro del modello cloud. */
  scrollToCloud: boolean;
  /** Apre la scheda Ambra, dove si attiva Gemini Nano. */
  onOpenTutor: () => void;
  theme: ThemeChoice;
  onTheme: (theme: ThemeChoice) => void;
  /** Guida al primo utilizzo: apertura all'avvio e avvertenze accettate. */
  guide: Guide;
  notify: (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;
  version: string;
}

const NanoStatusLine = ({ nano, onOpenTutor }: { nano: Nano; onOpenTutor: () => void }) => {
  const { state } = nano.status;
  if (state === 'checking') {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-soft">
        <Spinner size={12} /> Verifico Gemini Nano…
      </p>
    );
  }
  if (state === 'available') {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-play">
        <CircleCheck size={12} /> Gemini Nano è pronto su questo computer.
      </p>
    );
  }
  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-warn-soft px-2.5 py-2">
      <span className="text-[11px] leading-snug text-warn">
        {state === 'downloading'
          ? 'Gemini Nano si sta scaricando.'
          : state === 'downloadable'
            ? 'Gemini Nano va attivato: basta un clic.'
            : 'Gemini Nano non è attivo su questo computer.'}
      </span>
      <button
        type="button"
        className="btn btn-sm flex-shrink-0"
        onClick={() => {
          // Il download parte qui, nel clic; l'avanzamento si segue nella scheda Ambra.
          if (state === 'downloadable') nano.activate();
          onOpenTutor();
        }}
      >
        {state === 'downloadable' ? 'Attiva' : state === 'downloading' ? 'Vedi' : 'Guida'}
      </button>
    </div>
  );
};

export const SettingsView = ({
  settings,
  onSettings,
  engine,
  cloud,
  nano,
  scrollToCloud,
  onOpenTutor,
  theme,
  onTheme,
  guide,
  notify,
  version,
}: Props) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const cloudRef = useRef<HTMLDivElement>(null);

  const showCloud = () => cloudRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  useEffect(() => {
    if (scrollToCloud) cloudRef.current?.scrollIntoView({ block: 'start' });
  }, [scrollToCloud]);

  const resetData = () => {
    if (!hasExtensionApis()) return;
    chrome.storage.local.remove(
      [
        'courseMediaData',
        'chatbotMemory',
        'savedTotalDurationMs',
        'savedCompletedDurationMs',
        'uniboostChat',
        'uniboostTranscripts',
        'uniboostTestPrep',
      ],
      () => {
        setConfirmReset(false);
        notify('success', 'Dati locali dei corsi eliminati.');
      },
    );
  };

  return (
    <div className="flex flex-col gap-2.5">
      <Card title="Tutor Ambra" icon={<Bot size={12} />}>
        <EngineSwitch
          engine={engine}
          cloud={cloud.config}
          onChange={(choice) => onSettings({ tutorEngine: choice })}
          onConfigure={showCloud}
        />
        {engine === 'nano' && <NanoStatusLine nano={nano} onOpenTutor={onOpenTutor} />}
        <div className="mt-1.5">
          <Toggle
            checked={settings.useLessonContext}
            onChange={(value) => onSettings({ useLessonContext: value })}
            label="Contesto della lezione"
            description="Allega trascrizione e dispensa alle domande rivolte ad Ambra."
          />
        </div>
      </Card>

      <div ref={cloudRef} className="scroll-mt-2.5">
        <Card title="Modello cloud · facoltativo" icon={<Cloud size={12} />}>
          {cloud.loaded ? (
            <CloudAiSettings cloud={cloud} engine={engine} onSettings={onSettings} notify={notify} />
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-ink-soft">
              <Spinner size={12} /> Carico la configurazione…
            </p>
          )}
        </Card>
      </div>

      <Card title="Comportamento" icon={<SlidersHorizontal size={12} />}>
        <Toggle
          checked={settings.autoDismissWarning}
          onChange={(value) => onSettings({ autoDismissWarning: value })}
          label="Chiudi l'avviso di riproduzione simultanea"
          description="L'LMS mette in pausa il video con un popup: UniBoost lo rimuove e riprende la riproduzione."
        />
      </Card>

      <Card title="Aspetto" icon={<Sun size={12} />}>
        <div className="flex gap-1.5">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              className={`btn flex-1 ${theme === value ? 'btn-primary' : ''}`}
              onClick={() => onTheme(value)}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Guida" icon={<CircleHelp size={12} />}>
        <Toggle
          checked={guide.showOnStartup}
          onChange={guide.setShowOnStartup}
          label="Mostra la guida all'avvio"
          description="A ogni apertura del pannello. Spenta, compare solo al primo utilizzo: in ogni scheda la riapri con il punto interrogativo in alto."
        />
        <button type="button" className="btn mt-2 w-full" onClick={() => guide.open(0)}>
          <CircleHelp size={13} /> Rivedi la guida dall'inizio
        </button>
      </Card>

      <Card title="Dati locali" icon={<Trash2 size={12} />}>
        <p className="text-[11.5px] leading-snug text-ink-soft">
          Link dei video, elenco delle dispense, sottotitoli memorizzati e conversazioni con Ambra restano solo
          nel tuo browser.
        </p>
        {confirmReset ? (
          <div className="mt-2 flex gap-1.5">
            <button type="button" className="btn btn-danger flex-1" onClick={resetData}>
              Confermi? Elimina tutto
            </button>
            <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
              Annulla
            </button>
          </div>
        ) : (
          <button type="button" className="btn mt-2 w-full" onClick={() => setConfirmReset(true)}>
            <Trash2 size={13} /> Elimina i dati dei corsi
          </button>
        )}
      </Card>

      <Card title="Avvertenze" icon={<Info size={12} />}>
        {/* Stesso testo del primo passo della guida, dove lo studente lo accetta. */}
        <ul className="flex flex-col gap-1.5 text-[11px] leading-relaxed text-ink-soft">
          {DISCLAIMER.map(({ title, text }) => (
            <li key={title}>
              <strong className="font-semibold text-ink">{title}</strong> {text}
            </li>
          ))}
        </ul>
        {guide.acceptedAt !== null && (
          <p className="mt-2 flex items-center gap-1.5 text-[10.5px] font-medium text-play">
            <CircleCheck size={11} aria-hidden /> Accettate il {formatDate(guide.acceptedAt)}
          </p>
        )}
      </Card>

      <AboutCard version={version} />
    </div>
  );
};
