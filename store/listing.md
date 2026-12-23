# Testi per la dashboard del Chrome Web Store

Tutto ciò che va incollato nei campi della dashboard, nell'ordine in cui compaiono.
La scheda pubblica è in italiano; i campi letti solo dai revisori di Google
(scopo unico, motivazioni dei permessi, istruzioni di test) sono in inglese, la
lingua in cui lavora il team di revisione.

Il sito (cartella `uniboost/`) è pubblicato su `https://davidemariano.it/projects/uniboost`.

---

## 1. Scheda dello store (Store listing)

**Nome** e **riepilogo** arrivano dal manifest e non si modificano qui:

- Nome: `UniBoost – Assistente allo studio universitario`
- Riepilogo (125 caratteri su 132): `Pannello di studio per i corsi di Universitas Mercatorum: videolezioni in ordine, lezioni live nel calendario e una tutor IA.`

**Categoria:** Produttività → Istruzione (Education)

**Lingua:** Italiano

**Descrizione dettagliata** (testo semplice, senza markdown):

```text
UniBoost è un assistente allo studio per gli studenti di Universitas Mercatorum: vive nel pannello laterale di Chrome, accanto al portale dei corsi, e ti aiuta a seguire le videolezioni, a organizzare le lezioni live e a ripassare con una tutor IA.

COME FUNZIONA
1. Apri un corso sul portale dell'ateneo, con il tuo account.
2. Clicca l'icona di UniBoost: il pannello si apre accanto alla pagina e si collega da solo.
3. Parti dalla scheda Home con «Scansiona le pillole». Al primo avvio una breve guida ti presenta ogni scheda.

LE SCHEDE DEL PANNELLO
• Home: il corso a colpo d'occhio. Scansione delle pillole, riproduzione nell'ordine del corso (tutte, solo quelle da completare o solo i video), durata totale, tempo che resta e avanzamento. I test di fine lezione vengono saltati: li sostieni tu.
• Lezioni: tutte le pillole sezione per sezione, con i titoli completi, ricerca e filtri. Apri una pillola sul portale con un clic o riparti da lì.
• Agenda: recupera le lezioni live programmate di tutti i tuoi corsi, filtrale per corso e periodo ed esportale in un file .ics per Google Calendar, Calendario di Apple o Outlook, con i promemoria. Riesportando, gli eventi si aggiornano invece di duplicarsi.
• Download: salva tutte le dispense PDF del corso, con il titolo della sezione nel nome del file, per studiare anche offline. Solo per il tuo studio personale: i regolamenti d'Ateneo vietano di divulgare il materiale delle lezioni.
• Test: Ambra legge le domande del test di fine lezione e ti prepara un ripasso di tutta la lezione, senza mai indicare la risposta corretta.
• Ambra: la tutor IA che conosce la lezione aperta. Chiarimenti, riassunti e domande di verifica.
• Opzioni: tema chiaro o scuro, guida, modello di Ambra e cancellazione dei dati locali.

AMBRA: GEMINI NANO O LA TUA CHIAVE
Di base Ambra usa Gemini Nano, l'intelligenza artificiale integrata in Chrome: è gratuita e risponde dal tuo computer (serve Chrome 138 o successivo su un computer compatibile). In alternativa puoi collegare in Opzioni la tua chiave API di Google Gemini, OpenAI o Anthropic Claude: in quel caso domande e materiale della lezione vengono inviati al fornitore che hai scelto, che addebita i costi sulla tua chiave.

PRIVACY
• Nessun account e nessun server dello sviluppatore: UniBoost non raccoglie, non vende e non condivide i tuoi dati, e non usa statistiche né tracciamento.
• Struttura dei corsi, sottotitoli, conversazioni e preferenze restano nel tuo browser. Li elimini da Opzioni o disinstallando l'estensione.
• Dal tuo computer escono solo le richieste al portale dell'ateneo e, se colleghi una chiave, quelle al fornitore IA che hai scelto.
Informativa completa: https://davidemariano.it/projects/uniboost/privacy.html

USO RESPONSABILE
UniBoost è uno strumento di supporto allo studio: non sostituisce l'impegno personale né la frequenza, che si registra guardando le pillole sul portale. L'uso della piattaforma resta sotto la tua responsabilità, nel rispetto del contratto con lo studente e dei regolamenti d'Ateneo.

UniBoost è uno strumento indipendente, non affiliato al Gruppo Multiversity né ai suoi atenei. Per ora funziona sui corsi di Universitas Mercatorum.

Presentazione e domande frequenti: https://davidemariano.it/projects/uniboost
```

**Immagini** (tutte in questa cartella):

| Campo | File |
|---|---|
| Icona dello store, 128×128 | `icon-128.png` |
| Screenshot, 1280×800 (fino a 5, in quest'ordine) | `screenshots/01-home.png` … `screenshots/05-ambra.png` |
| Tile promozionale piccolo, 440×280 | `promo/small-tile-440x280.png` |
| Marquee, 1400×560 (facoltativo) | `promo/marquee-1400x560.png` |
| Video promozionale (facoltativo) | link YouTube, vedi README |

**Campi aggiuntivi:**

- Sito ufficiale: lascia vuoto, oppure scegli il dominio dopo averlo verificato in Google Search Console.
- Homepage: `https://davidemariano.it/projects/uniboost`
- Assistenza: `https://davidemariano.it/projects/uniboost/#domande`
- Contenuti per adulti: no.

---

## 2. Pratiche relative alla privacy (Privacy practices)

### Scopo unico (Single purpose)

```text
UniBoost is a study assistant for students of the Universitas Mercatorum e-learning platform (lms.mercatorum.multiversity.click). From Chrome's side panel it helps a logged-in student follow their own courses: it reads the open course, plays its lessons in order, lists scheduled live lessons for export to a calendar, saves the course's PDF handouts for offline study, and offers an AI tutor that explains the lesson content.
```

### Motivazione dei permessi (Permission justification)

**sidePanel**

```text
The whole user interface is a side panel. Clicking the toolbar icon opens it next to the university's course page.
```

**storage**

```text
Stores data locally with chrome.storage.local: user settings, the course structure scanned from the LMS page, links to lesson media, subtitle text used as tutor context, chats with the tutor, test-review notes, the list of scheduled live lessons, records of lessons already exported to a calendar file, and the user's optional AI provider API key. chrome.storage.session keeps the Claude conversation history until the browser closes. Nothing is synced or sent to the developer.
```

**downloads**

```text
Saves files the user explicitly requests: the course's PDF handouts, which the LMS itself offers for download (Download tab), and the .ics calendar file generated by the extension (Agenda tab). The extension does not download lesson videos.
```

**tabs**

```text
Reads the URL of the active tab to know whether it is the supported LMS (to connect the side panel and switch the toolbar icon between its active and inactive state) or another platform of the same university group (to show a "not supported yet" message). Also used to open the LMS or a chrome:// settings page in a new tab and to reload the LMS tab when the user asks. URLs are never stored or transmitted.
```

**Host permissions** (`lms.mercatorum.multiversity.click`, `video-mercatorum.multiversity.click`, `d9t931z8aeptt.cloudfront.net`)

```text
lms.mercatorum.multiversity.click is the only site where UniBoost works. Its content script reads the course page (lesson titles, durations, completion), opens lessons and plays them in order at the user's request, reads end-of-lesson quiz questions to prepare a study review (it never reads, selects or submits answers), and calls the LMS's own API for the student's scheduled live lessons.
video-mercatorum.multiversity.click and d9t931z8aeptt.cloudfront.net are the media servers of the same LMS, hosting lesson videos, subtitles and PDF handouts. They are used to read subtitle and handout text as context for the tutor and to download the PDF handouts the user requests. Video files are never fetched or downloaded: lessons play only in the LMS's own player.
```

**Optional host permissions** (`generativelanguage.googleapis.com`, `api.openai.com`, `api.anthropic.com`), se la dashboard le chiede

```text
Requested at runtime only when the user connects their own API key for that AI provider in Options. Used to send the user's question and the lesson context to that provider. The permission is removed when the user removes the key.
```

### Codice remoto (Remote code)

Scegli **No, I am not using remote code**. Se c'è un campo di testo:

```text
All code, including the pdf.js worker, is bundled in the package. Responses from AI providers are plain text and are never executed.
```

### Utilizzo dei dati (Data usage)

Spunta queste categorie:

- [x] **Authentication information** — la chiave API del fornitore IA, se lo studente la inserisce; il token di sessione dell'LMS, letto per chiamare l'API delle lezioni live e mai conservato.
- [x] **Personal communications** — i messaggi scambiati con la tutor Ambra.
- [x] **Website content** — contenuti del corso letti dal portale: titoli, sottotitoli, dispense, domande dei test.

Lascia vuote: Personally identifiable information, Health information, Financial and payment information, Location, Web history, User activity.

Spunta tutte e tre le dichiarazioni:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

### Informativa sulla privacy (Privacy policy)

```text
https://davidemariano.it/projects/uniboost/privacy.html
```

---

## 3. Istruzioni di test per i revisori (Test instructions)

```text
UniBoost only works on the Universitas Mercatorum LMS (https://lms.mercatorum.multiversity.click), which requires an enrolled student's personal university account, so we cannot provide test credentials.

How to check the extension without an account:
1. Install it and click the toolbar icon: the side panel opens and, on any site other than the LMS, shows "Apri il portale dell'ateneo" (open the university portal) with a "Vai al portale" button. A first-run guide explains every tab and asks the user to accept the usage notices.
2. On the LMS, the panel connects to the open course automatically.
3. Video walkthrough of every feature on the real LMS: <LINK VIDEO>

The extension has no remote code, no analytics and no developer backend. Network requests go only to the LMS and its media servers and, only if the user adds their own API key, to the chosen AI provider (Google Gemini, OpenAI or Anthropic).
```

---

## 4. Distribuzione (Distribution)

- Pagamento: gratuito.
- Visibilità: **Pubblica**, oppure **Non in elenco** per un primo periodo in cui condividi il link solo con chi vuoi.
- Regioni: tutte (gli studenti possono trovarsi anche all'estero).
