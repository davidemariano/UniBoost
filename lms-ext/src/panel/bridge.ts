// ─── Ponte tra side panel, content script e background ───────────────────────

import type { BackgroundRequest, CommandResult, PanelCommand } from '../shared/messages';
import { isLmsUrl } from '../shared/messages';

/** In `npm run dev` le API dell'estensione non ci sono: si lavora sui dati finti. */
export const hasExtensionApis = (): boolean => {
  try {
    return typeof chrome !== 'undefined' && !!chrome.runtime?.id && !!chrome.tabs?.query;
  } catch {
    return false;
  }
};

export interface ActiveTab {
  id: number;
  url: string;
  isLms: boolean;
}

export const resolveActiveTab = async (): Promise<ActiveTab | null> => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;
  const url = tab.url ?? '';
  return { id: tab.id, url, isLms: isLmsUrl(url) };
};

/** Invia un comando al content script della tab; null se non è agganciato. */
export const sendToTab = async (tabId: number, command: PanelCommand): Promise<CommandResult | null> => {
  try {
    const res = (await chrome.tabs.sendMessage(tabId, command)) as CommandResult | undefined;
    return res ?? null;
  } catch {
    // "Could not establish connection": il content script non è (ancora) attivo.
    return null;
  }
};

export const sendToBackground = <T>(request: BackgroundRequest): Promise<T | null> =>
  new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(request, (res) => {
        void chrome.runtime.lastError;
        resolve((res as T | undefined) ?? null);
      });
    } catch {
      resolve(null);
    }
  });

export const reloadTab = (tabId: number) => chrome.tabs.reload(tabId);

export const openLmsTab = () => void sendToBackground({ type: 'OPEN_LMS' });

/** Apre una pagina in una nuova scheda, anche `chrome://`, che dai link normali non si apre.
 *  false se non è stato possibile: chi chiama ripiega sul copiare l'indirizzo. */
export const openBrowserPage = async (url: string): Promise<boolean> => {
  if (!hasExtensionApis()) return false;
  try {
    await chrome.tabs.create({ url });
    return true;
  } catch {
    return false;
  }
};

export const readStorage = <T>(key: string): Promise<T | null> =>
  new Promise((resolve) => {
    if (!hasExtensionApis()) return resolve(null);
    chrome.storage.local.get(key, (res) => resolve((res[key] as T | undefined) ?? null));
  });

export const writeStorage = (key: string, value: unknown): Promise<void> =>
  new Promise((resolve) => {
    if (!hasExtensionApis()) return resolve();
    chrome.storage.local.set({ [key]: value }, () => resolve());
  });
