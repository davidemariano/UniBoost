// const link_button = document.getElementById("link")
// const iframe = document.getElementById("player")

// link_button.addEventListener("click", () => {
//   iframe.setAttribute("src", "https://lms.mercatorum.multiversity.click/videolezioni/0082306MAT05I/26");
// });

// TODO: FUNZIONALITA' PREMIUM Inserire un menu a tendina per scegliere la lezione da cui partire (filtrare per sezione e poi per lezione) inoltre visualizzare titolo e percentuale di completamento e inserire un radio button per filtrare ulteriormente le lezioni (visualizza completate / non completate)

// TODO: INSERIRE UN MESSAGGIO DI BENVENUTO DOVE RIPORTA IL NUMERO DI LEZIONI ANCORA DA VEDERE

// TODO: AGGIUNGERE CONTROLLO PER VERIFCARE SE è PRESENTE UN DIV CON CLASSE "bg-black/20 w-screen h-screen fixed top-0 z-[9999]". VERIFICARE OGNI 30 SECONDI A PARTIRE DALLA RIPRODUZIONE E, SE PRESENTE, ELIMINARE IL DIV COSì DA NON BLOCCARE LA RIPRODUZIONE AUTOMATICA
// let warning = document.querySelector(".w-screen.h-screen.fixed.top-0")
// if (warning) {
//   warning.remove();
// }

// definizione delle variabili
let fastLessons = {
  obiettivi: "obiettivi",
  fine_lezione: "test di fine lezione",
  dispensa: "dispensa"
}
let lessons = [];
let lessonsCliccable = [];
let allPillows = []
let pillows = [];
let timeToWait = 5000;
let start = 0;
let elencoLezioni = document.querySelector(".w-full.text-lg.mb-4.overflow-auto")


// FUNZIONE DI COUNTDOWN PRIMA DELL'AVVIO DELLA RIPRODUZIONE
const countdown = (callback) => {
  callback();
  let countdown = 10;
  const countdownInterval = setInterval(() => {
    console.clear();
    console.log(`Inizio riproduzione tra ${countdown} ${countdown == 1 ? "secondo" : "secondi"}`);
    countdown--;
    if (countdown < 0) {
      clearInterval(countdownInterval);
      console.clear();
    }
  }, 1000)
}

// CHIUDE TUTTE LE SEZIONI APERTE
const closeAllLessons = () => {
  let checkOpenPillows = Array.from(
    document.getElementsByClassName("border-t hover:bg-platform-hover-light")
  );
  let openedPillows = Array.from(checkOpenPillows).map((pillow) => {
    return pillow.querySelector(
      ".pr-3.py-2.flex.items-center.font-normal.cursor-pointer"
    );
  }).filter((pillow) => {
    return pillow !== null;
  });
  // console.log(`Trovate ${openedPillows.length} pillole aperte`);
  let previousOpenedLessonsTitle = "";
  openedPillows.forEach(pillow => {
    if (pillow.offsetParent.firstChild.innerText != previousOpenedLessonsTitle) {
      previousOpenedLessonsTitle = pillow.offsetParent.firstChild.innerText;
      console.log(`Chiudo la lezione: ${pillow.offsetParent.firstChild.innerText}`);
      pillow.offsetParent.querySelector(".block.w-11\\/12").click();
      return;
    }
    // pillow.offsetParent.querySelector(".block.w-11\\/12").click();
  })
}

// ESPLODI LE SEZIONIE RECUPERA TUTTI GLI ACCORDION DELLE LEZIONI
const getAllLessons = () => {
  // console.log("Eccuuu")
  lessons = Array.from(
    document.getElementsByClassName(
      "bg-white text-base border font-sans font-semibold"
    )
  );
  // RECUPERA I CLICCABLE DELLE LEZIONI
  lessonsCliccable = Array.from(lessons).map((lesson) => {
    return lesson.querySelector(".block.w-11\\/12");
  });
  // ESPLODI PIANO PIANO TUTTI GLI ACCORDION UNA VOLTA RECUPERATI
  lessonsCliccable.forEach((lesson) => {
    setTimeout(() => {
      lesson.click();
    }, 1500);
  });
}

// RECUPERA TUTTE LE LEZIONI DAGLI ACCORDION ESPLOSI, SALVA IN LISTA "PILLOWS" E STAMPA IL NUMERO DELLE LEZIONI
const getAllPillows = () => {
  allPillows = Array.from(
    document.getElementsByClassName("border-t hover:bg-platform-hover-light")
  );
  pillows = Array.from(allPillows).map((pillow) => {
    return pillow.querySelector(
      ".pr-3.py-2.flex.items-center.font-normal.cursor-pointer"
    );
  }).filter((pillow) => {
    return pillow !== null;
  });
  console.log(`Trovate ${pillows.length} pillole.`);
}

// FUNZIONE PER STAMPARE LA DURATA TOTALE DELLE LEZIONI
const stampaDurataTotaleDelleLezioni = () => {
  const totalDuration = pillows.reduce((total, pillow) => {
    const timeElement = pillow.querySelector(".text-sm.text-platform-gray");
    if (timeElement) {
      const timeText = timeElement.innerText;
      try {
        const duration = minutiSecondiInMilliSecondi(timeText);
        return total + duration;
      } catch (err) {
        console.warn(`Errore nel parsing del tempo per la pillola: ${pillow.innerText}`, err);
      }
    }
    return total;
  }, 0);

  const totalMinutes = Math.floor(totalDuration / 60000);
  const totalSeconds = Math.floor((totalDuration % 60000) / 1000);
  const totalTime = `${Math.floor(totalMinutes / 60)} ore e ${totalMinutes % 60} minuti e ${totalSeconds} secondi`;
  console.log(`Durata totale delle lezioni: ${totalTime}`);
}

// FUNZIONE PER CALCOLARE IL TIMEOUT PER OGNI LEZIONE
const minutiSecondiInMilliSecondi = (timeStr) => {
  const trimmed = timeStr.trim();
  const parts = trimmed.split(":");
  if (parts.length !== 2) {
    throw new Error(`Formato non valido: "${timeStr}". Use "MM:SS"`);
  }

  // Convertiamo minuti e secondi in numeri
  const minuti = Number(parts[0]);
  const secondi = Number(parts[1]);

  // Verifichiamo che siano numeri e che i secondi siano in [0, 59]
  if (
    isNaN(minuti) ||
    isNaN(secondi) ||
    !Number.isInteger(minuti) ||
    !Number.isInteger(secondi) ||
    secondi < 0 ||
    secondi > 59 ||
    minuti < 0
  ) {
    throw new Error(
      `Valori non validi: minuti="${parts[0]}", secondi="${parts[1]}"`
    );
  }
  // Calcoliamo e restituiamo il totale in secondi
  return (minuti * 60 + secondi) * 990; // di default sarebbe 990, ma per sicurezza lo aumento a 990 per far si che la lezione sia effettivamente terminata
}


// TENERE PER RIPRODUZIONE AUTOMATICA
const startGetLessons = () => {
  setTimeout(() => {
    getAllLessons();
  }, 1000)
}
const startGetPillows = () => {
  setTimeout(() => {
    getAllPillows();
  }, 9000)
}

const checkLastLesson = () => {
  setTimeout(() => {
    checkLastLessonViewed();
  }, 14000)
}
//  -------------------------------


// DOWNLOADER
let slidesLinks = []
// Recupera tutti i link delle slides e li salva in una lista nel localStorage
// questa funzione può essere eseguita in qualsiasi momento dall'utente
const getAllSlidesLink = () => {
  let slides = document.getElementsByClassName("flex items-center justify-between pr-3 py-3 text-base border-t font-normal")
  // recupero tutti i link delle slides e li salvo in una lista insieme al titolo della lezione
  slidesLinks = [...slides].map(slide => {
    let link = slide.querySelector(".text-sm a")?.href;
    return {
      title: slide.offsetParent.firstChild.innerText.replace(":", " "),
      link: link
    }
  })
  localStorage.setItem("slidesLinks", JSON.stringify(slidesLinks));
  // inviare i link delle slides al server per il download
}

// Recupera tutti i link dei video e li salva in una lista nel localStorage
// il download dei video è condizionato dalla necessaria visualizzazione del video, altrimenti non sarà possibile recuperare il link dal video player
// Dovrà essere implementato un counter sul "scarica tutti i video" button che verrà implementato
// Se il parametro è true, allora ogni oggetto della lezione {name, link} verrò salvata nell'array, verrà aggiornato il localstorage e verrà scaricato il video con esecuzione in un server. Se il parametro è false, verrà salvato oggetto nell'array e verrà salvato solo nel localstorage senza scaricare il video. In un secondo momento, l'utente potrà richiedere di scaricare il video (specificare che deve essere eseguito sullo stesso browser). Nel localstorage bisognerà salvare la struttura "video_corso: [{name, link}]". Ogni volta che la funzione viene eseguita, la funzione andrà a recuperare il link contenuto nell'attributo src del tag "source" contenuto a sua volta dal tag "video" con "id=video". Opzionalmente si potrà anche generare un PDF con la lista dei link dei video e delle dispense.
// INSERIRE ANCHE PULSANTE CHE APPARE ALLA RIPRODUZIONE DI OGNI VIDEO IN CORSO CHE PERMETTA DI SALVARE IL LINK DEL VIDEO CORRENTE NELL'ARRAY E NEL LOCALSTORAGE. OVVIAMENTE VA IMPLEMENTATO UN CONTROLLO CHE VERIFICA SE IL LINK È GIÀ PRESENTE NELL'ARRAY PRIMA DI SALVARLO E IL PULSANTE DEVE ESSERE VISIBILE SOLO QUANDO IL VIDEO È IN RIPRODUZIONE. L'ICONA DEL PULSANTE PUÒ ESSERE UN DISCHETTO O UNA FRECCIA VERSO IL BASSO E DEVE CAMBIARE COLORE SE IL LINK È GIÀ STATO SALVATO (VERDE SE SALVATO NELL'ARRAY, GRIGIO SE NON SALVATO)
// IMPLEMENTARE FUNZIONE PER LA VERIFICA DEI LINK GIA' PRESENTI NELL'ARRAY PRIMA DI SALVARLI E VERIFICA DEL LOCALSTORAGE
const startCycleVideoDownloader = () => {
  // SELEZIONE DEL PRIMO VIDEO COSì DA NON PRENDERE ALCUN URL
  pillows[0].click()
  for (let i = start; i <= pillows.length; i++) {
    // NON DOVREBBERO SERVIRE QUESTE 3 RIGHE COMMENTATE
    // const pillow = pillows[i];
    // if (!pillow) return;
    // const text = pillow.innerText.toLowerCase();
    // se la pillola è obiettivi, allora aggiungi solo mezzo secondo
    timeToWait += 15000;
    if (i + 1 <= pillows.length) {
      setTimeout(() => {
        // recupera lista dallo storage
        let videoList = JSON.parse(localStorage.getItem("videoLinks")) || [];
        // aggiungi il link del video corrente
        let link = document.querySelector("video#video source")?.src;
        // recupera il titolo della sezione
        let sectionTitle = pillows[i].offsetParent.firstChild.innerText.replace(":", " ");
        // recupera il titolo della lezione
        // let lessonTitle = pillows[i].innerText.replace(":", " ");
        let lessonTitle = pillows[i].querySelector(".w-full").querySelector(".mb-2").innerText.replace(":", " - ");

        videoList.push({
          section: sectionTitle,
          lesson: lessonTitle,
          link: link
        })

        // avvia riproduzione del video
        pillows[i + 1].click();

        // salva la lista aggiornata nello storage
        localStorage.setItem("videoLinks", JSON.stringify(videoList));
        console.clear();
        console.log(`Ultimo messo in lista: \nID: ${i} - Titolo: ${text}\ndel Modulo: ${pillows[i].offsetParent.firstChild.innerText}`);
      }, timeToWait);
    }
  }
}


// DA MIGLIORARE E SISTEMARE:
// - RIMUOVERE LA RICHIESTA ATTRAVERSO IL PROMPT E FARLA TRAMITE UN VERO E PROPRIO MODALE
// - GESTIRE IL CASO IN CUI L'UTENTE INSERISCE UN TITOLO NON VALIDO (RICHIESTA NUOVAMENTE FINO A CHE NON VIENE INSERITO UN TITOLO VALIDO O L'UTENTE DECIDE DI ANNULLARE)
// - GESTIRE IL CASO IN CUI NON VIENE TROVATA ALCUNA LEZIONE (PARTENZA DALLA PRIMA LEZIONE)
// - MIGLIORARE LA UI DEL MODALE
const checkLastLessonViewed = () => {
  // TODO Renderlo un modale vero e proprio con pulstante di apertura e chiusura
  const lastViewed = +localStorage.getItem("lastViewed");
  if (lastViewed) {
    elencoLezioni.scrollTo({
      top: pillows[lastViewed].offsetParent.offsetTop - 100, behavior: "smooth"
    })
    if (confirm(`Ultima lezione visualizzata: ${pillows[lastViewed].innerText}\nMODULO: ${pillows[lastViewed].offsetParent.firstChild.innerText}`)) {
      start = lastViewed + 1
      alert(`La riproduzione partirà dalla lezione ${pillows[start].innerText}\nMODULO: ${pillows[start].offsetParent.firstChild.innerText}`);
    } else {
      let lessonToStart = prompt("Digita il titolo della lezione")
      if (!lessonToStart) {
        elencoLezioni.scrollTo({ top: 0 })
        start = lastViewed;
        alert("Nessuna lezione specificata. La riproduzione partirà dall'ultima lezione visualizzata.");
      } else {
        const lessonIndex = pillows.findIndex(p => p.innerText.toLowerCase().includes(lessonToStart.toLowerCase()));
        if (lessonIndex !== -1) {
          start = +lessonIndex + 1;
          elencoLezioni.scrollTo({ top: pillows[start].offsetParent.offsetTop - 100, behavior: "smooth" })
          alert(`La riproduzione partirà dalla lezione ${pillows[start].innerText}\nMODULO: ${pillows[start].offsetParent.firstChild.innerText}`);
        } else {
          start = lastViewed;
          elencoLezioni.scrollTo({ top: 0 })
          alert(`Lezione non trovata. La riproduzione partirà dall'ultima lezione successiva a quella memoria, ovvero "${pillows[start + 1].innerText}"\nMODULO: ${pillows[start + 1].offsetParent.firstChild.innerText}`);
        }
      }
    }
  } else {
    if (confirm("Nessuna lezione precedentemente visualizzata.\nLa riproduzione partirà dalla prima lezione.\nConfermare per procedere o annullare per inserire una lezione a scelta")) {
      start = 0;
      alert(`La riproduzione partirà dalla lezione ${pillows[0].innerText}`);
      elencoLezioni.scrollTo({ top: 0 })
    } else {
      let lessonToStart = prompt("Digita il titolo della lezione");
      if (!lessonToStart) {
        start = 0;
        elencoLezioni.scrollTo({ top: 0 })
        alert("Nessuna lezione specificata. La riproduzione partirà dalla prima lezione.");
      } else {
        const lessonIndex = pillows.findIndex(p => p.innerText.toLowerCase().includes(lessonToStart.toLowerCase()));
        if (lessonIndex !== -1) {
          start = +lessonIndex + 1;
          elencoLezioni.scrollTo({ top: pillows[start].offsetParent.offsetTop - 100, behavior: "smooth" })
          alert(`La riproduzione partirà dalla lezione ${pillows[start].innerText}`);
        } else {
          start = 0;
          elencoLezioni.scrollTo({ top: 0 })
          alert("Lezione non trovata. La riproduzione partirà dalla prima lezione.");
        }
      }
    }
  }
  // localStorage.setItem("lastViewed", start);
  // Nascondi il pulsante di controllo
  Object.assign(checkButton.style, {
    display: "none",
  });
  // Genera il pulsante di avvio della riproduzione
  Object.assign(startButton.style, {
    textAlign: "center",
    disabled: true,
    display: "block",
    boxSizing: "border-box",
    fontSize: "2rem",
    fontWeight: 700,
    width: "fit-content",
    minWidth: "fit-content",
    maxHeight: "fit-content",
    padding: "10px 20px",
    backgroundColor: "#4CAF50",
    color: "white",
    borderRadius: "0.5rem",
    border: "none",
    cursor: "pointer",
    transition: "all 0.5s ease-in-out",
  });
  startButton.addEventListener("click", () => {
    countdown(startCycle);
  });
  divElement.appendChild(startButton);
  stampaDurataTotaleDelleLezioni();
}


const startCycle = () => {
  // ELIMINARE QUESTI EFFETTI E COUNTER DA METTERE A SCHERMO
  divElement.style.opacity = "0";
  divElement.style.transform = "translate(0px, -400px)"
  setTimeout(() => {
    divElement.remove();
    pillows[start].click();
    console.log(`In riproduzione: ${start} ${pillows[start].innerText}\nMODULO: ${pillows[start].offsetParent.firstChild.innerText}`);
  }, 10000);
  // CICLO DI RIPRODUZIONE DELLE LEZIONI - CORE LOGIC
  for (let i = start; i <= pillows.length; i++) {
    const pillow = pillows[i];
    if (!pillow) return;
    const text = pillow.innerText.toLowerCase();
    // se la pillola è obiettivi, allora aggiungi solo mezzo secondo
    if (text.includes(fastLessons.obiettivi)) {
      timeToWait += 5000;
    } else {
      if (!!pillow.querySelector(".text-sm.text-platform-gray")) {
        // recupera la sezione relativa al tempo così da calcolare il tempo minimo di riproduzione
        const timeElement = pillow.querySelector(".text-sm.text-platform-gray").innerText;

        try {
          timeToWait += minutiSecondiInMilliSecondi(timeElement);
        } catch (err) {
          console.warn(`Errore nel parsing tempo per la pillola ${i}\nLezione: ${pil.innerText}:`, err);
        }
      }
    }

    if (i + 1 <= pillows.length) {
      // TODO inserire controllo che se è l'ultima lezione, viene stampato il messaggio di ultima lezione e viene cancellato il localStorage
      setTimeout(() => {
        localStorage.setItem("lastViewed", i);
        console.clear();
        console.log(`Ultimo riprodotto: \nID: ${i} - Titolo: ${text}\ndel Modulo: ${pillows[i].offsetParent.firstChild.innerText}`);
        console.log(`In riproduzione: \nID${i + 1} - Titolo: ${pillows[i + 1].innerText}\ndel Modulo: ${pillows[i + 1].offsetParent.firstChild.innerText}`);
        elencoLezioni.scrollTo({ top: pillows[i + 1].offsetParent.offsetTop - 100, behavior: "smooth" });
        pillows[i + 1].click();
      }, timeToWait);
    }
  }
}





// VECCHIA GUI DI CONTROLLO - DA RIMUOVERE
const startStream = () => {
  checkButton.style.backgroundColor = "#f44336";
  checkButton.textContent = "Attendere...";
  closeAllLessons()
  startGetLessons();
  startGetPillows();
  checkLastLesson();
}

const divElement = document.createElement("div");
const checkButton = document.createElement("button");
const startButton = document.createElement("button");
const hint = document.createElement("p");
checkButton.textContent = "Avvia analisi";
startButton.textContent = "Avvia riproduzione";
hint.innerHTML = "Posizionarsi sull'ultimo video completato (con la barra al 100%).<br>Cliccare sul pulsante sottostante e, quando richiesto, confermare o inserire il titolo dell'ultima lezione visualizzata.<br>La riproduzione partirà dalla lezione successiva a quella indicata.";

Object.assign(divElement.style, {
  display: "flex",
  jusfityContent: "center",
  alignItems: "center",
  flexDirection: "column",
  position: "fixed",
  boxSizing: "border-box",
  // top: "20px",
  bottom: "20px",
  left: "105px",
  // right: "0",
  margin: "20px",
  width: "50vw",
  // height: "50vh",
  padding: "30px 30px",
  backgroundColor: "#ffffff",
  borderRadius: "0.5rem",
  zIndex: 1000,
  border: "1px solid #bd2c2cff",
  transition: "all 0.5s ease-in-out",
});

Object.assign(hint.style, {
  margin: "0",
  marginBottom: "20px",
  padding: "0",
  fontSize: "1.1rem",
  fontWeight: 400,
  width: "80%",
  color: "black",
  textAlign: "center",
});

Object.assign(checkButton.style, {
  textAlign: "center",
  display: "block",
  boxSizing: "border-box",
  fontSize: "2rem",
  fontWeight: 700,
  width: "fit-content",
  minWidth: "fit-content",
  maxHeight: "fit-content",
  padding: "10px 20px",
  backgroundColor: "#af9d4cff",
  color: "white",
  borderRadius: "0.5rem",
  border: "none",
  cursor: "pointer",
  transition: "all 0.5s ease-in-out",
});

divElement.appendChild(hint);
divElement.appendChild(checkButton);

document.body.appendChild(divElement);
checkButton.addEventListener("click", () => {
  startStream();
});
// -------------------------------


// TODO Calcolare e stampare a schermo il tempo totale di riproduzione di tutte le lezioni, quindi il tempo totale di studio e un suggerimento che mettendolo ad 1.25x si risparmia X ore
// TODO Aggiungere nel modale anche il pulsante per eseguire i test di file lezione con risposte automatiche (a pagamento)
// TODO Inserire disclaimer per l'università che questo script è realizzato solo per permettere agli studenti di eseguire i video
// TODO Aggiungere funzione di controllo per verificare che nessun video sia a meno del 100%
// TODO Aggiungere controllo per recuperare solo i video non completati e predisporre anche scelta dell'utente se vuole riprodurre tutti e salvare i video oppure solo quelli non completati
// TODO Aggiungere funzione che all'onload verifica se la pagina è lms.mercatorum etc per far apparire un popup sull'icona del plugin 
// TODO Aggiungere ciclo per recuperare tutti i link dei video e scaricarli o come lista in un JSON così da poterli scaricare in un secondo momento, oppure innestando un iframe e manipolare lo stesso iniettando il click sul pulsante download
// TODO Aggiungere ciclo per recuperare tutti i link delle dispense e scaricarle o come lista in un JSON così da poterle scaricare in un secondo momento, oppure innestando un iframe e manipolare lo stesso iniettando il click sul pulsante download

// TODO Aggiungere un box shadow al divElement per renderlo più visibile
// TODO Inserire logica per cui se il titolo è sbagliato viene comunicato e richiesto nuovamente. Se l'utente lo specifica, allora viene chiuso il loop
// TODO Sviluppare tutta la logica in Object Oriented Programming, quindi creare una classe Lezione che contiene tutte le informazioni della lezione, come il titolo, il tempo di riproduzione, il link al video, il link alla dispensa, ecc. e una classe LMS che gestisce tutte le lezioni, le pillole e le interazioni con l'utente. In questo modo si potrà gestire meglio il codice e renderlo più modulare e riutilizzabile.
// TODO Gestire l'integrazione con OpenAI e il file VTT (sottotitoli). Il prompt deve passare il file .vtt così che OpenAI possa comprendere il contenuto della lezione e supportare lo studente nella comprensione dell'argomento rispondendo in modo preciso e puntuale alle domande poste. Quindi, aggiungere un'area con il container per la chat


// SCARICARE IL VIDEO DELLA LEZIONE - da eseguire ad ogni riproduzione di video (deve essere aperto in un iframe)


// SCARICARE LA DISPENSA DELLA LEZIONE - da eseguire per ogni lezione // al recupero del "lessons" va eseguito il controllo per recuperare la dispensa (deve essere aperto in un iframe)



// ESEGUI TEST DI VERIFICA IN AUTOMATICO
let buttonsEsegui = document.getElementsByClassName("bg-white border-platform-primary text-platform-primary hover:bg-platform-primary-light   duration-500 min-w-[90px] px-4 py-1.5 rounded-md border text-center w-30 text-sm")

let eseguiTest = () => {
  for (let btn of buttonsEsegui) {
    if (btn.innerText.toLowerCase().includes("esegui")) {
      doOneTest(btn);
    }
  }
}

let doOneTest = (button) => {
  setTimeout(() => {
    button.click();
    // recupera gli elementi che compongono domande e risposte
    // seleziona le risposte a caso
    // clicca su invia

    console.log("Eseguito test");
  }, 20000);
}