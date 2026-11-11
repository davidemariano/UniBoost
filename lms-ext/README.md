# UniBoost — estensione Chrome

Assistente allo studio per l'LMS di Universitas Mercatorum. Dalla versione 2.0
l'interfaccia vive **nel pannello laterale di Chrome** (`chrome.sidePanel`):
niente più overlay iniettato nella pagina dell'ateneo.

## Come funziona

```
┌──────────────────┐   comandi (tabs.sendMessage)   ┌───────────────────┐
│  side panel      │ ─────────────────────────────► │  content script   │
│  (React + TW)    │ ◄───────────────────────────── │  (solo DOM LMS)   │
└────────┬─────────┘   stato + log (runtime msg)    └───────────────────┘
         │ licenza, Gemini, download
         ▼
┌──────────────────┐
│ service worker   │
└──────────────────┘
```

- **`src/panel/`** — la "home base": navigazione a schede (Home, Lezioni,
  Agenda, Download, Test, Ambra, Opzioni), tema chiaro/scuro, notifiche non invasive.
  Nessun `alert()`: gli avvisi passano da toast e dal registro attività. Qui gira
  anche Gemini Nano (`src/panel/nano.ts`): la Prompt API non esiste nei worker.
- **`src/content/`** — nessuna UI: apre le sezioni, legge le pillole, riproduce
  la coda, legge le domande del test e raccoglie i link media. Pubblica lo stato
  al panel.
- **`src/background.ts`** — apre il panel al clic sull'icona, gestisce download,
  licenza Lemon Squeezy e chiamate a Gemini (la chiave resta nel worker).
- **`src/shared/`** — tipi e protocollo dei messaggi condivisi.

## Gratuito e Premium

UniBoost è freemium. Il piano gratuito comprende Home, Lezioni, Agenda, il
download delle dispense e la tutor Ambra con Gemini Nano; la licenza Lemon
Squeezy sblocca il resto.

| Funzione | Gratuito | Premium |
|---|:--:|:--:|
| Scansione, statistiche, riproduzione automatica | ✅ | ✅ |
| Elenco lezioni con titoli completi | ✅ | ✅ |
| Agenda delle lezioni live ed esportazione in .ics | ✅ | ✅ |
| Download delle dispense (PDF) | ✅ | ✅ |
| Tutor Ambra con Gemini Nano (sul dispositivo) | ✅ | ✅ |
| Tutor Ambra con Gemini Cloud (predefinito per il Premium) | — | ✅ |
| Download dei video | — | ✅ |
| Download dei sottotitoli (TXT) | — | ✅ |
| Scheda Test (ripasso guidato) | — | ✅ |

Le voci a pagamento restano visibili nel menu con un lucchetto e mostrano cosa
sbloccano: la chiave si incolla in *Opzioni → Licenza* e viene validata da
`api.lemonsqueezy.com/v1/licenses/validate`.

Il controllo non è solo grafico: il service worker verifica la licenza prima di
ogni chiamata a Gemini Cloud e prima dei download che non finiscono in
`UniBoost_Dispense/` (`FREE_DOWNLOAD_PREFIX`), così le funzioni a pagamento non
partono nemmeno se qualcuno aggira l'interfaccia. Anche `UniBoost_Calendario/`
(`CALENDAR_DOWNLOAD_PREFIX`) è libera, ma solo per i `data:text/calendar`
generati dal panel: non diventa una scorciatoia per scaricare i video.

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
programmi degli insegnamenti su unimercatorum.it (modello didattico 2025-2026) e
dalle comunicazioni d'ateneo del 2026: se cambiano, il testo sta tutto in
`SyncLessonsInfo` (`src/panel/views/AgendaView.tsx`).

## Tutor Ambra

Ambra ha due modelli. Il gratuito usa **Gemini Nano**, integrato in Chrome, che
risponde dal computer dello studente; il Premium usa di default **Gemini Cloud**
(chiave API nel service worker) e può passare a Nano. La scelta è
`Settings.tutorEngine` (`auto` | `nano` | `cloud`), risolta da
`resolveTutorEngine` (`src/shared/types.ts`): senza licenza vale sempre Nano, e i
clic di chi non ha la licenza non salvano preferenze, così chi la acquista parte
da Gemini Cloud. Stessa lezione e stesso modello: la conversazione prosegue;
cambiando modello ne parte una nuova (i messaggi restano visibili).

### Gemini Nano (gratuito)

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

### Gemini Cloud (Premium)

Le risposte arrivano **in streaming** dalla Interactions API
(`POST v1beta/interactions` con `stream: true`, modello `gemini-2.5-flash`): il
service worker legge gli eventi SSE e li inoltra al panel su una porta
long-lived, così il testo compare mentre viene generato.

La conversazione **resta sul server**: ogni risposta porta un `id` che il turno
successivo passa come `previous_interaction_id`, quindi a ogni domanda inviamo
solo la domanda, non tutta la chat né la trascrizione. Nella scheda Ambra la
catena riparte da zero solo quando cambia la pillola aperta; nella scheda Test
l'apertura porta trascrizione e quiz, le domande successive no. Se l'interazione
scade sul server (un giorno sul piano gratuito) il panel riapre da solo la
conversazione con il contesto.

Lo stile è imposto da `system_instruction` (`src/panel/ai.ts`): niente
convenevoli in apertura, niente markdown, elenchi con "•". `toPlainText`
(`src/shared/plain-text.ts`) ripulisce comunque il markdown residuo e l'eventuale
frase di cortesia, mentre `createSseParser` (`src/shared/sse.ts`) ricostruisce il
testo anche quando gli eventi arrivano spezzati a metà.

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
npm run dev     # anteprima della UI a 400px, con dati finti (nessuna API Chrome)
npm run build   # genera dist/ con manifest, panel, content script e worker
npm run lint
```

Per provarla in Chrome: `chrome://extensions` → *Modalità sviluppatore* →
*Carica estensione non pacchettizzata* → cartella `dist/`. Il clic sull'icona
apre il pannello laterale; se la pagina dell'LMS era già aperta prima
dell'installazione, il panel chiede di ricaricarla.

La chiave Gemini va in `.env` come `VITE_GEMINI_API_KEY` (viene compilata nel
service worker).

In anteprima si possono forzare piano e stato di Gemini Nano da localStorage:
`uniboost-preview-premium` = `1` e `uniboost-preview-nano` = uno fra
`downloadable`, `downloading`, `available`, `unavailable`, `disabled`,
`outdated`, `unsupported` (con `available` le risposte sono simulate).
