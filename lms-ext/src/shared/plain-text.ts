// ─── Dal markdown al testo semplice ──────────────────────────────────────────
// Funzione pura, condivisa e testabile: ripulisce la risposta del modello dal
// markdown residuo e dall'eventuale frase di cortesia iniziale.

const OPENERS =
  /^(ciao|salve|buongiorno|buonasera|certo|certamente|volentieri|assolutamente|perfetto|eccoci|ottima domanda|con piacere)\b[^.!?\n]{0,200}[.!?]\s*/i;

/**
 * Riporta la risposta a testo semplice: toglie il markdown residuo e l'eventuale
 * frase di cortesia iniziale, che il modello a volte aggiunge comunque.
 */
export const toPlainText = (raw: string): string => {
  let text = raw
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/`/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^(\s*)[-*+]\s+/gm, '$1• ')
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')
    .replace(/__([\s\S]+?)__/g, '$1')
    .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/(^|[\s(])_(?!\s)([^_\n]+?)_(?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^\s*[-–—]{3,}\s*$/gm, '');

  const withoutOpener = text.replace(OPENERS, '');
  // Solo se resta una risposta vera: altrimenti teniamo il testo com'è.
  if (withoutOpener.trim().length > 40) text = withoutOpener;

  return text.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trimStart();
};
