/**
 * LMS (Learning Management System) player
 *
 * Questo file contiene la conversione del codice JavaScript fornito dal
 * committente in TypeScript orientato agli oggetti. Sono stati creati tre
 * componenti principali: Lesson, LMS e UI. La classe Lesson rappresenta
 * una singola lezione (o “pillola”), mentre LMS gestisce il flusso delle
 * lezioni e le interazioni con lʼarchivio locale. Infine UI incapsula la
 * logica del modale e dei pulsanti di controllo.
 *
 * Nota: questo codice è stato pensato per essere eseguito allʼinterno
 * della pagina LMS esistente e utilizza le API del browser (DOM e
 * localStorage). Per sfruttare appieno i controlli OOP è necessario
 * compilare questo file con TypeScript e includere il risultato in un
 * contesto HTML.
 */

// Tipi per le stringhe speciali che indicano pillole "veloci"
interface FastLessons {
  /**
   * Titolo della pillola obiettivi. Le pillole con questo testo nel
   * titolo verranno riprodotte solo per pochi secondi.
   */
  obiettivi: string;
  /**
   * Titolo della pillola di fine lezione. Al momento non viene usato,
   * ma può servire per unʼestensione futura.
   */
  fine_lezione: string;
  /**
   * Titolo della pillola dispensa. Al momento non viene usato,
   * ma può servire per unʼestensione futura.
   */
  dispensa: string;
}

/**
 * Rappresenta una singola pillola/lezione sul portale. Tiene traccia
 * dellʼelemento DOM corrispondente e di alcune proprietà utili.
 */
class Lesson {
  /** Riferimento al nodo HTML che rappresenta la pillola */
  public readonly element: HTMLElement;
  /** Titolo della lezione, estratto dal testo del nodo */
  public readonly title: string;
  /** Nome del modulo che contiene la lezione */
  public readonly moduleName: string;
  /** Durata della lezione in millisecondi, se calcolabile */
  public readonly durationMs: number | null;

  constructor(element: HTMLElement) {
    this.element = element;
    this.title = element.innerText.trim();
    // Recupera il nome del modulo dal padre (accordion) se disponibile
    const parent = element.offsetParent as HTMLElement;
    this.moduleName = parent && parent.firstChild
      ? (parent.firstChild as HTMLElement).innerText
      : "";
    // Cerca lʼelemento contenente la durata (span con classe text-sm.text-platform-gray)
    const timeEl = element.querySelector<HTMLElement>(
      ".text-sm.text-platform-gray"
    );
    if (timeEl) {
      const text = timeEl.innerText;
      try {
        this.durationMs = Lesson.parseTimeString(text);
      } catch {
        this.durationMs = null;
      }
    } else {
      this.durationMs = null;
    }
  }

  /**
   * Converte una stringa di tempo nel formato "MM:SS" in millisecondi.
   * Se i secondi o i minuti non sono validi, genera un errore.
   * @param timeStr stringa del tipo "MM:SS"
   */
  public static parseTimeString(timeStr: string): number {
    const trimmed = timeStr.trim();
    const parts = trimmed.split(":");
    if (parts.length !== 2) {
      throw new Error(`Formato non valido: "${timeStr}". Usa "MM:SS"`);
    }
    const minuti = Number(parts[0]);
    const secondi = Number(parts[1]);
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
    // Si moltiplica per 1000 per ottenere i millisecondi. Si prevede un fattore
    // aggiuntivo nel tempo complessivo (0.9) per tenere conto del buffer di
    // riproduzione, come da codice originale.
    return (minuti * 60 + secondi) * 1000 * 0.9;
  }

  /**
   * Esegue il click sul nodo DOM, avviando la riproduzione della lezione.
   */
  public play(): void {
    this.element.click();
  }
}

/**
 * Gestisce lʼinsieme delle lezioni e il ciclo di riproduzione.
 */
class LMS {
  /** Oggetto contenente parole chiave per le pillole veloci */
  private fastLessons: FastLessons = {
    obiettivi: "obiettivi",
    fine_lezione: "test di fine lezione",
    dispensa: "dispensa"
  };
  /** Array contenente tutte le lezioni (Lesson) recuperate dalla pagina */
  public lessons: Lesson[] = [];
  /** Indice da cui partire con la riproduzione */
  public startIndex = 0;
  /** Millisecondi da attendere prima di passare alla lezione successiva */
  private timeToWait = 5000;
  /** Riferimento al contenitore elenco lezioni (scrollable) */
  private elencoLezioni: HTMLElement | null = null;

  constructor() {
    // Recupera lʼelemento contenitore in cui scorrono le lezioni. In caso non
    // fosse presente, rimane null e lo scroll sarà ignorato.
    this.elencoLezioni = document.querySelector<HTMLElement>(
      ".w-full.text-lg.mb-4.overflow-auto"
    );
  }

  /**
   * Recupera tutti gli elementi accordion che rappresentano le lezioni e li
   * espande per poter accedere alle pillole interne. Questa funzione
   * popola lʼarray this.lessons.
   */
  public getAllLessons(): void {
    const lessonAccordions = Array.from(
      document.getElementsByClassName(
        "bg-white text-base border font-sans font-semibold"
      )
    );
    const lessonsClickables = lessonAccordions.map((lesson) => {
      return (lesson as HTMLElement).querySelector(
        ".block.w-11/12"
      ) as HTMLElement;
    });
    // Espande gli accordion con un ritardo tra un click e lʼaltro
    lessonsClickables.forEach((lesson, index) => {
      setTimeout(() => {
        lesson.click();
      }, index * 1500);
    });
  }

  /**
   * Recupera tutte le pillole (le vere lezioni) allʼinterno degli accordion.
   * Popola lʼarray this.lessons con istanze di Lesson.
   */
  public getAllPillows(): void {
    const allPillows = Array.from(
      document.getElementsByClassName(
        "border-t hover:bg-platform-hover-light"
      )
    );
    const pillows = allPillows
      .map((pillow) => {
        return (pillow as HTMLElement).querySelector(
          ".pr-3.py-2.flex.items-center.font-normal.cursor-pointer"
        ) as HTMLElement | null;
      })
      .filter((pillow): pillow is HTMLElement => pillow !== null);
    this.lessons = pillows.map((p) => new Lesson(p));
    console.log(`Trovate ${this.lessons.length} pillole.`);
  }

  /**
   * Restituisce la durata totale di tutte le lezioni, in millisecondi. La
   * durata totale viene calcolata sommando i millisecondi di tutte le
   * Lesson; se una lezione non ha durata (durationMs = null) viene ignorata.
   */
  public calculateTotalDuration(): number {
    return this.lessons.reduce((total, lesson) => {
      return lesson.durationMs ? total + lesson.durationMs : total;
    }, 0);
  }

  /**
   * Avvia il ciclo di riproduzione delle lezioni a partire da
   * this.startIndex. Aggiorna localStorage con lʼindice della lezione
   * appena completata e scorre la lista durante la riproduzione.
   */
  public startCycle(): void {
    // Nasconde il modale (UI gestirà questo effetto dallʼesterno)
    for (let i = this.startIndex; i < this.lessons.length; i++) {
      const lesson = this.lessons[i];
      if (!lesson) return;
      const lowerTitle = lesson.title.toLowerCase();
      // Aggiorna tempo dʼattesa per obiettivi
      if (lowerTitle.includes(this.fastLessons.obiettivi)) {
        this.timeToWait += 5000;
      } else {
        if (lesson.durationMs !== null) {
          this.timeToWait += lesson.durationMs;
        }
      }
      // Se esiste una lezione successiva, pianifica il passaggio a quella
      if (i + 1 < this.lessons.length) {
        const nextLesson = this.lessons[i + 1];
        setTimeout(() => {
          localStorage.setItem("lastViewed", String(i));
          console.clear();
          console.log(
            `Ultimo riprodotto: \nID: ${i} - Titolo: ${lesson.title}\ndel Modulo: ${lesson.moduleName}`
          );
          console.log(
            `In riproduzione: \nID${i + 1} - Titolo: ${nextLesson.title}\ndel Modulo: ${nextLesson.moduleName}`
          );
          // Scrolla lʼelenco per portare in vista la nuova lezione
          if (this.elencoLezioni && nextLesson.element.offsetParent) {
            this.elencoLezioni.scrollTo({
              top:
                (nextLesson.element.offsetParent as HTMLElement).offsetTop -
                100,
              behavior: "smooth"
            });
          }
          nextLesson.play();
        }, this.timeToWait);
      }
    }
  }
}

/**
 * Gestisce la creazione del modale e le interazioni con lʼutente. Questa
 * classe è responsabile del rendering del modale con i pulsanti, della
 * richiesta di conferma dellʼultima lezione visionata e del calcolo
 * iniziale dello startIndex. Comunica con unʼistanza di LMS per
 * avviare la riproduzione.
 */
class UI {
  private lms: LMS;
  private modalDiv: HTMLDivElement;
  private checkButton: HTMLButtonElement;
  private startButton: HTMLButtonElement;
  private hint: HTMLParagraphElement;

  constructor(lms: LMS) {
    this.lms = lms;
    // Crea gli elementi DOM del modale
    this.modalDiv = document.createElement("div");
    this.checkButton = document.createElement("button");
    this.startButton = document.createElement("button");
    this.hint = document.createElement("p");
    // Popola testualmente
    this.checkButton.textContent = "Avvia analisi";
    this.startButton.textContent = "Avvia riproduzione";
    this.hint.innerHTML =
      "Posizionarsi sull'ultimo video completato (con la barra al 100%).<br>Cliccare sul pulsante sottostante e, quando richiesto, confermare o inserire il titolo dell'ultima lezione visualizzata.<br>La riproduzione partirà dalla lezione successiva a quella indicata.";
    // Applica gli stili al modale (può essere esteso per definire box shadow)
    Object.assign(this.modalDiv.style, {
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      flexDirection: "column",
      position: "fixed",
      boxSizing: "border-box",
      bottom: "20px",
      left: "105px",
      margin: "20px",
      width: "50vw",
      padding: "30px 30px",
      backgroundColor: "#ffffff",
      borderRadius: "0.5rem",
      zIndex: "1000",
      border: "1px solid #bd2c2cff",
      transition: "all 0.5s ease-in-out",
      // Possibile TODO: aggiungere boxShadow per renderlo più visibile
      boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)"
    } as CSSStyleDeclaration);
    Object.assign(this.hint.style, {
      margin: "0",
      marginBottom: "20px",
      padding: "0",
      fontSize: "1.1rem",
      fontWeight: "400",
      width: "80%",
      color: "black",
      textAlign: "center"
    } as CSSStyleDeclaration);
    Object.assign(this.checkButton.style, {
      textAlign: "center",
      display: "block",
      boxSizing: "border-box",
      fontSize: "2rem",
      fontWeight: "700",
      width: "fit-content",
      minWidth: "fit-content",
      maxHeight: "fit-content",
      padding: "10px 20px",
      backgroundColor: "#af9d4cff",
      color: "white",
      borderRadius: "0.5rem",
      border: "none",
      cursor: "pointer",
      transition: "all 0.5s ease-in-out"
    } as CSSStyleDeclaration);
    // Componi il DOM
    this.modalDiv.appendChild(this.hint);
    this.modalDiv.appendChild(this.checkButton);
    document.body.appendChild(this.modalDiv);
    // Eventi
    this.checkButton.addEventListener("click", () => this.startStream());
  }

  /**
   * Gestisce la sequenza di avvio: recupera le lezioni, le pillole e
   * chiede allʼutente lʼultima lezione visionata. Imposta quindi
   * lʼindice da cui riprendere (this.lms.startIndex) e rende visibile
   * il pulsante di riproduzione.
   */
  private startStream(): void {
    this.checkButton.style.backgroundColor = "#f44336";
    this.checkButton.textContent = "Attendere...";
    // Recupera e popola le lezioni
    this.lms.getAllLessons();
    // Aspetta che gli accordion siano espansi prima di cercare le pillole
    setTimeout(() => {
      this.lms.getAllPillows();
      // Dopo avere recuperato tutte le pillole, chiede quale è stata lʼultima visionata
      this.checkLastLessonViewed();
    }, 10000);
  }

  /**
   * Controlla localStorage per verificare se esiste una lezione già
   * visionata. Se presente chiede allʼutente se riprendere da lì o
   * specificarne unʼaltra. Aggiorna lʼindice lms.startIndex in
   * conseguenza.
   */
  private checkLastLessonViewed(): void {
    const lastViewedRaw = localStorage.getItem("lastViewed");
    const lastViewed = lastViewedRaw ? Number(lastViewedRaw) : null;
    const pillows = this.lms.lessons;
    const elenco = this.lms['elencoLezioni'];
    if (!pillows || pillows.length === 0) return;
    if (lastViewed !== null && !isNaN(lastViewed)) {
      // Se esiste unʼultima lezione salvata
      if (
        elenco &&
        pillows[lastViewed] &&
        pillows[lastViewed].element.offsetParent
      ) {
        elenco.scrollTo({
          top:
            (pillows[lastViewed].element.offsetParent as HTMLElement).offsetTop -
            100,
          behavior: "smooth"
        });
      }
      const conferma = confirm(
        `Ultima lezione visualizzata: ${pillows[lastViewed].title}\nMODULO: ${pillows[lastViewed].moduleName}`
      );
      if (conferma) {
        this.lms.startIndex = lastViewed + 1;
        alert(
          `La riproduzione partirà dalla lezione ${
            pillows[this.lms.startIndex].title
          }\nMODULO: ${
            pillows[this.lms.startIndex].moduleName
          }`
        );
      } else {
        this.promptForLesson();
      }
    } else {
      // Nessuna lezione precedentemente visualizzata
      const conferma = confirm(
        "Nessuna lezione precedentemente visualizzata.\nLa riproduzione partirà dalla prima lezione.\nConfermare per procedere o annullare per inserire una lezione a scelta"
      );
      if (conferma) {
        this.lms.startIndex = 0;
        alert(
          `La riproduzione partirà dalla lezione ${pillows[0].title}`
        );
      } else {
        this.promptForLesson();
      }
    }
    // Nasconde il pulsante "Avvia analisi" e mostra "Avvia riproduzione"
    Object.assign(this.checkButton.style, {
      display: "none"
    });
    Object.assign(this.startButton.style, {
      textAlign: "center",
      display: "block",
      boxSizing: "border-box",
      fontSize: "2rem",
      fontWeight: "700",
      width: "fit-content",
      minWidth: "fit-content",
      maxHeight: "fit-content",
      padding: "10px 20px",
      backgroundColor: "#4CAF50",
      color: "white",
      borderRadius: "0.5rem",
      border: "none",
      cursor: "pointer",
      transition: "all 0.5s ease-in-out"
    } as CSSStyleDeclaration);
    this.startButton.disabled = false;
    this.startButton.addEventListener("click", () => {
      this.countdown(() => this.lms.startCycle());
    });
    this.modalDiv.appendChild(this.startButton);
    // Stampa la durata totale delle lezioni nella console
    const total = this.lms.calculateTotalDuration();
    const totalMinutes = Math.floor(total / 60000);
    const totalSeconds = Math.floor((total % 60000) / 1000);
    const totalHours = Math.floor(totalMinutes / 60);
    console.log(
      `Durata totale delle lezioni: ${totalHours} ore e ${
        totalMinutes % 60
      } minuti e ${totalSeconds} secondi`
    );
  }

  /**
   * Chiede allʼutente di inserire il titolo della lezione dalla quale
   * riprendere. Se il titolo non viene trovato, ricomincia da inizio.
   */
  private promptForLesson(): void {
    const pillows = this.lms.lessons;
    let lessonToStart = prompt("Digita il titolo della lezione");
    if (!lessonToStart) {
      // Nessuna lezione specificata, parte dalla prima
      this.lms.startIndex = 0;
      alert(
        "Nessuna lezione specificata. La riproduzione partirà dalla prima lezione."
      );
      return;
    }
    const lessonIndex = pillows.findIndex((p) =>
      p.title.toLowerCase().includes(lessonToStart!.toLowerCase())
    );
    if (lessonIndex !== -1) {
      this.lms.startIndex = lessonIndex + 1;
      const nextLesson = pillows[this.lms.startIndex];
      if (nextLesson) {
        const elenco = this.lms['elencoLezioni'];
        if (elenco && nextLesson.element.offsetParent) {
          elenco.scrollTo({
            top:
              (nextLesson.element.offsetParent as HTMLElement).offsetTop - 100,
            behavior: "smooth"
          });
        }
        alert(
          `La riproduzione partirà dalla lezione ${nextLesson.title}\nMODULO: ${nextLesson.moduleName}`
        );
      } else {
        this.lms.startIndex = 0;
        alert(
          "Indice lezione non valido. La riproduzione partirà dalla prima lezione."
        );
      }
    } else {
      this.lms.startIndex = 0;
      alert(
        "Lezione non trovata. La riproduzione partirà dalla prima lezione."
      );
    }
  }

  /**
   * Esegue un countdown visivo nel log della console e poi
   * esegue la callback.
   * @param callback funzione da eseguire al termine del countdown
   */
  private countdown(callback: () => void): void {
    callback();
    let countdown = 10;
    const interval = setInterval(() => {
      console.clear();
      console.log(
        `Inizio riproduzione tra ${countdown} ${
          countdown === 1 ? "secondo" : "secondi"
        }`
      );
      countdown--;
      if (countdown < 0) {
        clearInterval(interval);
        console.clear();
      }
    }, 1000);
  }
}

// Allʼavvio della pagina, crea lʼistanza LMS e UI
document.addEventListener("DOMContentLoaded", () => {
  const lms = new LMS();
  // eslint-disable-next-line no-new
  new UI(lms);
});