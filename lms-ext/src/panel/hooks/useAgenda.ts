// ─── Agenda della didattica sincrona ─────────────────────────────────────────
// Le lezioni arrivano dall'API dell'LMS, chiamata dalla scheda aperta. Se l'API
// non risponde, la scheda va su «Lezioni programmate», la pagina si ricarica e
// intanto il panel mostra il caricamento al posto delle viste: per questo lo
// stato vive nella shell (App) e non nella vista, che può smontarsi a metà.

import { useCallback, useEffect, useState } from 'react';
import type { AgendaFilters, ExportRegistry, ReminderId } from '../../shared/agenda';
import {
  CALENDAR_NAME,
  DEFAULT_REMINDERS,
  icsFileName,
  isReminderId,
  prepareExport,
  reminderTriggers,
  toDayInput,
  toIcsEvents,
} from '../../shared/agenda';
import { buildIcs } from '../../shared/ics';
import {
  CALENDAR_DOWNLOAD_PREFIX,
  LMS_CLASS_URL,
  SCHEDULE_PAGE_URL,
  isClassPageUrl,
  isSchedulePageUrl,
} from '../../shared/messages';
import type { ScheduleFetch, ScheduledSession } from '../../shared/types';
import { hasExtensionApis, readStorage, resolveActiveTab, sendToBackground, sendToTab, writeStorage } from '../bridge';
import { mockSchedule } from '../mock';
import type { Bridge } from './useBridge';

const CACHE_KEY = 'uniboostAgenda';
const EXPORTS_KEY = 'uniboostAgendaExports';
const REMINDERS_KEY = 'uniboostAgendaReminders';
const INFO_KEY = 'uniboostAgendaInfoOpen';

/** loading: chiamata all'API · navigating + reading: ripiego sulla pagina. */
export type AgendaPhase = 'idle' | 'loading' | 'navigating' | 'reading';

export interface AgendaError {
  message: string;
  /** Perché l'API non ha risposto, quando anche il ripiego è fallito. */
  apiReason: string | null;
}

export interface AgendaDownload {
  id: number | null;
  filename: string;
  count: number;
}

type Notify = (level: 'info' | 'success' | 'warn' | 'error', text: string) => void;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const defaultFilters = (): AgendaFilters => ({ courses: [], from: toDayInput(new Date()), to: '' });

/** Attende che il content script della scheda risponda, dopo un caricamento. */
const waitForContentScript = async (tabId: number, timeoutMs: number) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await sendToTab(tabId, { type: 'PING' });
    if (res?.ok) return true;
    await sleep(400);
  }
  return false;
};

/** Porta la scheda sulla pagina indicata e attende che il content script sia pronto. */
const navigateAndWait = (tabId: number, url: string, timeoutMs = 30_000): Promise<boolean> =>
  new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      resolve(ok);
    };
    const onUpdated = (id: number, info: chrome.tabs.OnUpdatedInfo, tab: chrome.tabs.Tab) => {
      if (id !== tabId || info.status !== 'complete' || !isClassPageUrl(tab.url)) return;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      void waitForContentScript(tabId, 15_000).then(finish);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    // In ascolto prima di navigare, per non perdere la fine del caricamento.
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.update(tabId, { url }).catch(() => finish(false));
  });

export const useAgenda = (bridge: Bridge, notify: Notify) => {
  const { send, refresh } = bridge;
  // Fuori da Chrome (anteprima con `npm run dev`) si parte dai dati finti.
  const [schedule, setSchedule] = useState<ScheduleFetch | null>(() => (hasExtensionApis() ? null : mockSchedule()));
  const [phase, setPhase] = useState<AgendaPhase>('idle');
  const [error, setError] = useState<AgendaError | null>(null);
  const [registry, setRegistry] = useState<ExportRegistry>({});
  const [reminders, setReminders] = useState<ReminderId[]>(DEFAULT_REMINDERS);
  const [infoOpen, setInfoOpen] = useState(true);
  const [filters, setFilters] = useState<AgendaFilters>(defaultFilters);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [download, setDownload] = useState<AgendaDownload | null>(null);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hasExtensionApis()) return;
    void (async () => {
      const [cache, savedRegistry, savedReminders, savedInfoOpen] = await Promise.all([
        readStorage<ScheduleFetch>(CACHE_KEY),
        readStorage<ExportRegistry>(EXPORTS_KEY),
        readStorage<unknown[]>(REMINDERS_KEY),
        readStorage<boolean>(INFO_KEY),
      ]);
      if (cache && Array.isArray(cache.sessions)) setSchedule(cache);
      if (savedRegistry) setRegistry(savedRegistry);
      if (Array.isArray(savedReminders)) setReminders(savedReminders.filter(isReminderId));
      if (savedInfoOpen === false) setInfoOpen(false);
    })();
  }, []);

  const applySchedule = useCallback(
    (next: ScheduleFetch) => {
      setSchedule(next);
      void writeStorage(CACHE_KEY, next);
      // Via le scelte che con il nuovo elenco non hanno più senso.
      const keys = new Set(next.sessions.map((s) => s.key));
      const courses = new Set(next.sessions.map((s) => s.course));
      setSelected((prev) => new Set([...prev].filter((key) => keys.has(key))));
      setFilters((prev) => ({ ...prev, courses: prev.courses.filter((course) => courses.has(course)) }));
      const n = next.sessions.length;
      if (n === 0) notify('info', 'Nessuna lezione live programmata.');
      else notify('success', `${n} ${n === 1 ? 'lezione live' : 'lezioni live'} in agenda.`);
    },
    [notify],
  );

  /** Ripiego: porta la scheda su «Lezioni programmate» (se serve) e la legge tutta. */
  const readFromPage = useCallback(
    async (apiReason: string | null) => {
      const fail = (message: string) => {
        setPhase('idle');
        setError({ message, apiReason });
      };
      const tab = await resolveActiveTab();
      if (!tab?.isLms) return fail("apri una pagina dell'LMS e riprova");

      if (!isSchedulePageUrl(tab.url)) {
        setReturnUrl(tab.url);
        setPhase('navigating');
        const ready = await navigateAndWait(tab.id, SCHEDULE_PAGE_URL);
        // Riallinea il panel alla nuova pagina prima di mostrare di nuovo le viste.
        await refresh();
        if (!ready) return fail('la pagina «Lezioni programmate» non si è caricata in tempo');
      }

      setPhase('reading');
      const res = await sendToTab(tab.id, { type: 'READ_SCHEDULE_PAGE' });
      if (!res) return fail('la pagina non risponde: ricaricala e riprova');
      if (!res.ok) return fail(res.error);
      if (!res.schedule) return fail('la pagina non ha restituito le lezioni');
      setPhase('idle');
      applySchedule(res.schedule);
    },
    [applySchedule, refresh],
  );

  /**
   * «Recupera lezioni sincrone programmate»: le lezioni arrivano dall'API, senza
   * cambiare pagina. Solo se l'API non risponde si passa da soli alla pagina
   * «Lezioni programmate», che viene letta facendo scorrere tutto l'elenco.
   */
  const retrieveLessons = useCallback(async () => {
    setError(null);
    setPhase('loading');
    if (!hasExtensionApis()) {
      await sleep(700);
      setPhase('idle');
      applySchedule({ ...mockSchedule(), fetchedAt: Date.now() });
      return;
    }

    const res = await send({ type: 'FETCH_SCHEDULE' });
    if (!res) {
      // Content script non agganciato: il panel chiede già di ricaricare la pagina.
      setPhase('idle');
      return;
    }
    if (res.ok && res.schedule) {
      setPhase('idle');
      applySchedule(res.schedule);
      return;
    }

    const apiReason = res.ok ? "l'API non ha restituito le lezioni" : res.error;
    notify('warn', `L'API delle lezioni non ha risposto (${apiReason}): le leggo dalla pagina «Lezioni programmate».`);
    await readFromPage(apiReason);
  }, [send, applySchedule, notify, readFromPage]);

  const cancelRead = useCallback(() => void send({ type: 'CANCEL_TASK' }), [send]);

  const returnToPrevious = useCallback(() => {
    const url = returnUrl;
    setReturnUrl(null);
    if (!url || !hasExtensionApis()) return;
    void (async () => {
      const tab = await resolveActiveTab();
      if (tab) await chrome.tabs.update(tab.id, { url });
    })();
  }, [returnUrl]);

  const exportIcs = useCallback(
    async (sessions: readonly ScheduledSession[]) => {
      if (sessions.length === 0) return;
      const now = new Date();
      const prepared = prepareExport(sessions, registry, now.getTime(), 'ics');
      const ics = buildIcs({
        name: CALENDAR_NAME,
        now,
        events: toIcsEvents(prepared.events, LMS_CLASS_URL, reminderTriggers(reminders)),
      });
      const filename = icsFileName(filters.courses, now);
      const url = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;

      let id: number | null = null;
      if (hasExtensionApis()) {
        const res = await sendToBackground<{ ok?: boolean; id?: number; error?: string }>({
          type: 'DOWNLOAD_FILE',
          url,
          filename: `${CALENDAR_DOWNLOAD_PREFIX}${filename}`,
        });
        if (!res?.ok) {
          notify('error', `Download non riuscito: ${res?.error ?? 'nessuna risposta dal service worker'}.`);
          return;
        }
        id = res.id ?? null;
      } else {
        // Anteprima fuori da Chrome: il browser scarica il file direttamente.
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
      }

      setRegistry(prepared.registry);
      void writeStorage(EXPORTS_KEY, prepared.registry);
      setDownload({ id, filename, count: sessions.length });
      notify('success', `Calendario con ${sessions.length} ${sessions.length === 1 ? 'lezione' : 'lezioni'} scaricato.`);
    },
    [registry, reminders, filters.courses, notify],
  );

  /** Il pulsante Google apre l'evento già compilato: lo contiamo come esportato. */
  const markAddedToGoogle = useCallback((session: ScheduledSession) => {
    setRegistry((prev) => {
      const { registry: next } = prepareExport([session], prev, Date.now(), 'google');
      void writeStorage(EXPORTS_KEY, next);
      return next;
    });
  }, []);

  const toggleReminder = useCallback((id: ReminderId) => {
    setReminders((prev) => {
      const next = prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id];
      void writeStorage(REMINDERS_KEY, next);
      return next;
    });
  }, []);

  const toggleInfo = useCallback(() => {
    setInfoOpen((prev) => {
      void writeStorage(INFO_KEY, !prev);
      return !prev;
    });
  }, []);

  const toggleSelected = useCallback((key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const selectOnly = useCallback((keys: readonly string[]) => setSelected(new Set(keys)), []);
  const dismissDownload = useCallback(() => setDownload(null), []);
  const dismissError = useCallback(() => setError(null), []);

  return {
    schedule,
    phase,
    error,
    filters,
    setFilters,
    selected,
    toggleSelected,
    selectOnly,
    registry,
    reminders,
    toggleReminder,
    infoOpen,
    toggleInfo,
    download,
    dismissDownload,
    dismissError,
    returnUrl,
    returnToPrevious,
    retrieveLessons,
    cancelRead,
    exportIcs,
    markAddedToGoogle,
  };
};

export type Agenda = ReturnType<typeof useAgenda>;
