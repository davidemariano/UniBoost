# Pubblicazione sul Chrome Web Store

Tutto il materiale per la scheda di UniBoost sul Chrome Web Store, con i passi
per la prima pubblicazione e per gli aggiornamenti.

| File | Contenuto |
|---|---|
| `listing.md` | Testi da incollare nella dashboard: scheda, privacy, istruzioni di test, distribuzione |
| `video-demo.md` | Scaletta del video dimostrativo per i revisori |
| `icon-128.png` | Icona dello store: disegno di 96 px con 16 px trasparenti per lato |
| `screenshots/*.png` | 5 screenshot 1280×800, PNG a 24 bit senza trasparenza |
| `promo/small-tile-440x280.png` | Tile promozionale piccolo |
| `promo/marquee-1400x560.png` | Marquee, usato solo se Google mette UniBoost in vetrina |
| `templates/` | Modelli HTML delle immagini |
| `../brand/` | Logo sorgente usato dai modelli |
| `../uniboost/` | Pagina di presentazione e informativa sulla privacy, da pubblicare online |

Le immagini si rigenerano con `npm run store:assets`, da lanciare in `../extension/` (vedi «Aggiornamenti»).

## Prima di inviare: rischi di revisione

- **Download di video e sottotitoli: escluso dal pacchetto.** Le norme dello
  store vietano di «facilitare il download non autorizzato di contenuti protetti
  da copyright»
  ([Malicious and Prohibited Products](https://developer.chrome.com/docs/webstore/program-policies/malicious-and-prohibited))
  e di nascondere funzioni nel pacchetto
  ([Code Readability Requirements](https://developer.chrome.com/docs/webstore/program-policies/code-readability)).
  Per questo `npm run package` crea una build a parte, in `dist-store/`, senza
  quel download. La sua scheda Download offre solo le dispense PDF, che il
  portale stesso mette a disposizione. Le funzioni da console `scaricaVideo()` e
  `scaricaSottotitoli()` esistono solo nella build personale (`dist/`), che non
  va mai caricata sullo store: lì un pulsante nascosto conterebbe comunque come
  funzione occultata. `scripts/package.mjs` si ferma se ne trova traccia nel
  pacchetto.
- **Permesso `tabs`.** All'installazione Chrome lo presenta come «Leggere la
  cronologia di navigazione». Serve solo a riconoscere le piattaforme del gruppo
  non supportate: senza, quella scheda mostrerebbe il messaggio generico «Apri il
  portale dell'ateneo».
- **Revisione approfondita.** Con permessi su host specifici la prima revisione
  può durare da qualche giorno a qualche settimana.

## Prima pubblicazione

1. **Account sviluppatore.** Nella dashboard, sezione Account: verifica
   l'email di contatto, attiva la verifica in due passaggi sull'account Google e
   compila la dichiarazione di operatore commerciale (trader) richiesta dal
   Digital Services Act. Per un'estensione gratuita senza attività commerciale di
   norma si dichiara «non trader»; da trader, indirizzo, telefono ed email
   diventano pubblici sulla scheda.
2. **Pubblica il sito.** Il contenuto di `../uniboost/` va caricato su
   `https://davidemariano.it/projects/uniboost/` (file statici con percorsi
   relativi, senza build). L'informativa (`privacy.html`) deve essere
   raggiungibile prima dell'invio. `og:url` e `og:image` in
   `../uniboost/index.html` puntano già a quell'indirizzo.
3. **Crea la versione.** Dal flusso git-flow: `git flow release start 2.0.1`,
   aggiorna `version` in `manifest.json`, poi `npm run package` dentro `extension/`. Il pacchetto è
   `extension/release/uniboost-<versione>.zip`, compresso dalla build per lo store
   (`dist-store/`): non zippare mai `dist/` a mano.
4. **Carica il pacchetto.** Dashboard → «Nuovo elemento» → carica lo zip. Da
   qui l'estensione ha il suo ID, quindi l'indirizzo della scheda:
   `https://chromewebstore.google.com/detail/<id>`.
5. **Collega il sito.** In fondo a `../uniboost/index.html` imposta `STORE_URL` con
   quell'indirizzo e ripubblica il sito: i pulsanti «Aggiungi a Chrome» puntano
   allo store e l'avviso «in arrivo» sparisce.
6. **Compila la dashboard** con i testi di `listing.md`: scheda dello store,
   pratiche sulla privacy, istruzioni di test, distribuzione. Sostituisci
   `<SITO>` con l'indirizzo del sito.
7. **Video dimostrativo (consigliato, scaletta in `video-demo.md`).** I revisori non possono entrare nel
   portale. Registra 2–3 minuti di uso reale (scansione, riproduzione, agenda,
   download delle dispense, test, Ambra) con la build per lo store: carica
   `dist-store/` come estensione non pacchettizzata e disattiva quella
   personale. Nascondi nome e dati personali, carica il video su YouTube come
   «non in elenco» e metti il link nelle istruzioni di test. Lo stesso video può
   andare nel campo «Video promozionale» della scheda.
8. **Invia per la revisione.** Scegli la pubblicazione manuale dopo
   l'approvazione: così controlli scheda e sito prima di renderla visibile.
9. **Dopo l'approvazione:** pubblica, prova i pulsanti del sito e installa
   dallo store su un profilo Chrome pulito.

## Aggiornamenti

- **Nuova versione:** release git-flow, `version` più alta nel manifest,
  `npm run package`, poi nella dashboard «Pacchetto → Carica nuovo pacchetto» e
  invio per la revisione.
- **Interfaccia cambiata:** `npm run store:assets` rifà catture, screenshot,
  tile, icona e immagini del sito. Le scene sono in
  `scripts/store-assets.mjs`, i testi delle immagini in `SCREENSHOTS`. Lo script
  avvia da solo l'anteprima e un Chrome headless (`CHROME_PATH=…` se Chrome non
  è nel percorso standard).
- **Nuovi permessi o nuovi dati trattati:** aggiorna `../uniboost/privacy.html` e le
  pratiche sulla privacy nella dashboard. Dal 2026 il cambiamento va segnalato
  anche nell'estensione prima che abbia effetto
  ([aggiornamento delle norme](https://developer.chrome.com/blog/cws-policy-updates-2026)).
  Un nuovo permesso che genera avvisi disattiva l'estensione per chi l'ha già
  installata finché non lo accetta.
