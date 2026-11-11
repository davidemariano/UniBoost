// ─── Impostazioni, licenza e informazioni ────────────────────────────────────

import { useState } from 'react';
import {
  Bot,
  CircleCheck,
  Crown,
  Info,
  KeyRound,
  Monitor,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { PREMIUM_CHECKOUT_URL, PREMIUM_FEATURES } from '../../shared/messages';
import type { Settings } from '../../shared/types';
import { resolveTutorEngine } from '../../shared/types';
import { hasExtensionApis } from '../bridge';
import type { Nano } from '../hooks/useNano';
import type { usePremium } from '../hooks/usePremium';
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
  premium: ReturnType<typeof usePremium>;
  nano: Nano;
  /** Apre la scheda Ambra, dove si attiva Gemini Nano. */
  onOpenTutor: () => void;
  theme: ThemeChoice;
  onTheme: (theme: ThemeChoice) => void;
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
  premium,
  nano,
  onOpenTutor,
  theme,
  onTheme,
  notify,
  version,
}: Props) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const engine = resolveTutorEngine(settings.tutorEngine, premium.isPremium);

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
      <Card title="Licenza" icon={<Crown size={12} />}>
        {premium.isPremium ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-play-soft px-3 py-2.5">
            <ShieldCheck size={18} className="text-play" />
            <div>
              <p className="text-[12.5px] font-bold text-ink">Premium attivo</p>
              <p className="text-[11px] text-ink-soft">
                Download, Ambra con Gemini Cloud e preparazione ai test sbloccati.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-[11.5px] leading-snug text-ink-soft">
              UniBoost è gratuito per scansione, riproduzione automatica, elenco delle lezioni,
              download delle dispense e Ambra con Gemini Nano. La licenza sblocca:
            </p>
            <ul className="flex flex-col gap-0.5">
              {PREMIUM_FEATURES.map((feature) => (
                <li key={feature} className="text-[11.5px] leading-snug text-ink-soft">
                  • {feature}
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-ink-faint uppercase">
              <KeyRound size={11} /> Chiave licenza
            </label>
            <input
              className="field font-mono"
              placeholder="Incolla la tua licenza…"
              value={premium.licenseKey}
              onChange={(e) => premium.setLicenseKey(e.target.value)}
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                className="btn btn-primary flex-1"
                disabled={premium.isVerifying || !premium.licenseKey.trim()}
                onClick={() => {
                  void premium.activate().then((ok) => {
                    if (ok) notify('success', 'Licenza attivata: tutte le funzioni sono sbloccate.');
                  });
                }}
              >
                {premium.isVerifying ? 'Verifico…' : 'Attiva'}
              </button>
              <a className="btn no-underline" href={PREMIUM_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">
                Acquista
              </a>
            </div>
            {premium.error && <p className="text-[11px] font-medium text-danger">{premium.error}</p>}
          </div>
        )}
      </Card>

      <Card title="Tutor Ambra" icon={<Bot size={12} />}>
        <EngineSwitch
          engine={engine}
          isPremium={premium.isPremium}
          onChange={(choice) => onSettings({ tutorEngine: choice })}
          onLocked={() => notify('info', 'Gemini Cloud è incluso nella licenza Premium.')}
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
        <p className="text-[11px] leading-relaxed text-ink-soft">
          Strumento indipendente non affiliato all'Ateneo. L'utente è l'unico responsabile del rispetto del
          contratto e dei regolamenti universitari. L'applicativo supporta lo studio senza sostituire l'impegno
          personale e la partecipazione attiva richiesti. Lo sviluppatore declina ogni responsabilità per eventuali
          sanzioni o sospensioni dell'account: ogni download e interazione avviene sotto l'esclusiva responsabilità
          dell'utilizzatore.
        </p>
        <p className="mt-2 text-[10.5px] text-ink-faint">UniBoost v{version} — © 2026</p>
      </Card>
    </div>
  );
};
