// ─── Stato di Gemini Nano ────────────────────────────────────────────────────
// Vive nella shell, come l'agenda: il download continua a essere seguito anche
// quando si cambia scheda e le viste vengono smontate.

import { useCallback, useEffect, useState } from 'react';
import type { LogLevel } from '../../shared/types';
import type { NanoStatus } from '../nano';
import { checkNano, describeNanoError, downloadNano, readBrowser } from '../nano';

/** Download partito fuori da questo pannello: ogni quanto ricontrollare. */
const POLL_MS = 4000;

export const useNano = (notify: (level: LogLevel, text: string) => void) => {
  const [status, setStatus] = useState<NanoStatus>(() => ({
    state: 'checking',
    italian: false,
    browser: readBrowser(),
  }));
  /** Avanzamento 0..1 del download seguito da qui; null se non lo stiamo seguendo. */
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus(await checkNano());
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const next = await checkNano();
      if (active) setStatus(next);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (status.state !== 'downloading' || progress !== null) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [progress, refresh, status.state]);

  /** Da collegare direttamente a un clic: avvia (o segue) il download del modello. */
  const activate = useCallback(() => {
    setError(null);
    setProgress(0);
    // Prima di ogni altra cosa: Chrome concede il download solo durante il gesto.
    const download = downloadNano(status.italian, setProgress);
    setStatus((prev) => ({ ...prev, state: 'downloading' }));
    void (async () => {
      let downloaded = true;
      try {
        await download;
      } catch (err) {
        downloaded = false;
        setError(describeNanoError(err));
      }
      const next = await checkNano();
      setStatus(next);
      setProgress(null);
      // Durante il download si può essere passati a un'altra scheda: lo si segnala.
      if (downloaded && next.state === 'available') {
        notify('success', 'Gemini Nano è attivo: Ambra ora risponde dal tuo computer.');
      }
    })();
  }, [notify, status.italian]);

  return { status, progress, error, activate, refresh };
};

export type Nano = ReturnType<typeof useNano>;
