<p align="center">
  <img src="uniboost/img/logo-256.png" alt="Logo di UniBoost" width="96" height="96" />
</p>

<h1 align="center">UniBoost</h1>

<p align="center">
  <strong>Assistente allo studio universitario per Google Chrome</strong><br />
  Pillole in ordine, lezioni live nel calendario e una tutor IA, nel pannello laterale di Chrome.<br />
  Gratis, senza account, con i dati che restano nel browser.
</p>

<p align="center">
  <img alt="Versione" src="https://img.shields.io/badge/versione-2.1.0-d4a373" />
  <img alt="Chrome Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-ccd5ae" />
  <img alt="React 19 + TypeScript" src="https://img.shields.io/badge/React%2019-TypeScript-e9edc9" />
</p>

<p align="center">
  <picture>
    <source srcset="uniboost/img/panel-tutor-dark.webp" media="(prefers-color-scheme: dark)" />
    <img src="uniboost/img/panel-tutor.webp" width="320" alt="Il pannello di UniBoost: Ambra risponde a una domanda sull'articolo 2082 del codice civile, usando trascrizione e dispensa della lezione." />
  </picture>
</p>

UniBoost lavora nel pannello laterale di Chrome, accanto al portale dell'ateneo:
legge il corso, avvia le pillole nell'ordine giusto, porta le lezioni live nel tuo
calendario e ti affianca **Ambra**, una tutor IA che conosce la lezione.

> [!NOTE]
> Per ora funziona sui corsi di **Universitas Mercatorum** (portale del Gruppo
> Multiversity). UniBoost è uno strumento indipendente: non è affiliato al Gruppo
> Multiversity né ai suoi atenei.

## Indice

- [Come funziona](#come-funziona)
- [Funzioni](#funzioni)
- [Privacy](#privacy)
- [Uso responsabile](#uso-responsabile)
- [Requisiti](#requisiti)
- [Sviluppo](#sviluppo)
- [Struttura del repository](#struttura-del-repository)
- [Domande frequenti](#domande-frequenti)
- [Autore](#autore)

## Come funziona

Nessuna registrazione e niente da configurare: basta il tuo accesso al portale dell'ateneo.

1. **Aggiungi UniBoost a Chrome** e fissa l'icona nella barra dal menu Estensioni.
2. **Apri il tuo corso sul portale**: entra con il tuo account, come sempre, e apri la pagina di un corso.
3. **Clicca l'icona di UniBoost**: il pannello si apre accanto alla pagina e si collega da solo.
   Parti dalla scheda Home con «Scansiona le pillole»; la prima volta una breve guida ti accompagna.

## Funzioni

Sette schede, una per ogni momento dello studio. Tutte gratuite, senza lucchetti né abbonamenti.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🏠 Home: il tuo corso a colpo d'occhio</h3>
      <p>Premi «Scansiona le pillole»: UniBoost apre le sezioni del corso e ne legge titoli, durate e completamento.</p>
      <ul>
        <li><strong>Avvia lo studio:</strong> le pillole partono una dopo l'altra, nell'ordine del corso. Puoi riprodurle tutte, solo quelle da completare o solo i video.</li>
        <li><strong>Statistiche della materia:</strong> durata totale, tempo che resta e avanzamento.</li>
        <li><strong>Registro attività:</strong> cosa sta facendo UniBoost sulla pagina, in tempo reale.</li>
      </ul>
      <p><em>I test di fine lezione vengono saltati: li sostieni tu.</em></p>
    </td>
    <td width="50%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-home-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-home.webp" width="260" alt="Scheda Home: scansione del corso, scelta delle pillole da riprodurre, pulsante «Avvia studio» e statistiche." />
      </picture>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-lessons-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-lessons.webp" width="260" alt="Scheda Lezioni: ricerca, filtri e pillole della prima sezione con percentuale di completamento e durata." />
      </picture>
    </td>
    <td width="50%" valign="top">
      <h3>📚 Lezioni: tutte le pillole, sezione per sezione</h3>
      <p>L'elenco completo del corso, con i titoli per intero e lo stato di ogni pillola.</p>
      <ul>
        <li><strong>Cerca e filtra</strong> per titolo o sezione, oppure mostra solo le pillole da completare, i video o i test.</li>
        <li><strong>Apri una pillola</strong> sul portale con un clic, senza cercarla tra le sezioni.</li>
        <li><strong>Riparti da dove vuoi:</strong> il pulsante verde avvia la riproduzione da quella pillola.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📅 Agenda: le lezioni live nel tuo calendario</h3>
      <p>Raccoglie le lezioni di didattica sincrona programmate in tutti i tuoi corsi.</p>
      <ul>
        <li><strong>Recupera le lezioni programmate</strong>, filtrale per corso e periodo e scegli quali esportare: niente parte da solo.</li>
        <li><strong>Un file .ics</strong> per Google Calendar, Calendario di Apple o Outlook, con i promemoria che preferisci.</li>
        <li><strong>Niente doppioni:</strong> UniBoost ricorda le lezioni esportate e segnala gli orari cambiati; riesportando, il calendario aggiorna l'evento.</li>
        <li><strong>Una lezione sola?</strong> Aggiungila a Google Calendar dal pulsante sulla sua riga.</li>
      </ul>
    </td>
    <td width="50%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-agenda-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-agenda.webp" width="260" alt="Scheda Agenda: lezioni live selezionate e pulsante per scaricare il file .ics con i promemoria." />
      </picture>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-test-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-test.webp" width="260" alt="Scheda Test: le lezioni del corso, ognuna con il pulsante «Preparami al test»." />
      </picture>
    </td>
    <td width="50%" valign="top">
      <h3>📝 Test: preparati al test di fine lezione</h3>
      <p>Scegli una lezione: Ambra apre il test, ne legge le domande e prepara un ripasso dell'intera lezione, basato sulle trascrizioni delle sue pillole.</p>
      <ul>
        <li><strong>Un ripasso mirato</strong> che copre i concetti necessari per rispondere.</li>
        <li><strong>Approfondisci</strong> con altre domande quando qualcosa non è chiaro.</li>
        <li><strong>La prima volta</strong> UniBoost memorizza i sottotitoli della materia: può volerci qualche minuto, poi è immediato.</li>
      </ul>
      <p><em>Il test lo sostieni tu: Ambra non indica mai l'opzione corretta.</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>✨ Ambra: la tutor che conosce la lezione</h3>
      <p>Chiedile chiarimenti, riassunti o domande di verifica sulla pillola che stai guardando: con «Usa il contesto della lezione» legge trascrizione e dispensa.</p>
      <ul>
        <li><strong>Gemini Nano, di base:</strong> integrato in Chrome, gratuito, risponde dal tuo computer. La prima volta si attiva con un clic.</li>
        <li><strong>Oppure un modello cloud:</strong> collega la tua chiave Gemini, OpenAI o Claude. Domande e materiali vanno al fornitore che scegli, che addebita i costi.</li>
      </ul>
      <p><em>Come ogni IA, Ambra può sbagliare: confronta le risposte con il materiale del corso.</em></p>
    </td>
    <td width="50%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-tutor-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-tutor.webp" width="260" alt="Scheda Ambra: una domanda sull'articolo 2082 del codice civile e la risposta della tutor, scritta con Gemini Nano." />
      </picture>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-downloads-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-downloads.webp" width="260" alt="Scheda Download: avviso sull'uso personale del materiale e pulsante per scaricare le dispense PDF del corso." />
      </picture>
    </td>
    <td width="50%" valign="top">
      <h3>⬇️ Download: studia anche offline</h3>
      <p>Salva sul computer le dispense PDF dei tuoi corsi, per studiare anche senza connessione.</p>
      <ul>
        <li><strong>Tutte le dispense del corso</strong> in un clic, con il titolo completo della sezione nel nome del file.</li>
        <li><strong>Nella cartella Download di Chrome</strong>, dentro <code>UniBoost_Dispense</code>.</li>
      </ul>
      <p><em>Solo per il tuo studio personale: le dispense sono protette dal diritto d'autore e dai regolamenti d'Ateneo. Non condividerle e non pubblicarle.</em></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>⚙️ Opzioni: su misura per te</h3>
      <ul>
        <li><strong>Tema chiaro, scuro</strong> o come il sistema.</li>
        <li><strong>Una guida per ogni scheda:</strong> il punto interrogativo in alto la apre su quella in cui ti trovi.</li>
        <li><strong>Dati locali:</strong> link, dispense, sottotitoli e conversazioni restano nel browser e li elimini quando vuoi.</li>
      </ul>
    </td>
    <td width="50%" align="center">
      <img src="uniboost/img/panel-settings.webp" width="200" alt="Scheda Opzioni in tema chiaro: modello di Ambra e modello cloud facoltativo." />
      <img src="uniboost/img/panel-home-dark.webp" width="200" alt="La scheda Home in tema scuro." />
    </td>
  </tr>
</table>

## Privacy

UniBoost non ha server propri: non raccoglie, non vende e non condivide i tuoi dati.

- **Nessun account, nessun tracciamento.** Non serve registrarsi; l'estensione non invia nulla allo sviluppatore e non usa statistiche di utilizzo.
- **Tutto in locale.** Struttura dei corsi, sottotitoli, conversazioni e preferenze restano nello spazio dell'estensione nel tuo Chrome.
- **Il cloud, solo se lo scegli.** Con Gemini Nano le risposte nascono sul tuo computer. Se colleghi la tua chiave, domanda e materiale della lezione vanno solo al fornitore scelto.
- **Cancelli tutto quando vuoi.** Da Opzioni elimini i dati dei corsi e la chiave; disinstallando UniBoost, Chrome cancella il resto.

Nel codice non è inclusa nessuna chiave API: il modello cloud usa quella che lo studente
inserisce in Opzioni, salvata in `chrome.storage.local` e mai sincronizzata.
L'informativa completa è in [`uniboost/privacy.html`](uniboost/privacy.html).

## Uso responsabile

<table>
  <tr>
    <td width="60%" valign="top">
      <p>Al primo avvio UniBoost chiede di leggere e accettare queste avvertenze.</p>
      <ul>
        <li><strong>Uno strumento di supporto agli studenti.</strong> Aiuta a organizzarsi, ma non sostituisce l'impegno personale e la partecipazione attiva richiesti dal corso.</li>
        <li><strong>Sei tu il responsabile dell'uso della piattaforma</strong>, nel rispetto del contratto con lo studente e dei regolamenti d'Ateneo.</li>
        <li><strong>Il materiale dei corsi è solo per te.</strong> Divulgare dispense, registrazioni o altro materiale delle lezioni senza autorizzazione viola i regolamenti d'Ateneo e può portare a sanzioni disciplinari.</li>
        <li><strong>Strumento indipendente.</strong> UniBoost non è affiliato al Gruppo Multiversity né ai suoi atenei.</li>
      </ul>
    </td>
    <td width="40%" align="center">
      <picture>
        <source srcset="uniboost/img/panel-guide-dark.webp" media="(prefers-color-scheme: dark)" />
        <img src="uniboost/img/panel-guide.webp" width="240" alt="Il primo passo della guida: le avvertenze da leggere e accettare prima di usare UniBoost." />
      </picture>
    </td>
  </tr>
</table>

## Requisiti

- **Google Chrome** su computer (Windows, macOS, Linux o ChromeOS) e un accesso al portale dell'ateneo.
- Per usare Ambra con **Gemini Nano**:
  - Chrome 138 o successivo, su Windows 10/11, macOS 13 o successivo, Linux o Chromebook Plus;
  - almeno 22 GB liberi sul disco;
  - una scheda video con più di 4 GB di memoria, oppure 16 GB di RAM e 4 core;
  - una connessione senza limiti di traffico per il primo download del modello.

Se il computer non soddisfa questi requisiti, si può collegare la chiave di un modello cloud
(Google Gemini, OpenAI o Anthropic Claude).

## Sviluppo

L'estensione vive in [`extension/`](extension/): Manifest V3, React 19, TypeScript, Tailwind CSS 4 e Vite.

```bash
cd extension
npm install
npm run dev           # anteprima della UI a 400px, con dati finti (nessuna API Chrome)
npm run build         # build personale in dist/
npm run build:store   # build per il Chrome Web Store in dist-store/
npm run package       # build per lo store + release/uniboost-<versione>.zip
npm run lint
```

Per provarla in Chrome: `chrome://extensions` → *Modalità sviluppatore* →
*Carica estensione non pacchettizzata* → cartella `extension/dist/`. Il clic sull'icona apre
il pannello laterale; se la pagina del portale era già aperta prima dell'installazione,
il pannello chiede di ricaricarla.

### Architettura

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

| Cartella | Ruolo |
|---|---|
| `src/panel/` | Interfaccia a schede, guida al primo utilizzo, tema chiaro/scuro e Gemini Nano (la Prompt API esiste solo nelle finestre). |
| `src/content/` | Nessuna UI: apre le sezioni, legge le pillole, riproduce la coda, legge le domande del test e pubblica lo stato al pannello. |
| `src/background.ts` | Apre il pannello al clic sull'icona, gestisce i download e le chiamate al modello cloud. |
| `src/cloud/` | Adattatori per Google Gemini, OpenAI e Anthropic Claude, con risposta in streaming. |
| `src/shared/` | Tipi, protocollo dei messaggi, prompt, generatore `.ics`. |

La documentazione tecnica completa (agenda e API delle lezioni live, tutor Ambra, test di
fine lezione, palette, pubblicazione sullo store) è in [`extension/README.md`](extension/README.md).

## Struttura del repository

Il repository separa ciò che finisce nel pacchetto per il Chrome Web Store da tutto il resto.

| Percorso | Contenuto | Nel pacchetto dello store? |
|---|---|---|
| [`extension/`](extension/) | Il progetto dell'estensione: `manifest.json`, `src/`, `icons/`, configurazione di build e script. `npm run package` lo compila in `extension/release/uniboost-<versione>.zip`. | **Sì**, compilato |
| [`store/`](store/) | Scheda del Chrome Web Store: testi da incollare (`listing.md`), procedura di pubblicazione (`README.md`), icona, screenshot, tile promozionali e i modelli HTML che li generano. | No: si carica a mano nella dashboard |
| [`uniboost/`](uniboost/) | Pagina di presentazione e informativa sulla privacy, statiche: vanno pubblicate online. | No |
| [`brand/`](brand/) | Logo sorgente (1024 px), usato dai modelli in `store/templates/`. | No |
| [`legacy/`](legacy/) | Prototipi iniziali da console (`manual_script*.js`, `lms.ts`, `frame.js`, `script.ts`, `index.html`), precedenti all'estensione. Solo archivio. | No |
| `local/` | Solo sul tuo computer, ignorata da git: downloader personali e vecchi pacchetti. | No |

## Domande frequenti

<details>
<summary><strong>Quanto costa?</strong></summary>

Niente: tutte le funzioni sono gratuite e non ci sono abbonamenti. L'unico costo possibile è
quello di un modello cloud, se scegli di collegare la tua chiave API: lo addebita direttamente il
fornitore (Google, OpenAI o Anthropic).
</details>

<details>
<summary><strong>UniBoost risponde ai test al posto mio?</strong></summary>

No. La riproduzione automatica salta i test di fine lezione, e nella scheda Test Ambra prepara un
ripasso della lezione senza mai indicare l'opzione corretta. Il test lo sostieni tu.
</details>

<details>
<summary><strong>Si possono scaricare i video delle lezioni?</strong></summary>

Dalla scheda Download UniBoost salva solo le dispense PDF, che il portale stesso mette a
disposizione. Le videolezioni si guardano sul portale, l'unico posto in cui si registra la
frequenza: la scheda Home le avvia lì, nell'ordine del corso.
</details>

<details>
<summary><strong>Dove finiscono i miei dati?</strong></summary>

Nello spazio dell'estensione dentro il tuo Chrome: UniBoost non ha server e non invia nulla allo
sviluppatore. Esce dal computer solo ciò che serve a parlare con il portale dell'ateneo e, se lo
scegli, con il fornitore del modello cloud.
</details>

<details>
<summary><strong>Funziona con altri atenei del Gruppo Multiversity?</strong></summary>

Per ora no: gli host supportati sono solo quelli di Universitas Mercatorum. Se il pannello si apre
sulla piattaforma di un altro ateneo del gruppo, lo segnala. Per aggiungere una piattaforma vedi
la sezione «Piattaforme del gruppo» in [`extension/README.md`](extension/README.md).
</details>

<details>
<summary><strong>È un'app ufficiale dell'ateneo?</strong></summary>

No. UniBoost è uno strumento indipendente, creato da uno studente laureato all'Universitas
Mercatorum: non è affiliato al Gruppo Multiversity né ai suoi atenei.
</details>

## Autore

**Davide Mariano** — AI Engineer · Full-stack Software Engineer · Laureato all'Universitas Mercatorum
([davidemariano.it](https://www.davidemariano.it/))

> Lavoro, sono marito e padre e passo due ore al giorno in auto. Dopo 13 anni nell'IT conoscevo
> già buona parte delle materie: mi serviva studiarle senza perdere tempo, e così è nato UniBoost.

---

<sub>UniBoost è uno strumento indipendente: non è affiliato al Gruppo Multiversity né ai suoi
atenei. Universitas Mercatorum e Gruppo Multiversity sono marchi dei rispettivi titolari. Chrome è
un marchio di Google LLC.</sub>
