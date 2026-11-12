// ─── Shell del side panel ────────────────────────────────────────────────────
// Il side panel è la "home base" dell'estensione: nessun elemento viene più
// iniettato nella pagina dell'LMS.

import { useCallback, useEffect, useState } from 'react';
import { CircleHelp, GraduationCap, RefreshCw, RotateCcw, School, TriangleAlert } from 'lucide-react';
import type { Settings } from '../shared/types';
import { resolveTutorEngine } from '../shared/types';
import { GROUP_INVITE } from './about';
import { hasExtensionApis, openLmsTab, readStorage, sendToTab, writeStorage } from './bridge';
import { ContactButton, GroupInvite, Signature } from './components/About';
import { GuideWizard } from './components/GuideWizard';
import { Badge, Card, EmptyState, Spinner, ToastStack } from './components/ui';
import { GUIDE_STEPS, stepOfView } from './guide';
import { useAgenda } from './hooks/useAgenda';
import { useBridge } from './hooks/useBridge';
import { useCloudAi } from './hooks/useCloudAi';
import { useGuide } from './hooks/useGuide';
import { useNano } from './hooks/useNano';
import { useSettings } from './hooks/useSettings';
import { useToasts } from './hooks/useToasts';
import type { ViewId } from './navigation';
import { NAV, navLabel } from './navigation';
import { AgendaView } from './views/AgendaView';
import { DownloadsView } from './views/DownloadsView';
import { LessonsView } from './views/LessonsView';
import { OverviewView } from './views/OverviewView';
import { TestView } from './views/TestView';
import type { ThemeChoice } from './views/SettingsView';
import { SettingsView } from './views/SettingsView';
import { TutorView } from './views/TutorView';

const THEME_KEY = 'uniboostTheme';

const version = (() => {
  try {
    return chrome?.runtime?.getManifest?.().version ?? '2.0.0';
  } catch {
    return '2.0.0';
  }
})();

export const App = () => {
  const [view, setView] = useState<ViewId>('overview');
  /** Opzioni aperte da «Collega una chiave API»: si va dritti al modello cloud. */
  const [settingsOnCloud, setSettingsOnCloud] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>('system');
  const bridge = useBridge();
  const cloud = useCloudAi();
  const { toasts, toast, dismiss } = useToasts();
  const agenda = useAgenda(bridge, toast);
  // Nella shell, come l'agenda: il download del modello resta seguito anche cambiando scheda.
  const nano = useNano(toast);
  // Al primo utilizzo si apre da sola; poi la riapre il punto interrogativo in alto.
  const guide = useGuide();
  const guideStep = guide.step === null ? null : GUIDE_STEPS[guide.step];

  // Le preferenze valgono anche per il content script, che agisce sul DOM.
  const pushSettings = useCallback((next: Settings) => {
    if (!hasExtensionApis()) return;
    void chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (tab?.id) void sendToTab(tab.id, { type: 'APPLY_SETTINGS', settings: next });
    });
  }, []);

  const { settings, update } = useSettings(pushSettings);
  const engine = resolveTutorEngine(settings.tutorEngine, cloud.config !== null);

  const go = (next: ViewId) => {
    setView(next);
    setSettingsOnCloud(false);
  };
  const openCloudSettings = () => {
    setView('settings');
    setSettingsOnCloud(true);
  };
  const switchToCloud = () => update({ tutorEngine: 'cloud' });

  useEffect(() => {
    void (async () => {
      const stored = await readStorage<ThemeChoice>(THEME_KEY);
      if (stored) setTheme(stored);
    })();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'system' ? '' : theme;
    if (theme === 'system') delete document.documentElement.dataset.theme;
  }, [theme]);

  const changeTheme = (next: ThemeChoice) => {
    setTheme(next);
    void writeStorage(THEME_KEY, next);
  };

  const { status, state } = bridge;

  const statusChip = () => {
    if (agenda.phase === 'navigating') return <Badge tone="brand">apro le lezioni live</Badge>;
    if (status === 'preview') return <Badge tone="warn">anteprima locale</Badge>;
    if (status === 'not-injected') return <Badge tone="warn">da ricaricare</Badge>;
    if (status === 'no-lms' || status === 'no-tab') return <Badge tone="neutral">non collegato</Badge>;
    if (status === 'unsupported') return <Badge tone="neutral">non supportata</Badge>;
    if (state.task) return <Badge tone="brand">{state.task.label}</Badge>;
    if (state.playback.isPlaying) return <Badge tone="play">in riproduzione</Badge>;
    return <Badge tone="play">collegato</Badge>;
  };

  const gate = () => {
    // Il ripiego dell'agenda sta ricaricando la scheda: niente «pagina da ricaricare».
    if (agenda.phase === 'navigating') {
      return (
        <Card>
          <div className="flex flex-col items-center gap-2 px-4 py-7 text-center text-[12px] text-ink-soft">
            <Spinner />
            Apro «Lezioni programmate» in questa scheda e leggo l'elenco…
          </div>
        </Card>
      );
    }
    if (status === 'loading') {
      return (
        <Card>
          <div className="flex items-center justify-center gap-2 py-6 text-[12px] text-ink-soft">
            <Spinner /> Collegamento alla pagina…
          </div>
        </Card>
      );
    }
    // Questi riquadri coprono tutte le schede, Opzioni compresa: invito e firma
    // devono stare qui per arrivare a chi studia in un altro ateneo del gruppo.
    if (status === 'unsupported') {
      return (
        <Card>
          <EmptyState
            icon={<School size={18} />}
            title={GROUP_INVITE.unsupportedTitle}
            description={GROUP_INVITE.unsupportedText}
            action={<ContactButton primary />}
          />
          <Signature />
        </Card>
      );
    }
    if (status === 'no-lms' || status === 'no-tab') {
      return (
        <Card>
          <EmptyState
            icon={<GraduationCap size={18} />}
            title="Apri il portale dell'ateneo"
            description="UniBoost lavora sulle pagine dei corsi di Universitas Mercatorum. Apri il portale e il pannello si collega da solo."
            action={
              <button type="button" className="btn btn-primary" onClick={openLmsTab}>
                Vai al portale
              </button>
            }
          />
          <GroupInvite />
          <Signature />
        </Card>
      );
    }
    if (status === 'not-injected') {
      return (
        <Card>
          <EmptyState
            icon={<TriangleAlert size={18} />}
            title="Pagina da ricaricare"
            description="L'estensione è stata installata o aggiornata dopo l'apertura di questa pagina: ricaricala per collegare il pannello."
            action={
              <button type="button" className="btn btn-primary" onClick={bridge.reload}>
                <RotateCcw size={14} /> Ricarica la pagina
              </button>
            }
          />
        </Card>
      );
    }
    return null;
  };

  const blocked = gate();
  const isTutor = view === 'tutor';

  return (
    <div className="relative flex h-full flex-col bg-canvas">
      {/* Intestazione e contenuto: la guida si apre sopra di loro e lascia in vista il menu. */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <header
          inert={guideStep !== null}
          className="flex flex-shrink-0 items-center gap-2.5 border-b border-line bg-surface px-3 py-2.5"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-on-brand">
            <GraduationCap size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h1 className="text-[14px] leading-none font-extrabold tracking-tight text-ink">UniBoost</h1>
            </div>
            <p className="mt-1 line-clamp-2 text-[10.5px] leading-snug text-ink-faint" title={state.courseName}>
              {state.courseName || 'Assistente allo studio universitario'}
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-1">
            {statusChip()}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void bridge.refresh()}
              aria-label="Aggiorna collegamento"
              title="Aggiorna collegamento"
            >
              <RefreshCw size={13} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => guide.open(stepOfView(view))}
              aria-label={`Guida della scheda ${navLabel(view)}`}
              title={`Guida: come funziona la scheda ${navLabel(view)}`}
            >
              <CircleHelp size={14} />
            </button>
          </div>
        </header>

        <main
          inert={guideStep !== null}
          className={`min-h-0 flex-1 px-2.5 py-2.5 ${isTutor && !blocked ? 'overflow-hidden' : 'overflow-y-auto'}`}
        >
          {blocked ?? (
            <>
              {view === 'overview' && (
                <OverviewView
                  bridge={bridge}
                  settings={settings}
                  onSettings={update}
                  onOpenLessons={() => go('lessons')}
                  notify={toast}
                />
              )}
              {view === 'lessons' && <LessonsView bridge={bridge} notify={toast} />}
              {view === 'agenda' && <AgendaView agenda={agenda} />}
              {view === 'downloads' && <DownloadsView bridge={bridge} notify={toast} />}
              {view === 'test' && (
                <TestView
                  bridge={bridge}
                  engine={engine}
                  cloud={cloud.config}
                  nano={nano}
                  notify={toast}
                  onOpenTutor={() => go('tutor')}
                  onUseCloud={switchToCloud}
                  onConfigureCloud={openCloudSettings}
                />
              )}
              {view === 'tutor' && (
                <TutorView
                  bridge={bridge}
                  engine={engine}
                  cloud={cloud.config}
                  settings={settings}
                  onSettings={update}
                  nano={nano}
                  notify={toast}
                  onConfigureCloud={openCloudSettings}
                />
              )}
              {view === 'settings' && (
                <SettingsView
                  settings={settings}
                  onSettings={update}
                  engine={engine}
                  cloud={cloud}
                  nano={nano}
                  scrollToCloud={settingsOnCloud}
                  onOpenTutor={() => go('tutor')}
                  theme={theme}
                  onTheme={changeTheme}
                  guide={guide}
                  notify={toast}
                  version={version}
                />
              )}
            </>
          )}
        </main>

        {guide.step !== null && guideStep && (
          <GuideWizard
            step={guide.step}
            acceptedAt={guide.acceptedAt}
            showOnStartup={guide.showOnStartup}
            onStep={guide.goTo}
            onAccept={guide.accept}
            onClose={guide.close}
            onShowOnStartup={guide.setShowOnStartup}
          />
        )}
      </div>

      {/* Con la guida aperta il menu resta visibile ma inerte: si illumina la scheda di cui parla il passo. */}
      <nav
        inert={guideStep !== null}
        className="flex flex-shrink-0 items-stretch gap-1 border-t border-line bg-surface px-1.5 py-1.5"
      >
        {NAV.map(({ id, label, icon: Icon }) => {
          const look = guideStep
            ? guideStep.view === id
              ? 'nav-item-active nav-item-spotlight'
              : 'opacity-40'
            : view === id
              ? 'nav-item-active'
              : '';
          return (
            <button
              key={id}
              type="button"
              className={`nav-item ${look}`}
              onClick={() => go(id)}
              aria-current={view === id ? 'page' : undefined}
              title={label}
            >
              <Icon size={16} />
              {label}
            </button>
          );
        })}
      </nav>

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  );
};
