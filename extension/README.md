# UniBoost — estensione Chrome

Assistente allo studio per l'LMS delle piattaforme del Gruppo Multiversity.
Dalla versione 2.0 l'interfaccia vive **nel pannello laterale di Chrome**
(`chrome.sidePanel`): niente più overlay iniettato nella pagina dell'ateneo.

## Piattaforme del gruppo

Testi, guida e avvertenze parlano del Gruppo Multiversity e valgono per tutti i
suoi atenei. Gli host, invece, per ora sono solo quelli verificati
(`*.mercatorum.multiversity.click`): per attivare l'estensione sulla piattaforma
di un altro ateneo vanno aggiunti i suoi host in tre punti:

- `manifest.json`: `host_permissions` (LMS e server dei video) e
  `content_scripts.matches` (LMS);
- `LMS_HOST` in `src/shared/messages.ts`, che oggi è un solo host: con più
  piattaforme `isLmsUrl` / `parseLmsUrl` devono accettarli tutti, e `LMS_URL`
  (pulsante «Vai al portale», link nel calendario) va ricavato dalla scheda aperta;
- `SESSIONS_URL` in `src/content/agenda.ts` (API delle lezioni live).

Il nome della piattaforma (`platformName`) si legge dal titolo della pagina e fa
da primo livello delle chiavi in storage, quindi i dati di atenei diversi restano
separati; «Gruppo Multiversity» è solo il valore di ripiego.

**Invito agli altri atenei.** Quando la scheda non è l'LMS supportato, il
riquadro «non collegato» copre tutte le schede, Opzioni compresa: è l'unica cosa
che vede uno studente di un altro ateneo, quindi l'invito a contattare l'autore
sta lì (`GroupInvite`, sotto «Vai al portale»). Se la scheda è già su un'altra
piattaforma del gruppo (`isOtherGroupPlatformUrl` in `src/shared/messages.ts`:
`*.multiversity.click` non di Mercatorum, `unipegaso.it`, `uniroma5.it`), lo stato
del collegamento è `unsupported` e il riquadro diventa «La tua piattaforma non è
ancora supportata», con il contatto in evidenza. Il riconoscimento è un'ipotesi
sui domini e sceglie solo il messaggio. Quando un ateneo viene supportato, i suoi
host vanno tolti da lì.

## Informazioni sull'autore

L'ultima card di *Opzioni* («Informazioni») presenta l'autore: ruolo, perché è
nato UniBoost, «Come lo usavo io» (richiudibile), l'invito agli altri atenei, il
link a davidemariano.it e la versione. I testi stanno in `src/panel/about.ts`,
l'interfaccia in `src/panel/components/About.tsx`; nel riquadro «non collegato»
una riga di firma (`Signature`) porta allo stesso sito. «Come lo usavo io»
descrive il metodo dell'autore, non funzioni dell'estensione: UniBoost non cambia
la velocità dei video, e podcast e flashcard si fanno con Gemini Notebook.

## Come funziona

```
┌──────────────────┐   comandi (tabs.sendMessage)   ┌───────────────────┐
│  side panel      │ ─────────────────────────────► │  content script   │
│  (React + TW)    │ ◄───────────────────────────── │  (solo DOM LMS)   │
└────────┬─────────┘   stato + log (runtime msg)    └───────────────────┘
         │ modello cloud, download
         ▼
┌──────────────────┐
│ service worker   │
└──────────────────┘
```

- **`src/panel/`** — la "home base": navigazione a schede (Home, Lezioni,
  Agenda, Download, Test, Ambra, Opzioni), guida al primo utilizzo, tema
  chiaro/scuro, notifiche non invasive. Nessun `alert()`: gli avvisi passano da toast e dal registro attività. Qui gira
  anche Gemini Nano (`src/panel/nano.ts`): la Prompt API non esiste nei worker.
- **`src/content/`** — nessuna UI: apre le sezioni, legge le pillole, riproduce
  la coda, legge le domande del test e raccoglie i link media. Pubblica lo stato
  al panel.
- **`src/background.ts`** — apre il panel al clic sull'icona, gestisce i download
  e le chiamate al modello cloud collegato dallo studente (adattatori in `src/cloud/`).
- **`src/shared/`** — tipi e protocollo dei messaggi condivisi.

## Tutto gratuito

Non c'è più una licenza: scansione e riproduzione automatica, lezioni, agenda,
download delle dispense, scheda Test e tutor Ambra sono disponibili per tutti,
senza lucchetti né inviti all'acquisto. Il service worker non controlla più
nulla prima dei download; al primo avvio dopo l'aggiornamento cancella dallo
storage `is_premium` e `lemon_license` lasciati dalle versioni precedenti.

L'unica scelta riguarda il modello di Ambra: di base **Gemini Nano**, sul
computer dello studente e senza costi; in alternativa un **modello cloud** con
la chiave API dello studente (vedi sotto). Nessuna chiave è inclusa
nell'estensione.

## Guida al primo utilizzo

Al primo avvio il pannello apre una guida a passi: interfaccia in
`src/panel/components/GuideWizard.tsx`, testi in `src/panel/guide.ts`, stato in
`src/panel/hooks/useGuide.ts`.

1. **Avvertenze.** UniBoost è uno strumento di supporto agli studenti per
   migliorare produttività e studio; la responsabilità dell'uso della piattaforma
   resta dello studente. Finché non le accetta («Ho letto e accetto») la guida non
   si chiude e il resto del pannello è inerte. L'accettazione si salva con la
   versione del testo (`DISCLAIMER_VERSION`): aumentandola, la guida si riapre e
   le chiede di nuovo. Lo stesso testo (`DISCLAIMER`) è in *Opzioni → Avvertenze*,
   con la data di accettazione.
2. **Un passo per ogni scheda del menu**, nello stesso ordine della barra
   (`src/panel/navigation.ts`): mentre il passo ne parla, la scheda si illumina
   nel menu in basso, che resta visibile ma inerte. Il passo *Download* spiega che
   i file servono a studiare offline e che divulgarli è vietato, con un esempio
   di norma (`MATERIAL_RULE`); la scheda Download ripete l'avviso in cima, in
   forma generica.
3. **Chiusura**, con l'interruttore «Mostra la guida all'avvio».

La guida si chiude in ogni momento con «Chiudi» o Esc, e le frecce cambiano passo.
Il punto interrogativo nell'intestazione la riapre sulla scheda in cui ci si trova.
In *Opzioni → Guida* ci sono «Mostra la guida all'avvio» (spenta di base: dopo il
primo utilizzo la guida non si riapre da sola) e «Rivedi la guida dall'inizio».
Lo stato sta in `uniboostGuide` (`{ showOnStartup, accepted: { version, at } }`),
fuori da `uniboostSettings` perché al content script non serve; «Elimina i dati
dei corsi» non lo tocca.

**Fonte del divieto.** Ogni ateneo del Gruppo Multiversity ha i propri
regolamenti, quindi i testi rivolti allo studente parlano di «regolamenti
d'Ateneo» in generale. Come esempio, nella fonte del passo *Download*, la guida
cita l'unico regolamento verificato, quello di Universitas Mercatorum, senza
attribuirlo al gruppo: art. 4, secondo comma, del «Regolamento in materia di
disciplina degli studenti e di svolgimento degli esami di profitto in modalità
on-line» (emanato con D.R. n. 356 del 9/07/2025):

> È altresì vietato registrare, produrre o divulgare immagini o qualsiasi
> materiale digitale, video o audio inerenti a eventi, lezioni, spazi e persone
> relativi all'Università, senza esplicita autorizzazione degli interessati o
> dell'Università, ad eccezione degli eventi aperti al pubblico esterno secondo
> gli usi consentiti dalla legge.

Le sanzioni vanno dall'ammonimento fino, per condotte reiterate o lesive della
dignità dei soggetti registrati, alla sospensione da uno o più esami per una
sessione o alla perdita delle sessioni d'esame da un mese a due anni. Il
Contratto con lo studente 2025/2026 di Mercatorum non ha una clausola propria:
all'art. 3.2 impegna lo studente al rispetto dei regolamenti d'Ateneo, pubblicati
su unimercatorum.it/ateneo/documenti-ufficiali. Se il regolamento cambia, o se si
vuole citare quello di un altro ateneo del gruppo, si aggiornano `MATERIAL_RULE`
e il passo *Download* in `src/panel/guide.ts`.

## Agenda della didattica sincrona

La scheda **Agenda** raccoglie le lezioni live programmate di tutti i corsi e le
esporta in un file `.ics` per Google Calendar, Calendario di Apple o Outlook.
Niente parte da solo: si filtra per corso (anche più di uno) e per periodo, si
selezionano le lezioni una a una oppure in blocco («Tutte», «Solo nuove») e il
file si scarica solo con il pulsante.

1. **API, dalla pagina stessa.** Il pulsante «Recupera lezioni sincrone
   programmate» fa chiamare al content script (`src/content/agenda.ts`)
   `lms-api.prod.mercatorum.multiversity.click/student/class/sessions?status=scheduled`,
   con `offset` a passi di 10. La risposta è
   `{ data: { data: [...], limit, offset, total_records }, code }`, dove
   `total_records` conta le lezioni della pagina, non il totale: ci si ferma alla
   prima pagina con meno di `limit` lezioni (o vuota, o ripetuta; tetto 60
   pagine). Di ogni lezione servono `name_class`, `start_class` / `end_class` (ISO
   in UTC) e `courses[].title` (`rowFromApi` in `src/shared/agenda.ts`). La
   richiesta parte con l'origine dell'LMS, quindi con lo stesso CORS della SPA e
   senza nuovi permessi nel manifest.
2. **Token.** L'API vuole l'`Authorization: Bearer …` della SPA.
   `src/content/auth.ts` cerca i JWT ancora validi in localStorage, sessionStorage,
   cookie e, solo se serve, IndexedDB, senza dipendere dal nome della chiave;
   scarta quelli scaduti e i refresh token, prova i candidati in ordine e tiene il
   primo che l'API accetta. Il token non viene salvato né registrato.
3. **Ripiego automatico.** Se l'API non risponde, il panel lo segnala e porta la
   scheda su `/class?caller=scheduled`: l'elenco viene fatto scorrere finché per
   due giri non arrivano righe nuove e ogni riga si interpreta dai testi (giorno,
   mese, anno, «Inizio», «Fine», corso, titolo), agganciandosi alle etichette e non
   alle classi Tailwind (`src/content/dom.ts`). Lo stato vive in `useAgenda`,
   nella shell, perché la pagina si ricarica e il panel smonta per un momento le
   viste. Dopo la lettura si può tornare alla pagina di prima; la scansione delle
   pillole del corso va ripetuta.
   Per entrambe le fonti la chiave è corso + titolo, così una lezione resta la
   stessa anche se l'ateneo ne sposta l'orario («DS11» resta «DS11»); se un titolo
   si ripete nello stesso corso entra nella chiave anche l'inizio
   (`sessionsFromRows`).
4. **File .ics** (`src/shared/ics.ts`, RFC 5545): CRLF, righe ripiegate a 75 byte
   senza spezzare i caratteri multibyte, orari in UTC. Titolo «Corso – Lezione»,
   link `lms.mercatorum.multiversity.click/class` in luogo, URL e descrizione (con
   il promemoria del test di fine lezione), promemoria 1 giorno e 1 ora prima
   (modificabili). Google Calendar di norma ignora i promemoria dei file
   importati: la vista lo ricorda dopo il download, con i link per crearne uno
   dedicato e per l'importazione.
5. **Già esportate.** `uniboostAgendaExports` ricorda UID e orari di ogni lezione
   esportata: la vista segnala «esportata» e «orario cambiato», «Solo nuove»
   seleziona le lezioni da esportare e, riesportando, l'UID resta lo stesso mentre
   `SEQUENCE` cresce, così il calendario aggiorna l'evento invece di duplicarlo.

Il pulsante con il calendario su ogni riga apre l'evento già compilato su Google
Calendar (`calendar/render?action=TEMPLATE`), senza file né accesso all'account.

Il riquadro «Perché seguire le lezioni live» (richiudibile, la scelta resta
salvata) spiega formazione, confronto con i docenti e punti premiali: fino a 2
per insegnamento, 1 dalle web conference (0,5 per ogni test di fine lezione
superato con almeno 4 risposte su 5) e 1 dall'elaborato. Le regole vengono dai
programmi degli insegnamenti di Universitas Mercatorum (unimercatorum.it, modello
didattico 2025-2026) e dalle sue comunicazioni del 2026: per gli altri atenei del
Gruppo Multiversity non sono verificate, e la nota in fondo al riquadro avverte
che possono variare da un ateneo all'altro. Se cambiano, il testo sta tutto in
`SyncLessonsInfo` (`src/panel/views/AgendaView.tsx`).

## Tutor Ambra

Ambra ha due modelli. Di base usa **Gemini Nano**, integrato in Chrome, che
risponde dal computer dello studente. In alternativa lo studente collega in
*Opzioni → Modello cloud* la propria chiave API di **Google Gemini**, **OpenAI** o
**Anthropic Claude** e sceglie il modello. La scelta è `Settings.tutorEngine`
(`auto` | `nano` | `cloud`), risolta da `resolveTutorEngine`
(`src/shared/types.ts`): senza chiave vale sempre Nano; con una chiave collegata
`auto` usa il modello cloud, e collegarne una imposta `cloud`. Il selettore in
cima ad Ambra passa dall'uno all'altro. Stessa lezione e stesso modello: la
conversazione prosegue; cambiando modello ne parte una nuova (i messaggi restano
visibili).

### Gemini Nano (predefinito)

Prompt API di Chrome (`LanguageModel`), stabile nelle estensioni da Chrome 138 e
esposta solo alle finestre: vive nel side panel, non nel service worker.

1. **Attivazione con un clic.** `checkNano()` traduce `LanguageModel.availability()`
   negli stati della guida. Se il modello è `downloadable`, il pulsante «Attiva
   Gemini Nano» chiama `downloadNano()` direttamente nel gestore del clic: Chrome
   avvia il download solo durante un gesto dell'utente. L'avanzamento arriva da
   `monitor` / `downloadprogress`; `useNano` vive nella shell, così il download
   resta seguito anche cambiando scheda, e a fine download compare un toast.
2. **Guida passo passo** (`src/panel/components/NanoSetup.tsx`) negli altri casi:
   browser non Chrome o mobile, Chrome precedente alla 138
   (`chrome://settings/help`), API spenta (`chrome://flags/#prompt-api-for-gemini-nano`
   e `#optimization-guide-on-device-model`, con «Enabled BypassPerfRequirement»
   per i computer al limite; `chrome://policy` sui computer gestiti), requisiti
   non soddisfatti (`chrome://on-device-internals` per il motivo esatto). I
   pulsanti «Apri» usano `chrome.tabs.create`, perché le pagine `chrome://` non si
   aprono dai link; se non riesce, l'indirizzo viene copiato.
   Requisiti di Chrome: Windows 10/11, macOS 13+, Linux o Chromebook Plus; 22 GB
   liberi sul disco del profilo (sotto i 10 GB il modello viene rimosso); GPU con
   più di 4 GB di VRAM oppure 16 GB di RAM e 4 core; rete senza limiti per il
   primo download.
3. **Italiano.** Le lingue ufficiali sono `en`, `ja`, `es`, `de`, `fr` (doc di
   ottobre 2026): chiedendo `it`, `availability()` risponde `unavailable` (verificato
   su Chrome 157) anche dove il modello funziona. `checkNano()` prova prima con
   `it` e, se non è supportato, ripiega sulla richiesta senza lingua; quando
   Chrome aggiungerà l'italiano verrà dichiarato da solo. La UI avvisa che qualche
   risposta può essere imprecisa.
4. **Contesto.** La finestra è piccola, ma Chrome non scarta mai il prompt di
   sistema: trascrizione e dispensa vanno lì, ritagliate da `buildNanoSystem`
   (`src/shared/prompts.ts`) entro il 45% di `contextWindow`, misurato con
   `measureContextUsage` (con ripiego sui vecchi `inputQuota` /
   `measureInputUsage`). Quando la sessione si riempie Chrome scarta gli scambi più
   vecchi, non la lezione. Se il pannello si chiude, la memoria si ricostruisce
   dai messaggi della conversazione (`since`), entro il 25% della finestra e
   senza le risposte fallite. La nota sotto la chat dice cosa è entrato
   («trascrizione (estratto)»).

### Modello cloud con la chiave dello studente

**Configurazione** (`src/panel/components/CloudAiSettings.tsx`, catalogo in
`src/shared/ai-providers.ts`): fornitore, chiave API (nascosta, con «Crea una
chiave» verso la console del fornitore) e modello, con suggerimenti che dopo la
verifica diventano l'elenco reale dei modelli della chiave. «Verifica e collega»:

1. chiede a Chrome il permesso per l'host del fornitore: i tre host sono in
   `optional_host_permissions`, quindi chi usa solo Nano non concede nulla. La
   richiesta parte nel gestore del clic, prima di ogni `await`;
2. verifica la chiave elencando i modelli (`AI_LIST_MODELS` al service worker) e
   controlla che il modello scelto sia tra questi;
3. salva `{ provider, model, apiKey }` in `uniboostCloudAi` (`chrome.storage.local`,
   mai sincronizzato). Sta fuori da `uniboostSettings` perché quelle preferenze
   vengono inoltrate al content script: la chiave non deve arrivarci.

«Rimuovi» cancella la chiave e restituisce il permesso dell'host; Ambra torna a
Gemini Nano. La UI avvisa che con il modello cloud domanda, trascrizione e
dispensa vengono inviate al fornitore, e che i costi li addebita il fornitore.

**Service worker** (`src/cloud/`): legge la configurazione a ogni richiesta e
inoltra al panel il testo in streaming su una porta long-lived. Un adattatore per
fornitore:

| Fornitore | API | Conversazione |
|---|---|---|
| Google Gemini | Interactions API (`v1beta/interactions`), SSE | sul server: `previous_interaction_id` |
| OpenAI | Responses API (`v1/responses`), SSE | sul server: `previous_response_id` |
| Anthropic Claude | Messages API con `@anthropic-ai/sdk` | nel worker: `chrome.storage.session`, ultime 12 conversazioni |

A ogni domanda il panel invia solo la domanda; la prima porta trascrizione e
dispensa. Per Claude il worker rimanda la cronologia completa (risposte comprese,
blocchi di ragionamento inclusi, così com'erano) con `cache_control` sul prompt,
così dal secondo turno trascrizione e dispensa si leggono dalla cache. Sui modelli
Claude di ultima generazione chiede `effort: "low"` e, dove supportato, attiva
`fallbacks: "default"` (beta `server-side-fallback-2026-07-01`): se un filtro di
sicurezza rifiuta la richiesta l'API la ripete su un altro modello; un rifiuto
senza testo diventa un messaggio d'errore. La chiave viaggia come
`Authorization: Bearer`, come fa l'SDK 1.x.

Gli id restituiti al panel sono `fornitore|modello|id` (`formatThreadId`): se la
conversazione è stata aperta con un altro fornitore o modello, o è scaduta sul
server, o il browser è stato riavviato (Claude), il worker risponde con
`retryWithoutState` e il panel la riapre da solo con il contesto.

Lo stile è imposto dalle istruzioni di sistema (`src/shared/prompts.ts`): niente
convenevoli in apertura, niente markdown, elenchi con "•". `toPlainText`
(`src/shared/plain-text.ts`) ripulisce comunque il markdown residuo e l'eventuale
frase di cortesia, mentre `createSseParser` (`src/shared/sse.ts`) ricostruisce gli
eventi anche quando arrivano spezzati a metà o con `\r\n`.

## Test di fine lezione

UniBoost **non risponde al posto dello studente**: l'esecuzione automatica del
quiz è stata rimossa (il player salta le pillole di tipo test).

La scheda **Test** fa un'altra cosa: Ambra apre il test, ne legge le domande e
prepara un ripasso della lezione che copre ogni concetto necessario, senza mai
indicare l'opzione corretta né citare le lettere A/B/C/D.

1. `src/content/transcripts.ts` memorizza in locale il testo dei sottotitoli di
   tutte le pillole video della materia (`uniboostTranscripts`). La scheda resta
   bloccata finché la memorizzazione non è completa.
2. L'unità è **la lezione**, non la pillola: il "Test di fine lezione" non compare nell'elenco
   delle pillole, è il pulsante *Esegui* dentro la pagina della lezione (subito prima del download
   delle dispense). La scheda elenca quindi le lezioni del corso; il ripasso si basa sulle
   trascrizioni di tutte le pillole di quella lezione ed è intestato al suo titolo — lo stesso con
   cui vengono nominate le dispense.
3. `src/content/quiz.ts` apre la lezione da una sua pillola (la pillola del test se esiste,
   altrimenti un video), mette in pausa il video, attende il pulsante *Esegui* fino a 12 secondi e
   legge domande e opzioni dal DOM con `MutationObserver`, perché il test arriva in modo asincrono.
   Le classi Vue `data-v-*` non sono usate come selettori e la risposta selezionata **non viene mai
   estratta**, così il modello non può scambiarla per la soluzione. Se il pulsante non c'è, quella
   lezione non prevede il test e la scheda lo dice.
4. `src/shared/prompts.ts` compone il prompt (lezione, elenco delle pillole, trascrizione,
   domande); il ripasso e le domande di approfondimento restano in `uniboostTestPrep`.
5. Scrive il ripasso il modello in uso per Ambra. Con Gemini Nano la trascrizione di una
   lezione intera non entra nella finestra: `buildNanoTestSystem` tiene i brani con più
   concetti in comune con domande e opzioni (`excerptForQuiz`), nell'ordine della lezione,
   e la scheda lo segnala sotto il ripasso. Le domande di approfondimento con Nano
   ripartono dal ripasso salvato (`buildNanoTestFollowupSystem`).

Non tutte le lezioni hanno un test: se il pulsante *Esegui* manca, la scheda lo
segnala e passa oltre.

## Titoli completi

`src/content/dom.ts` è l'unico punto che legge il markup dell'ateneo.
`readFullTitle()` prende la prima riga utile della pillola (scartando durata e
percentuale) e, se il markup la mostra accorciata con i puntini di sospensione,
recupera la versione integrale dagli attributi `title` / `aria-label` /
`data-*`, tenendo il candidato più lungo coerente con il testo visibile.
Il panel manda i titoli a capo invece di troncarli, e i nomi dei file vengono
accorciati (a 120 caratteri) solo dove il filesystem lo impone.

## Colori

Palette unica per tutta l'interfaccia (`src/panel/styles.css`):

| | | |
|---|---|---|
| `#ccd5ae` tea green | `#e9edc9` beige | `#fefae0` cornsilk |
| `#faedcd` papaya whip | `#d4a373` light bronze | |

Ogni accent è uno di questi colori a intensità diversa: la tinta resta la stessa,
cambiano luminosità e saturazione (bronzo per le azioni primarie, verde per la
riproduzione, beige per il tutor, ambra per avvisi ed errori). Il tema scuro usa
il bronzo scurito come base. Il testo sui fondi pieni passa dai token
`--color-on-brand`, `--color-on-play` e `--color-on-danger` (bianco nel tema
chiaro, bruno quasi nero in quello scuro): ogni coppia testo/fondo resta sopra
4.5:1 in entrambi i temi.

## Sviluppo

```bash
npm install
npm run dev           # anteprima della UI a 400px, con dati finti (nessuna API Chrome)
npm run build         # build personale in dist/: manifest, panel, content script e worker
npm run build:store   # build per il Chrome Web Store in dist-store/ (la usa npm run package)
npm run lint
```

Per provarla in Chrome: `chrome://extensions` → *Modalità sviluppatore* →
*Carica estensione non pacchettizzata* → cartella `dist/`. Il clic sull'icona
apre il pannello laterale; se la pagina dell'LMS era già aperta prima
dell'installazione, il panel chiede di ricaricarla.

### Video e sottotitoli: solo dalla console della build personale

La scheda Download offre solo le dispense PDF. Il download di video e
sottotitoli resta nella build personale (`dist/` e `npm run dev`), senza
pulsanti: si avvia dalla console del pannello.

1. Apri un corso sul portale, apri il pannello ed esegui la scansione delle pillole.
2. Clic destro nel pannello → *Ispeziona* → scheda *Console*.
3. `scaricaVideo()` salva i video in `Download/Media_Corsi/<Sezione>/<Pillola>.mp4`;
   `scaricaSottotitoli()` salva nelle stesse cartelle i sottotitoli in testo
   semplice (`.txt`, oppure il `.vtt` originale se la conversione non riesce).

Se mancano i link dei media, il content script apre le pillole una per una per
raccoglierli: la pagina del portale va lasciata aperta. Avanzamento e «Annulla»
compaiono nella scheda Download. Le funzioni sono in
`src/panel/console-tools.ts`, le installa `src/panel/main.tsx` e usano il comando
`HARVEST_MEDIA`.

La build per lo store (`npm run package`, cioè `vite build --mode store`) non
le contiene. `__MEDIA_TOOLS__` (`define` in `vite.config.ts`) lì vale `false`:
spariscono l'installazione delle funzioni e il ramo `HARVEST_MEDIA` del content
script, con `harvestAndDownload`. `scripts/package.mjs` si ferma se nel
pacchetto trova `scaricaVideo`, `scaricaSottotitoli`, `HARVEST_MEDIA` o
`Media_Corsi`. Togliere solo i pulsanti non basterebbe: le norme dello store
vietano di facilitare il download non autorizzato di contenuti protetti da
copyright e anche di nascondere funzioni nel pacchetto.

Nel codice non c'è nessuna chiave: il modello cloud usa quella che lo studente
inserisce in Opzioni. Il file `.env` non serve più.

In anteprima si può forzare lo stato di Gemini Nano da localStorage:
`uniboost-preview-nano` = uno fra `downloadable`, `downloading`, `available`,
`unavailable`, `disabled`, `outdated`, `unsupported` (con `available` le risposte
sono simulate). La verifica della chiave in anteprima non usa la rete: accetta
qualsiasi chiave e propone i modelli suggeriti.

Allo stesso modo `uniboost-preview-bridge` = uno fra `no-lms`, `unsupported`,
`not-injected` mostra il riquadro di quel collegamento mancato al posto dei dati
finti.

`uniboost-preview-showcase` = `1` è la «vetrina» usata per gli screenshot: badge
«collegato», corso senza l'etichetta d'anteprima, risposta simulata di Ambra
senza la nota finale e con la nota sul contesto letto (`isShowcase` in
`src/panel/mock.ts`).

## Pubblicazione sul Chrome Web Store

```bash
npm run package        # build per lo store (dist-store/) + release/uniboost-<versione>.zip
npm run store:assets   # rifà catture del pannello, screenshot e immagini promozionali
```

Questa cartella contiene solo ciò che serve a costruire l'estensione: scheda
dello store, sito e logo sorgente stanno nella radice del repository.

Lo zip si fa sempre con `npm run package`, mai da `dist/`, la build personale
con le funzioni da console. Per provare la versione dello store, carica
`dist-store/` come estensione non pacchettizzata, dopo aver disattivato quella
personale: due copie attive si contenderebbero la pagina del portale.

- **`../store/`** (radice del repository): testi per la dashboard (`listing.md`), icona, screenshot
  1280×800, tile promozionali e la procedura passo passo (`../store/README.md`),
  compresi i rischi di revisione.
- **`../uniboost/`** (radice del repository): pagina di presentazione (`index.html`) e informativa sulla
  privacy (`privacy.html`), statiche e senza risorse esterne, da pubblicare
  online prima dell'invio. Dopo il primo caricamento del pacchetto va impostato
  `STORE_URL` in fondo a `index.html`. Le icone sono di Lucide, inserite nella
  pagina come sprite SVG.
- **`scripts/store-assets.mjs`** avvia l'anteprima in modalità vetrina con
  Gemini Nano «pronto», nasconde la Prompt API (Chrome la espone anche alle
  pagine: Ambra chiederebbe il modello vero e Chrome lo scaricherebbe), fotografa
  ogni scheda in tema chiaro e scuro con Chrome headless e compone le immagini
  dai modelli in `../store/templates/` (logo da `../brand/`).

Se cambiano i dati trattati o i permessi, vanno aggiornati insieme
`../uniboost/privacy.html`, le pratiche sulla privacy nella dashboard e, dal 2026, un
avviso nell'estensione prima che il cambiamento abbia effetto.
