// ─── Funzioni da console: video e sottotitoli (solo build personale) ─────────
// La scheda Download offre solo le dispense PDF. Video e sottotitoli si
// scaricano dalla console del pannello: con un corso aperto sul portale, clic
// destro nel pannello → Ispeziona → scheda Console, poi
//
//   scaricaVideo()         Download › Media_Corsi/<Sezione>/<Pillola>.mp4
//   scaricaSottotitoli()   Download › Media_Corsi/<Sezione>/<Pillola>.txt
//
// main.tsx le installa solo se __MEDIA_TOOLS__ è vero. La build per il Chrome
// Web Store (`npm run package`) non contiene né questo file né il download dei
// media nel content script, e scripts/package.mjs lo verifica: le norme dello
// store vietano di facilitare il download di contenuti protetti da copyright e
// di nascondere funzioni nel pacchetto.

import type { LmsState } from '../shared/types';
import { hasExtensionApis, resolveActiveTab, sendToTab } from './bridge';

type Media = 'video' | 'subs';

const NAMES: Record<Media, string> = { video: 'video', subs: 'sottotitoli' };

const say = (text: string) => console.info(`[UniBoost] ${text}`);

/** Motivo per cui il download non può partire, oppure null. */
const blocker = (state: LmsState): string | null => {
  if (state.lessons.length === 0) return 'Prima esegui la scansione delle pillole dalla scheda Home.';
  if (state.task) return `È già in corso «${state.task.label}»: aspetta che finisca o annullala.`;
  return null;
};

const start = async (media: Media) => {
  if (!hasExtensionApis()) {
    say('Funziona solo nel pannello dell’estensione, non nell’anteprima di sviluppo.');
    return;
  }
  const tab = await resolveActiveTab();
  if (!tab?.isLms) {
    say('Apri un corso sul portale dell’ateneo nella scheda attiva, poi riprova.');
    return;
  }
  const current = await sendToTab(tab.id, { type: 'GET_STATE' });
  if (!current?.ok || !current.state) {
    say('Il pannello non raggiunge la pagina del portale: ricaricala e riprova.');
    return;
  }
  const reason = blocker(current.state);
  if (reason) {
    say(reason);
    return;
  }

  // Stesso comando dei vecchi pulsanti: se mancano i link dei media, il content
  // script apre le pillole una per una per raccoglierli, poi accoda i file.
  const res = await sendToTab(tab.id, { type: 'HARVEST_MEDIA', media });
  if (!res?.ok) {
    say(`Download non avviato: ${res && !res.ok ? res.error : 'la pagina del portale non risponde'}.`);
    return;
  }
  say(
    `Download dei ${NAMES[media]} avviato: avanzamento e «Annulla» nella scheda Download, file in Download › Media_Corsi. ` +
      'Lascia aperta la pagina del portale fino al termine.',
  );
  if (media === 'video') say('Solo per il tuo studio personale: i video visti offline non contano per la frequenza.');
};

const command = (media: Media) => () => {
  say(`Preparo il download dei ${NAMES[media]}…`);
  void start(media);
};

export const installConsoleTools = () => {
  Object.assign(globalThis, {
    scaricaVideo: command('video'),
    scaricaSottotitoli: command('subs'),
  });
  say('Funzioni da console: scaricaVideo(), scaricaSottotitoli().');
};
