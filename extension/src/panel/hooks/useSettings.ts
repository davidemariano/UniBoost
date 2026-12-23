// ─── Preferenze persistenti ──────────────────────────────────────────────────

import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../../shared/types';
import { DEFAULT_SETTINGS } from '../../shared/types';
import { readStorage, writeStorage } from '../bridge';

const KEY = 'uniboostSettings';

export const useSettings = (onChange?: (settings: Settings) => void) => {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void (async () => {
      const stored = await readStorage<Partial<Settings>>(KEY);
      setSettings({ ...DEFAULT_SETTINGS, ...(stored ?? {}) });
      setLoaded(true);
    })();
  }, []);

  const update = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        void writeStorage(KEY, next);
        onChange?.(next);
        return next;
      });
    },
    [onChange],
  );

  return { settings, update, loaded };
};
