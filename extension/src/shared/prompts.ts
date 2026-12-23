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

// ─── Gemini Nano ─────────────────────────────────────────────────────────────
// Il modello locale ha una finestra di contesto piccola, ma Chrome non scarta
// mai il prompt di sistema: il materiale della lezione va lì, ritagliato su
// misura, così resta disponibile per tutta la conversazione.

export const NANO_SYSTEM = `Sei Ambra, tutor universitaria. Rispondi sempre e solo in italiano, in modo
chiaro e ordinato, con definizioni precise ed esempi concreti. Usa il materiale della lezione riportato
qui sotto; se non contiene la risposta, rispondi con le tue conoscenze e dichiaralo.

${STYLE_RULES}`;

/** Quanto di una fonte è entrato nel prompt. */
export type Inclusion = 'full' | 'partial' | 'none';

export interface NanoSystemPrompt {
  text: string;
  transcript: Inclusion;
  pdf: Inclusion;
}

const SECTION_SEPARATOR = '\n\n---\n\n';
const TRANSCRIPT_HEADER = '[TRASCRIZIONE DEL VIDEO]\n';
const PDF_HEADER = '[DISPENSA PDF DELLA LEZIONE]\n';
const CLIP_MARK = ' […]';
/** Sotto questa soglia un estratto non serve: meglio ometterlo. */
const MIN_EXCERPT = 200;

/** Accorcia a fine parola entro `max` caratteri, segnalando il taglio. */
const clip = (text: string, max: number): string => {
  if (text.length <= max) return text;
  if (max < MIN_EXCERPT) return '';
  const cut = text.slice(0, max - CLIP_MARK.length);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > cut.length * 0.8 ? cut.slice(0, lastSpace) : cut).trimEnd() + CLIP_MARK;
};

const inclusionOf = (included: string, full: string): Inclusion =>
  !included ? 'none' : included.length < full.length ? 'partial' : 'full';

/**
 * Prompt di sistema per Gemini Nano: regole + lezione aperta + materiale, entro
 * `maxChars` caratteri (`Infinity` per includere tutto). La trascrizione ha la
 * precedenza (almeno il 60% dello spazio), la dispensa prende il resto.
 */
export const buildNanoSystem = (
  context: AiContext | null,
  pdfText: string,
  maxChars: number,
): NanoSystemPrompt => {
  const head = [NANO_SYSTEM];
  if (context?.lessonTitle) {
    head.push(`[LEZIONE APERTA]\nSezione: ${context.moduleName}\nPillola: ${context.lessonTitle}`);
  }
  const base = head.join(SECTION_SEPARATOR);
  const fullTranscript = context?.transcript ?? '';

  // Spazio per il materiale, al netto di regole, intestazioni e separatori.
  const overhead =
    (fullTranscript ? SECTION_SEPARATOR.length + TRANSCRIPT_HEADER.length : 0) +
    (pdfText ? SECTION_SEPARATOR.length + PDF_HEADER.length : 0);
  const room = Math.max(0, maxChars - base.length - overhead);
  const transcriptRoom = pdfText ? Math.max(Math.floor(room * 0.6), room - pdfText.length) : room;
  const transcript = clip(fullTranscript, transcriptRoom);
  const pdf = clip(pdfText, room - transcript.length);

  const sections = [base];
  if (transcript) sections.push(TRANSCRIPT_HEADER + transcript);
  if (pdf) sections.push(PDF_HEADER + pdf);
  return {
    text: sections.join(SECTION_SEPARATOR),
    transcript: inclusionOf(transcript, fullTranscript),
    pdf: inclusionOf(pdf, pdfText),
  };
};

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

// ─── Preparazione al test con Gemini Nano ────────────────────────────────────
// La trascrizione di una lezione intera non entra nella finestra di Nano: si
// tengono le parti che parlano dei concetti delle domande, nell'ordine
// originale, segnando i salti. Le domande servono solo a scegliere cosa spiegare.

const NANO_TEST_RULES = `Sei Ambra, tutor universitaria che prepara uno studente al test di fine
lezione. Rispondi sempre e solo in italiano. Spieghi i concetti con precisione usando il materiale
riportato qui sotto, ma non riveli mai quale opzione di risposta è corretta, non citi le lettere
A/B/C/D e non fai riferimento esplicito alle domande.

${STYLE_RULES}`;

/** Richiesta del ripasso: il materiale è già nel prompt di sistema. */
export const NANO_TEST_REQUEST = `Scrivi il ripasso della lezione: un testo discorsivo, organizzato per
argomenti, che spieghi ogni concetto necessario a rispondere alle domande del test e definisca con
precisione i termini che compaiono nelle opzioni. Non indicare quale opzione è corretta, non citare
le lettere e non fare riferimento alle domande.`;

const TEST_TRANSCRIPT_HEADER = '[TRASCRIZIONE DELLA LEZIONE]\n';
const RECAP_HEADER = '[RIPASSO GIÀ PREPARATO]\n';
/** Ampiezza dei brani in cui si divide la trascrizione. */
const CHUNK_CHARS = 700;

/** Parole frequenti che non dicono nulla sull'argomento (senza accenti). */
const STOPWORDS = new Set(
  (
    'della delle dello degli dalla dalle dagli dallo nella nelle negli nello sulla sulle sugli sullo ' +
    'alla alle agli allo sono essere viene vengono questo questa questi queste quello quella quelli ' +
    'quelle quale quali come quando perche anche oppure ovvero tutti tutte tutto sempre dove cosa ' +
    'loro ogni molto hanno avere fatto modo parte tipo caso casi base solo senza secondo seguente ' +
    'seguenti risposta risposte corretta corrette vero falso indicare affermazione affermazioni ' +
    'nessuna nessuno entrambe stesso stessa altri altre altro essa esso essi cioe infatti quindi'
  ).split(' '),
);

/** Radici delle parole significative: le prime sei lettere bastano per le flessioni italiane. */
const stemsOf = (text: string): Set<string> => {
  const words =
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .match(/[a-z]{4,}/g) ?? [];
  return new Set(words.filter((word) => !STOPWORDS.has(word)).map((word) => word.slice(0, 6)));
};

/** Brani di circa `CHUNK_CHARS` caratteri, chiusi a fine frase quando possibile
 *  (i sottotitoli spesso non hanno punteggiatura: si taglia comunque). */
const chunksOf = (text: string): string[] => {
  const chunks: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    current = current ? `${current} ${word}` : word;
    const sentenceEnd = /[.!?…]$/.test(word);
    if (current.length >= CHUNK_CHARS || (sentenceEnd && current.length >= CHUNK_CHARS * 0.7)) {
      chunks.push(current);
      current = '';
    }
  }
  if (current) chunks.push(current);
  return chunks;
};

/**
 * Estratto della trascrizione entro `maxChars`: i brani con più concetti in
 * comune con domande e opzioni, rimessi nell'ordine della lezione.
 */
export const excerptForQuiz = (transcript: string, quiz: QuizExtraction, maxChars: number): string => {
  if (transcript.length <= maxChars) return transcript;
  if (maxChars < MIN_EXCERPT) return '';

  const targets = stemsOf(serializeQuiz(quiz));
  const chunks = chunksOf(transcript);
  const ranked = chunks
    .map((text, index) => {
      const stems = stemsOf(text);
      let hits = 0;
      for (const stem of stems) if (targets.has(stem)) hits += 1;
      // Normalizzato sulla lunghezza: premia i brani densi, non solo quelli lunghi.
      return { index, score: hits / Math.sqrt(stems.size || 1) };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked: number[] = [];
  let used = 0;
  for (const { index } of ranked) {
    const cost = chunks[index].length + CLIP_MARK.length + 1;
    if (used + cost > maxChars) continue;
    picked.push(index);
    used += cost;
  }
  if (picked.length === 0) return clip(transcript, maxChars);

  picked.sort((a, b) => a - b);
  let excerpt = picked[0] > 0 ? '[…] ' : '';
  picked.forEach((index, position) => {
    const contiguous = position > 0 && index === picked[position - 1] + 1;
    excerpt += (position === 0 ? '' : contiguous ? ' ' : `${CLIP_MARK} `) + chunks[index];
  });
  if (picked[picked.length - 1] < chunks.length - 1) excerpt += CLIP_MARK;
  return excerpt;
};

/** Prompt di sistema del ripasso con Nano: regole, lezione, domande ed estratto della trascrizione. */
export const buildNanoTestSystem = (
  quiz: QuizExtraction,
  transcript: string,
  lessonTitles: string[],
  maxChars: number,
): NanoSystemPrompt => {
  const base = [
    NANO_TEST_RULES,
    `[LEZIONE]\n${quiz.moduleName}`,
    `[PILLOLE DELLA LEZIONE]\n${lessonTitles.map((title) => `• ${title}`).join('\n')}`,
    `[DOMANDE DEL TEST: servono solo a capire quali concetti spiegare]\n${serializeQuiz(quiz)}`,
  ].join(SECTION_SEPARATOR);
  const room = Math.max(0, maxChars - base.length - SECTION_SEPARATOR.length - TEST_TRANSCRIPT_HEADER.length);
  const excerpt = excerptForQuiz(transcript, quiz, room);
  return {
    text: excerpt ? base + SECTION_SEPARATOR + TEST_TRANSCRIPT_HEADER + excerpt : base,
    transcript: inclusionOf(excerpt, transcript),
    pdf: 'none',
  };
};

/** Domande di approfondimento con Nano: il materiale è il ripasso già scritto. */
export const buildNanoTestFollowupSystem = (
  quiz: QuizExtraction,
  summary: string,
  maxChars: number,
): NanoSystemPrompt => {
  const base = [
    NANO_TEST_RULES,
    `[LEZIONE]\n${quiz.moduleName}`,
    `[ARGOMENTI DEL TEST]\n${serializeQuiz(quiz)}`,
  ].join(SECTION_SEPARATOR);
  const room = Math.max(0, maxChars - base.length - SECTION_SEPARATOR.length - RECAP_HEADER.length);
  const recap = clip(summary, room);
  return {
    text: recap ? base + SECTION_SEPARATOR + RECAP_HEADER + recap : base,
    transcript: 'none',
    pdf: 'none',
  };
};
