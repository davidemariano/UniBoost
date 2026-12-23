// ─── Chi c'è dietro UniBoost: contenuti ──────────────────────────────────────
// Card «Informazioni» in Opzioni e invito agli altri atenei del gruppo nel
// riquadro «non collegato». Qui ci sono solo i testi: interfaccia in
// `components/About.tsx`.

export const AUTHOR = {
  name: 'Davide Mariano',
  role: 'AI Engineer · Full-stack Software Engineer',
  degree: "Laureato all'Universitas Mercatorum",
  site: { label: 'davidemariano.it', href: 'https://www.davidemariano.it/' },
} as const;

/** Perché è nato UniBoost, in due frasi. */
export const AUTHOR_STORY =
  "Lavoro, sono marito e padre e passo due ore al giorno in auto. Dopo 13 anni nell'IT conoscevo già buona parte delle materie: mi serviva studiarle senza perdere tempo, e così è nato UniBoost.";

export interface AboutHabit {
  /** Inizio della frase, in grassetto. */
  title: string;
  text: string;
  /** Link in coda alla frase: il punto finale lo aggiunge l'interfaccia. */
  link?: { label: string; href: string };
}

/** «Come lo usavo io»: il metodo dell'autore, non funzioni promesse dall'estensione. */
export const AUTHOR_HABITS: AboutHabit[] = [
  {
    title: 'Video a 1,25× o 1,5×:',
    text: 'molti docenti fanno lunghe pause mentre parlano.',
  },
  {
    title: 'Simulazioni di fine lezione',
    text: 'con la scheda Test, per avere il quadro completo della lezione.',
  },
  {
    title: 'Dispense scaricate',
    text: 'e interrogate con un modello LLM.',
  },
  {
    title: 'Podcast da ascoltare in auto',
    text: 'e flashcard, generati con',
    link: { label: 'Gemini Notebook', href: 'https://notebook.google.com/' },
  },
];

/** Invito agli studenti degli altri atenei del Gruppo Multiversity. */
export const GROUP_INVITE = {
  title: 'Studi in un altro ateneo del gruppo?',
  text: 'Per ora UniBoost funziona solo su Universitas Mercatorum. Vuoi sostenerne lo sviluppo per le altre piattaforme del Gruppo Multiversity? Contattami.',
  /** Variante mostrata quando la scheda aperta è già su un'altra piattaforma del gruppo. */
  unsupportedTitle: 'La tua piattaforma non è ancora supportata',
  unsupportedText:
    'Per ora UniBoost funziona solo sui corsi di Universitas Mercatorum. Vuoi sostenerne lo sviluppo per il tuo ateneo? Contattami: è il modo più rapido per portarlo anche qui.',
  action: 'Contattami su davidemariano.it',
} as const;
