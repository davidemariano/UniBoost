// ─── Service worker (MV3) ────────────────────────────────────────────────────
// Si occupa di: apertura del side panel, stato dell'icona, download,
// verifica licenza e chiamate a Gemini (la chiave resta qui, non nel panel).

import type { AmbraAsk, AmbraStreamEvent, BackgroundRequest } from './shared/messages';
import { AMBRA_PORT, CALENDAR_DOWNLOAD_PREFIX, FREE_DOWNLOAD_PREFIX, LMS_URL, isLmsUrl } from './shared/messages';
import { createSseParser } from './shared/sse';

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

// ─── Tutor Ambra: Interactions API in streaming ──────────────────────────────
// Lo stato della conversazione resta sui server di Google (`store: true`) e si
// continua con `previous_interaction_id`: a ogni domanda inviamo solo la
// domanda, non tutta la chat.

const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const AMBRA_MODEL = 'gemini-2.5-flash';
// const AMBRA_MODEL = 'gemini-3.5-flash';

const readApiError = async (res: Response): Promise<{ error: string; retryWithoutState: boolean }> => {
  let detail = res.statusText;
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    detail = json.error?.message ?? detail;
  } catch {
    /* risposta non JSON */
  }
  // Le interazioni scadono (1 giorno sul piano gratuito): si riparte da capo.
  const expired = /previous_interaction_id|interaction.*(not found|expired)/i.test(detail) || res.status === 404;
  return { error: detail, retryWithoutState: expired };
};

const streamAmbra = async (port: chrome.runtime.Port, ask: AmbraAsk, signal: AbortSignal) => {
  const post = (event: AmbraStreamEvent) => {
    try {
      port.postMessage(event);
    } catch {
      /* il panel può essere già chiuso */
    }
  };

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    post({ type: 'ERROR', error: 'Chiave Gemini non configurata nel file .env!' });
    return;
  }
  if (!(await isPremium())) {
    post({ type: 'ERROR', error: 'Richiede una licenza Premium attiva!' });
    return;
  }

  try {
    const res = await fetch(INTERACTIONS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal,
      body: JSON.stringify({
        model: AMBRA_MODEL,
        input: ask.prompt,
        stream: true,
        store: true,
        ...(ask.systemInstruction ? { system_instruction: ask.systemInstruction } : {}),
        ...(ask.previousInteractionId ? { previous_interaction_id: ask.previousInteractionId } : {}),
        generation_config: { thinking_level: 'low', max_output_tokens: 4096 },
      }),
    });

    if (!res.ok || !res.body) {
      post({ type: 'ERROR', ...(await readApiError(res)) });
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parser = createSseParser();
    let interactionId = '';

    const handle = (events: ReturnType<typeof parser.push>) => {
      for (const event of events) {
        if (event.kind === 'text') post({ type: 'CHUNK', text: event.text });
        else if (event.kind === 'interaction') interactionId = event.id;
        else if (event.kind === 'error') {
          post({ type: 'ERROR', error: event.message });
          return false;
        }
      }
      return true;
    };

    for (; ;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!handle(parser.push(decoder.decode(value, { stream: true })))) return;
    }
    if (!handle(parser.flush())) return;

    post({ type: 'DONE', interactionId });
  } catch (err) {
    if (signal.aborted) return;
    post({ type: 'ERROR', error: err instanceof Error ? err.message : 'Errore di rete' });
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

const validateLicense = async (key: string) => {
  try {
    const res = await fetch('https://api.lemonsqueezy.com/v1/licenses/validate', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ license_key: key }),
    });
    if (!res.ok) return { success: false, error: `Errore server (${res.status})` };

    const data = (await res.json()) as { valid?: boolean; error?: string };
    if (!data.valid) return { success: false, error: data.error ?? 'Licenza non valida o scaduta' };

    await chrome.storage.local.set({ is_premium: true, lemon_license: key });
    return { success: true, premium: true };
  } catch {
    return { success: false, error: 'Connessione fallita. Riprova.' };
  }
};

const isPremium = async () => {
  const res = await chrome.storage.local.get('is_premium');
  return Boolean(res.is_premium);
};

/** Dispense e agenda sono gratuite. La cartella dell'agenda vale solo per i
 *  calendari generati dal panel, così non diventa una scorciatoia per i video. */
const isFreeDownload = (url: string, filename: string) =>
  filename.startsWith(FREE_DOWNLOAD_PREFIX) ||
  (filename.startsWith(CALENDAR_DOWNLOAD_PREFIX) && url.startsWith('data:text/calendar'));

chrome.runtime.onMessage.addListener((message: BackgroundRequest, _sender, sendResponse) => {
  switch (message?.type) {
    case 'DOWNLOAD_FILE':
      void (async () => {
        // Dispense e agenda sono gratuite; video e sottotitoli richiedono la licenza.
        if (!isFreeDownload(message.url, message.filename) && !(await isPremium())) {
          sendResponse({ ok: false, error: 'Download riservato alla licenza Premium.' });
          return;
        }
        chrome.downloads.download({ url: message.url, filename: message.filename }, (id) => {
          const failure = chrome.runtime.lastError?.message;
          if (failure) console.error('[UniBoost] download:', failure);
          sendResponse(failure ? { ok: false, error: failure } : { ok: true, id });
        });
      })();
      return true;

    case 'VERIFY_PREMIUM_LICENSE':
      void validateLicense(message.key).then(sendResponse);
      return true;

    case 'CHECK_PREMIUM':
      void isPremium().then((premium) => sendResponse({ premium }));
      return true;

    case 'OPEN_LMS':
      void chrome.tabs.create({ url: LMS_URL });
      return false;

    default:
      return false;
  }
});
