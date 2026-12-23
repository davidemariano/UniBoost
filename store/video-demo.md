# Video dimostrativo per i revisori

Registrazione dello schermo di 2:30–3:00 minuti, girata con la **build per lo
store** sul portale vero. Serve ai revisori di Google, che non possono entrare
nel portale: deve mostrare ogni funzione e ogni permesso in uso, senza tagli che
nascondano qualcosa.

## Prima di registrare

1. **Build giusta.** `cd extension && npm run package`, poi in
   `chrome://extensions` disattiva l'estensione personale e carica
   `extension/dist-store/` come estensione non pacchettizzata. Nel video deve
   esserci lo stesso codice dello zip caricato.
2. **Profilo pulito.** Usa un profilo Chrome separato, senza segnalibri,
   estensioni e schede personali. Se puoi, disinstalla e reinstalla UniBoost per
   far ripartire la guida al primo utilizzo.
3. **Dati personali.** Nome, matricola, email e foto compaiono nell'intestazione
   del portale: coprili (zoom sulla parte utile, oppure sfocali in montaggio).
   Nessuna chiave API a schermo.
4. **Schermo.** Finestra di Chrome a 1280×800 o 1440×900, zoom del browser al
   100%, notifiche di macOS disattivate (Non disturbare).
5. **Registrazione.** Cmd+Shift+5 → «Registra porzione selezionata», sulla sola
   finestra di Chrome. Senza audio va bene: aggiungi le didascalie in inglese
   (colonna «Didascalia»), la lingua del team di revisione.
6. **Prepara un corso** con almeno una pillola da completare, una dispensa PDF e,
   se possibile, una lezione live programmata nei prossimi 30 giorni.

## Scaletta

| # | Tempo | Cosa fai | Cosa deve vedersi | Didascalia (inglese) |
|---|---|---|---|---|
| 1 | 0:00–0:12 | Apri una pagina qualunque (es. google.com) e clicca l'icona di UniBoost | Pannello laterale con «Apri il portale dell'ateneo» e il pulsante «Vai al portale»; icona grigia | *Outside the university LMS, UniBoost stays inactive.* |
| 2 | 0:12–0:30 | Clicca «Vai al portale», accedi (accesso già fatto, o taglio sul login), apri un corso | Icona a colori, stato «collegato» | *On lms.mercatorum.multiversity.click the side panel connects to the open course.* |
| 3 | 0:30–0:45 | Guida al primo utilizzo: scorri i passi con «Avanti», «Ho letto e accetto», «Fine» | I passi della guida e le avvertenze | *A first-run guide explains each tab and the usage notices.* |
| 4 | 0:45–1:10 | **Home**: «Scansiona le pillole», scegli «Da completare», poi «Avvia studio»; dopo qualche secondo «Pausa» | Statistiche (durata totale, da guardare, completate), il registro «Attività», la pillola che parte nel player del portale | *Home: scans the course and plays lessons in order in the LMS's own player. End-of-lesson tests are skipped.* |
| 5 | 1:10–1:25 | **Lezioni**: cerca una parola, usa i filtri, clicca «Apri questa pillola» | Elenco per sezione con percentuali e durate | *Lessons: every lesson by section, with search and filters.* |
| 6 | 1:25–1:45 | **Agenda**: «Recupera lezioni sincrone programmate», periodo «30 giorni», seleziona due lezioni, «Scarica .ics» | Elenco delle lezioni live, download del file .ics nella barra di Chrome | *Agenda: reads the student's scheduled live lessons from the LMS API and exports an .ics calendar file.* |
| 7 | 1:45–2:00 | **Download**: leggi l'avviso, «Scarica dispense» | Avviso «Solo per il tuo studio personale.», PDF nella cartella Download | *Downloads: saves only the PDF handouts the LMS provides. Lesson videos are never downloaded.* |
| 8 | 2:00–2:20 | Apri un test di fine lezione sul portale, poi **Test** → «Preparami al test» → «Apri ripasso» | Ripasso generato, nota «Non indica le risposte corrette»; sul portale nessuna risposta selezionata | *Test: prepares a study review of the lesson. It never selects, suggests or submits answers.* |
| 9 | 2:20–2:40 | **Ambra**: «Riassumi la lezione che sto guardando», poi una domanda breve | Risposta in streaming con il contesto della lezione | *Ambra: AI tutor running on-device with Gemini Nano, using the lesson's subtitles and handout.* |
| 10 | 2:40–2:55 | **Opzioni**: mostra «Modello di Ambra», la sezione «Modello cloud · facoltativo» senza inserire chiavi, e «Dati locali» | Le impostazioni; nessuna chiave a schermo | *Options: optional user-provided API key (Gemini, OpenAI, Anthropic). All data stays in local browser storage.* |
| 11 | 2:55–3:00 | Chiudi sul pannello in Home | — | *No account, no developer server, no analytics.* |

Se Gemini Nano non è disponibile sul computer, al punto 9 mostra la schermata di
attivazione, oppure collega una chiave cloud **fuori dalla registrazione** e poi
mostra la risposta. Indica nella didascalia quale modello hai usato.

## Dopo la registrazione

1. Taglia i tempi morti (caricamenti, login), ma non saltare nessun passaggio
   della scaletta: ogni permesso dichiarato nella dashboard deve vedersi in uso.
2. Ricontrolla fotogramma per fotogramma che non compaiano dati personali.
3. Carica su YouTube come **Non in elenco**, titolo
   `UniBoost – Chrome extension walkthrough`.
4. Metti il link in `listing.md` → «Istruzioni di test», al posto di
   `<LINK VIDEO>`, e, se vuoi, nel campo «Video promozionale» della scheda.
