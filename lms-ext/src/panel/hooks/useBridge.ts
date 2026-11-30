// ─── Sincronizzazione con la tab dell'LMS ────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CommandResult, PanelCommand } from '../../shared/messages';
import { isContentEvent, isOtherGroupPlatformUrl } from '../../shared/messages';
import type { LmsState, LogEntry } from '../../shared/types';
import { emptyState } from '../../shared/types';
import type { ActiveTab } from '../bridge';
import { hasExtensionApis, reloadTab, resolveActiveTab, sendToTab } from '../bridge';
import { isShowcase, mockState } from '../mock';

/** `unsupported`: la scheda è su un'altra piattaforma del Gruppo Multiversity. */
export type BridgeStatus = 'loading' | 'no-tab' | 'no-lms' | 'unsupported' | 'not-injected' | 'ready' | 'preview';

const MAX_LOGS = 80;

// In anteprima (`npm run dev`) si può forzare il riquadro di un collegamento
// mancato, es. localStorage.setItem('uniboost-preview-bridge', 'unsupported').
const PREVIEW_KEY = 'uniboost-preview-bridge';
const PREVIEW_STATUSES: BridgeStatus[] = ['no-lms', 'unsupported', 'not-injected'];

const previewStatus = (): BridgeStatus => {
  // Vetrina per gli screenshot: dati finti, ma con il badge «collegato».
  if (isShowcase()) return 'ready';
  try {
    const forced = localStorage.getItem(PREVIEW_KEY) as BridgeStatus | null;
    return forced && PREVIEW_STATUSES.includes(forced) ? forced : 'preview';
  } catch {
    return 'preview';
  }
};

export const useBridge = () => {
  // Fuori da Chrome (anteprima con `npm run dev`) partiamo già dai dati finti.
  const [status, setStatus] = useState<BridgeStatus>(() => (hasExtensionApis() ? 'loading' : previewStatus()));
  const [state, setState] = useState<LmsState>(() => (hasExtensionApis() ? emptyState() : mockState()));
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const tabRef = useRef<ActiveTab | null>(null);

  const refresh = useCallback(async () => {
    if (!hasExtensionApis()) return;

    const tab = await resolveActiveTab();
    tabRef.current = tab;

    if (!tab) {
      setStatus('no-tab');
      return;
    }
    if (!tab.isLms) {
      setStatus(isOtherGroupPlatformUrl(tab.url) ? 'unsupported' : 'no-lms');
      return;
    }

    const res = await sendToTab(tab.id, { type: 'GET_STATE' });
    if (!res) {
      setStatus('not-injected');
      return;
    }
    if (res.ok && res.state) setState(res.state);
    setStatus('ready');
  }, []);

  useEffect(() => {
    // Lettura iniziale dello stato esterno (la tab dell'LMS) + sottoscrizione
    // agli eventi: è il pattern "subscribe to an external system".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    if (!hasExtensionApis()) return;

    const onEvent = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (!isContentEvent(message)) return;
      if (sender.tab?.id !== undefined && sender.tab.id !== tabRef.current?.id) return;
      if (message.type === 'UNIBOOST_STATE') setState(message.state);
      else setLogs((prev) => [...prev, message.entry].slice(-MAX_LOGS));
    };

    const onActivated = () => void refresh();
    const onUpdated = (tabId: number, info: chrome.tabs.OnUpdatedInfo) => {
      if (tabId !== tabRef.current?.id && !info.url) return;
      if (info.status === 'complete' || info.url) void refresh();
    };

    chrome.runtime.onMessage.addListener(onEvent);
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.runtime.onMessage.removeListener(onEvent);
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [refresh]);

  const send = useCallback(async (command: PanelCommand): Promise<CommandResult | null> => {
    const tab = tabRef.current;
    if (!tab) return null;
    const res = await sendToTab(tab.id, command);
    if (!res) {
      setStatus('not-injected');
      return null;
    }
    if (res.ok && res.state) setState(res.state);
    return res;
  }, []);

  const reload = useCallback(() => {
    const tab = tabRef.current;
    if (tab) void reloadTab(tab.id);
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);

  return { status, state, logs, send, refresh, reload, clearLogs };
};

export type Bridge = ReturnType<typeof useBridge>;
