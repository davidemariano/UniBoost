// ─── Service worker (MV3) ────────────────────────────────────────────────────
// Si occupa di: apertura del side panel, stato dell'icona, download e
// chiamate al modello cloud collegato dallo studente (src/cloud/).

import { CloudError, listCloudModels, runCloudTurn } from './cloud';
import type { AmbraAsk, AmbraStreamEvent, BackgroundRequest, ListModelsResult } from './shared/messages';
import { AMBRA_PORT, LMS_URL, isLmsUrl } from './shared/messages';

const ICONS_ACTIVE = {
  16: 'public/icons/icon16.png',
  48: 'public/icons/icon48.png',
  128: 'public/icons/icon128.png',
};

const ICONS_IDLE = {
  16: 'public/icons/icon16_gray.png',
  48: 'public/icons/icon48_gray.png',
  128: 'public/icons/icon128_gray.png',
};

// Un clic sull'icona apre il side panel: è la "home base" dell'estensione.
const enableSidePanel = () => {
  chrome.sidePanel
    ?.setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err: unknown) => console.warn('[UniBoost] side panel behavior:', err));
};

enableSidePanel();
chrome.runtime.onInstalled.addListener(enableSidePanel);
chrome.runtime.onStartup?.addListener(enableSidePanel);

// Rete di sicurezza: se il comportamento automatico non è disponibile, il clic
// sull'icona arriva qui e apriamo il pannello a mano (il clic è il gesto utente
// richiesto da chrome.sidePanel.open).
chrome.action.onClicked.addListener((tab) => {
  if (!chrome.sidePanel?.open) return;
  const target = tab.windowId !== undefined ? { windowId: tab.windowId } : { tabId: tab.id ?? -1 };
  chrome.sidePanel.open(target).catch((err: unknown) => console.warn('[UniBoost] side panel open:', err));
});

const paintIcon = (tabId: number, url?: string) => {
  chrome.action.setIcon({ tabId, path: isLmsUrl(url) ? ICONS_ACTIVE : ICONS_IDLE }, () => {
    void chrome.runtime.lastError; // la tab può essere già chiusa
  });
};

chrome.tabs.onUpdated.addListener((tabId, _changeInfo, tab) => paintIcon(tabId, tab.url));
chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId, (tab) => {
    if (chrome.runtime.lastError || !tab) return;
    paintIcon(tabId, tab.url);
  });
});

// ─── Tutor Ambra: risposte in streaming dal modello cloud ─────────────────────
// Il panel apre una porta long-lived per domanda; i pezzi di testo arrivano
// man mano che il fornitore li genera.

const streamAmbra = async (port: chrome.runtime.Port, ask: AmbraAsk, signal: AbortSignal) => {
  const post = (event: AmbraStreamEvent) => {
    try {
      port.postMessage(event);
    } catch {
      /* il panel può essere già chiuso */
    }
  };

  try {
    const interactionId = await runCloudTurn({
      prompt: ask.prompt,
      systemInstruction: ask.systemInstruction,
      previousInteractionId: ask.previousInteractionId,
      signal,
      onText: (text) => post({ type: 'CHUNK', text }),
    });
    post({ type: 'DONE', interactionId });
  } catch (err) {
    if (signal.aborted) return;
    post({
      type: 'ERROR',
      error: err instanceof Error ? err.message : 'Errore di rete',
      retryWithoutState: err instanceof CloudError && err.retryWithoutState,
    });
  }
};

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== AMBRA_PORT) return;
  const controller = new AbortController();
  port.onDisconnect.addListener(() => controller.abort());
  port.onMessage.addListener((message: AmbraAsk) => {
    if (message?.type !== 'ASK') return;
    void streamAmbra(port, message, controller.signal);
  });
});

const listModels = async (provider: Parameters<typeof listCloudModels>[0], apiKey: string): Promise<ListModelsResult> => {
  try {
    return { ok: true, models: await listCloudModels(provider, apiKey) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Verifica non riuscita.' };
  }
};

// Le versioni con licenza salvavano qui stato e chiave Lemon Squeezy: tutte le
// funzioni ora sono libere, quindi quei dati non servono più.
chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local.remove(['is_premium', 'lemon_license']);
});

chrome.runtime.onMessage.addListener((message: BackgroundRequest, _sender, sendResponse) => {
  switch (message?.type) {
    case 'DOWNLOAD_FILE':
      chrome.downloads.download({ url: message.url, filename: message.filename }, (id) => {
        const failure = chrome.runtime.lastError?.message;
        if (failure) console.error('[UniBoost] download:', failure);
        sendResponse(failure ? { ok: false, error: failure } : { ok: true, id });
      });
      return true;

    case 'AI_LIST_MODELS':
      void listModels(message.provider, message.apiKey).then(sendResponse);
      return true;

    case 'OPEN_LMS':
      void chrome.tabs.create({ url: LMS_URL });
      return false;

    default:
      return false;
  }
});
