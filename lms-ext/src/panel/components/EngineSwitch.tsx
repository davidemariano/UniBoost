// ─── Scelta del modello di Ambra ─────────────────────────────────────────────
// Gemini Nano è sempre disponibile. Il secondo pulsante usa il modello cloud
// collegato in Opzioni; finché non c'è una chiave porta alla configurazione.

import { Cloud, Cpu, KeyRound } from 'lucide-react';
import type { CloudAiConfig } from '../../shared/ai-providers';
import { AI_PROVIDERS } from '../../shared/ai-providers';
import type { TutorEngine, TutorEngineChoice } from '../../shared/types';

const NANO_CAPTION = 'Gemini Nano, integrato in Chrome: risponde dal tuo computer, gratis e anche offline.';

interface Props {
  engine: TutorEngine;
  cloud: CloudAiConfig | null;
  onChange: (choice: TutorEngineChoice) => void;
  /** Clic sul modello cloud quando non è ancora collegata una chiave. */
  onConfigure: () => void;
}

export const EngineSwitch = ({ engine, cloud, onChange, onConfigure }: Props) => {
  const provider = cloud ? AI_PROVIDERS[cloud.provider] : null;
  return (
    <div>
      <div className="flex gap-1.5" role="radiogroup" aria-label="Modello di Ambra">
        <button
          type="button"
          role="radio"
          aria-checked={engine === 'nano'}
          className={`btn btn-sm flex-1 ${engine === 'nano' ? 'btn-primary' : ''}`}
          onClick={() => onChange('nano')}
        >
          <Cpu size={12} /> Gemini Nano
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={engine === 'cloud'}
          className={`btn btn-sm flex-1 ${engine === 'cloud' ? 'btn-primary' : ''}`}
          onClick={() => (cloud ? onChange('cloud') : onConfigure())}
          title={provider ? `${provider.name} · ${cloud?.model}` : 'Collega la tua chiave API in Opzioni'}
        >
          {provider ? <Cloud size={12} /> : <KeyRound size={12} />}
          {provider ? provider.short : 'Modello cloud'}
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-ink-soft">
        {engine === 'cloud' && provider && cloud ? (
          <>
            {provider.name} <span className="font-mono text-[10.5px]">({cloud.model})</span> con la tua chiave API:
            modello più potente, con trascrizione e dispensa complete.
          </>
        ) : (
          NANO_CAPTION
        )}
      </p>
    </div>
  );
};
