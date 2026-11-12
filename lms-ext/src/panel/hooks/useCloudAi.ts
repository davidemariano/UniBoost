// ─── Modello cloud collegato dallo studente ──────────────────────────────────
// Vive nella shell: Ambra, Test e Opzioni leggono la stessa configurazione.
// La chiave resta in chrome.storage.local; il service worker la legge da lì a
// ogni richiesta.

import { useCallback, useEffect, useState } from 'react';
import type { CloudAiConfig } from '../../shared/ai-providers';
import { CLOUD_AI_STORAGE_KEY, parseCloudConfig } from '../../shared/ai-providers';
import { hasExtensionApis, readStorage, releaseProviderAccess, writeStorage } from '../bridge';

export const useCloudAi = () => {
  const [config, setConfig] = useState<CloudAiConfig | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void readStorage<unknown>(CLOUD_AI_STORAGE_KEY).then((stored) => {
      if (!active) return;
      setConfig(parseCloudConfig(stored));
      setLoaded(true);
    });
    if (!hasExtensionApis()) {
      return () => {
        active = false;
      };
    }
    // Un altro pannello (un'altra finestra) può cambiare la chiave.
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && CLOUD_AI_STORAGE_KEY in changes) {
        setConfig(parseCloudConfig(changes[CLOUD_AI_STORAGE_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, []);

  const save = useCallback(
    async (next: CloudAiConfig) => {
      const previous = config;
      setConfig(next);
      await writeStorage(CLOUD_AI_STORAGE_KEY, next);
      if (previous && previous.provider !== next.provider) await releaseProviderAccess(previous.provider);
    },
    [config],
  );

  const remove = useCallback(async () => {
    const previous = config;
    setConfig(null);
    if (hasExtensionApis()) await chrome.storage.local.remove(CLOUD_AI_STORAGE_KEY);
    if (previous) await releaseProviderAccess(previous.provider);
  }, [config]);

  return { config, loaded, save, remove };
};

export type CloudAi = ReturnType<typeof useCloudAi>;
