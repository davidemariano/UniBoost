// ─── Guida al primo utilizzo: stato ──────────────────────────────────────────
// Si apre da sola finché le avvertenze non sono accettate (primo utilizzo, o
// testo delle avvertenze cambiato) e, se lo studente lo chiede in Opzioni, a
// ogni apertura del pannello. Il punto interrogativo in alto la riapre sulla
// scheda in cui ci si trova. Sta fuori da `uniboostSettings`: al content script
// non serve.

import { useCallback, useEffect, useState } from 'react';
import { DISCLAIMER_VERSION, GUIDE_STEPS } from '../guide';
import { readStorage, writeStorage } from '../bridge';

const KEY = 'uniboostGuide';

interface GuideStore {
  /** Apre la guida a ogni apertura del pannello; spenta, compare solo al primo utilizzo. */
  showOnStartup: boolean;
  /** Avvertenze accettate: versione del testo e momento dell'accettazione (ms). */
  accepted?: { version: number; at: number };
}

const DEFAULT_STORE: GuideStore = { showOnStartup: false };

const clampStep = (step: number) => Math.max(0, Math.min(GUIDE_STEPS.length - 1, step));

export const useGuide = () => {
  const [store, setStore] = useState<GuideStore>(DEFAULT_STORE);
  const [loaded, setLoaded] = useState(false);
  /** Passo mostrato; null a guida chiusa. */
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      const stored: GuideStore = { ...DEFAULT_STORE, ...((await readStorage<Partial<GuideStore>>(KEY)) ?? {}) };
      setStore(stored);
      setLoaded(true);
      if (stored.accepted?.version !== DISCLAIMER_VERSION || stored.showOnStartup) setStep(0);
    })();
  }, []);

  const save = useCallback((patch: Partial<GuideStore>) => {
    setStore((prev) => {
      const next = { ...prev, ...patch };
      void writeStorage(KEY, next);
      return next;
    });
  }, []);

  /** Momento in cui sono state accettate le avvertenze attuali; null se mai. */
  const acceptedAt = store.accepted?.version === DISCLAIMER_VERSION ? store.accepted.at : null;

  // Senza avvertenze accettate la guida resta sul primo passo e non si chiude.
  const open = useCallback((at = 0) => setStep(acceptedAt === null ? 0 : clampStep(at)), [acceptedAt]);
  const goTo = useCallback((at: number) => setStep(acceptedAt === null ? 0 : clampStep(at)), [acceptedAt]);
  const close = useCallback(() => {
    if (acceptedAt !== null) setStep(null);
  }, [acceptedAt]);

  const accept = useCallback(() => {
    save({ accepted: { version: DISCLAIMER_VERSION, at: Date.now() } });
    setStep(1);
  }, [save]);

  const setShowOnStartup = useCallback((value: boolean) => save({ showOnStartup: value }), [save]);

  return {
    loaded,
    step,
    acceptedAt,
    showOnStartup: store.showOnStartup,
    open,
    goTo,
    close,
    accept,
    setShowOnStartup,
  };
};

export type Guide = ReturnType<typeof useGuide>;
