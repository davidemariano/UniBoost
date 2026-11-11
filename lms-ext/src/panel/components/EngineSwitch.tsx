// ─── Scelta del modello di Ambra ─────────────────────────────────────────────
// Senza licenza Gemini Nano è l'unica scelta: il pulsante Cloud resta visibile
// e invita al Premium, e nessuna preferenza viene salvata, così chi acquista la
// licenza parte comunque da Gemini Cloud.

import { Cloud, Cpu, Lock } from 'lucide-react';
import type { TutorEngine, TutorEngineChoice } from '../../shared/types';

const CAPTION: Record<TutorEngine, string> = {
  nano: 'Gemini Nano, integrato in Chrome: risponde dal tuo computer, gratis e anche offline.',
  cloud: 'Gemini Cloud: modello più potente, con trascrizione e dispensa complete.',
};

interface Props {
  engine: TutorEngine;
  isPremium: boolean;
  onChange: (choice: TutorEngineChoice) => void;
  /** Clic su Gemini Cloud senza licenza. */
  onLocked: () => void;
}

export const EngineSwitch = ({ engine, isPremium, onChange, onLocked }: Props) => (
  <div>
    <div className="flex gap-1.5" role="radiogroup" aria-label="Modello di Ambra">
      <button
        type="button"
        role="radio"
        aria-checked={engine === 'nano'}
        className={`btn btn-sm flex-1 ${engine === 'nano' ? 'btn-primary' : ''}`}
        onClick={() => isPremium && onChange('nano')}
      >
        <Cpu size={12} /> Gemini Nano
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={engine === 'cloud'}
        className={`btn btn-sm flex-1 ${engine === 'cloud' ? 'btn-primary' : ''}`}
        onClick={() => (isPremium ? onChange('cloud') : onLocked())}
        title={isPremium ? undefined : 'Gemini Cloud è incluso nella licenza Premium'}
      >
        <Cloud size={12} /> Gemini Cloud
        {!isPremium && <Lock size={10} className="text-gold" aria-label="Premium" />}
      </button>
    </div>
    <p className="mt-1.5 text-[11px] leading-snug text-ink-soft">{CAPTION[engine]}</p>
  </div>
);
