// ─── Prompt e istruzioni di sistema del tutor ────────────────────────────────
// Modulo puro (nessuna dipendenza dal runtime dell'estensione), così le regole
// che governano le risposte di Ambra sono verificabili in isolamento.

import type { AiContext, QuizExtraction } from './types';

const MAX_TRANSCRIPT_CHARS = 60000;

// ─── Stile delle risposte ────────────────────────────────────────────────────

const STYLE_RULES = `Regole di stile, sempre valide:
- Niente convenevoli: vietati saluti, ringraziamenti e frasi introduttive come "Ciao", "Certo",
  "Volentieri", "Sarò felice di…", "Ottima domanda". La prima frase è già contenuto utile.
- Niente markdown: nessun asterisco, cancelletto, trattino di elenco, backtick, grassetto o corsivo.
- Per gli elenchi usa il carattere "•" a inizio riga; per i titoletti scrivi la frase e vai a capo.
- Paragrafi brevi separati da una riga vuota. Scrivi sempre in italiano.`;

export const AMBRA_SYSTEM = `Sei Ambra, tutor universitaria. Spieghi con ordine, citi le definizioni
e proponi esempi concreti, restando sempre sul programma della lezione.

${STYLE_RULES}`;

export const TEST_SYSTEM = `Sei Ambra, tutor universitaria che prepara uno studente al test di
autovalutazione di una lezione. Spieghi i concetti con precisione, ma non riveli mai quale opzione
di risposta è corretta, non citi le lettere A/B/C/D e non fai riferimento esplicito alle domande.

${STYLE_RULES}`;

// ─── Composizione dei messaggi ───────────────────────────────────────────────

const serializeQuiz = (quiz: QuizExtraction): string =>
  quiz.domande
    .map(
      (question) =>
        `${question.numero}. ${question.testo}\n${question.opzioni
          .map((option) => `   ${option.lettera}) ${option.testo}`)
          .join('\n')}`,
    )
    .join('\n\n');

/** Identifica il contesto: se cambia, si apre una nuova conversazione. */
export const contextKeyOf = (context: AiContext | null, hasPdf: boolean): string =>
  context ? `${context.moduleName}|${context.lessonTitle}|${context.transcript.length}|${hasPdf}` : 'nessuno';

/** Primo messaggio di una conversazione: porta con sé il contesto della lezione. */
export const buildOpeningMessage = (
  question: string,
  context: AiContext | null,
  pdfText: string,
): string => {
  const parts: string[] = [];
  if (context?.lessonTitle) {
    parts.push(`[LEZIONE APERTA]\nSezione: ${context.moduleName}\nPillola: ${context.lessonTitle}`);
  }
  if (context?.transcript) parts.push(`[TRASCRIZIONE DEL VIDEO]\n${context.transcript}`);
  if (pdfText) parts.push(`[DISPENSA PDF DELLA LEZIONE]\n${pdfText}`);
  parts.push(`[DOMANDA DELLO STUDENTE]\n${question}`);
  return parts.join('\n\n---\n\n');
};

/**
 * Apertura della preparazione al test.
 *
 * Il test si chiama sempre "Test di fine lezione": non è un argomento a sé, ma
 * verifica l'intera lezione. Perciò il contesto è la lezione completa (tutte le
 * sue pillole), identificata dal suo titolo — lo stesso con cui vengono
 * nominate le dispense. Le risposte selezionate non sono mai presenti nel quiz.
 */
export const buildTestOpening = (
  quiz: QuizExtraction,
  transcript: string,
  lessonTitles: string[],
): string =>
  `Ti fornisco la trascrizione completa di una lezione universitaria (tutte le pillole che la
compongono) e le domande del suo test di fine lezione. Il test non ha un argomento proprio:
verifica l'intera lezione indicata qui sotto.

Scrivi un testo riassuntivo e discorsivo della lezione che:
- copra OGNI concetto necessario a rispondere a tutte le domande;
- definisca con precisione i termini che compaiono nelle opzioni di risposta;
- non indichi mai quale opzione è corretta, non citi le lettere A/B/C/D e non faccia riferimento
  esplicito alle domande;
- sia organizzato per argomenti, non per domanda.

<lezione>${quiz.moduleName}</lezione>

<pillole-della-lezione>
${lessonTitles.map((title) => `• ${title}`).join('\n')}
</pillole-della-lezione>

<trascrizione>
${transcript.slice(0, MAX_TRANSCRIPT_CHARS)}
</trascrizione>

<quiz>
${serializeQuiz(quiz)}
</quiz>`;

/** Domanda di approfondimento quando la conversazione sul server non è più
 *  disponibile: ricostruiamo il minimo indispensabile (ripasso + domande). */
export const buildTestFallback = (question: string, quiz: QuizExtraction, summary: string): string =>
  `Stiamo preparando il test di fine lezione della lezione "${quiz.moduleName}": il test verifica
l'intera lezione, non un singolo argomento.

<ripasso-della-lezione>
${summary}
</ripasso-della-lezione>

<argomenti-del-test>
${serializeQuiz(quiz)}
</argomenti-del-test>

<domanda>${question}</domanda>`;
