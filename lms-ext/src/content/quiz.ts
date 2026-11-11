// ─── Lettura del "Test di fine lezione" ──────────────────────────────────────
// L'estensione non risponde più al posto dello studente: apre il test, ne legge
// le domande e le passa al tutor, che prepara un ripasso dell'argomento.

import type { QuizExtraction, QuizQuestion } from '../shared/types';
import { SELECTORS, queryAll, sleep } from './dom';
import { log } from './store';

/** Il container del test. Le classi Tailwind con ":" e "/" andrebbero escapate:
 *  un confronto testuale sulla className è più robusto (e regge i data-v-* volatili). */
const quizRoot = (): HTMLElement | null =>
  queryAll<HTMLElement>('div').find(
    (el) =>
      typeof el.className === 'string' &&
      el.className.includes('xl:w-7/12') &&
      el.className.includes('overflow-auto'),
  ) ?? null;

/** Testo di un nodo senza modali, immagini e formule: sporcherebbero l'innerText. */
const cleanText = (node: Element | null | undefined): string => {
  if (!node) return '';
  const clone = node.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.modal, svg, img').forEach((n) => n.remove());
  return (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim();
};

/** Domande e opzioni del test aperto nella pagina, senza la risposta selezionata. */
export const extractQuiz = (): QuizQuestion[] => {
  const root = quizRoot();
  if (!root) return [];

  const blocks = queryAll<HTMLElement>('div.mt-8.px-4', root);
  return blocks
    .map((block, index) => {
      const raw = cleanText(block.querySelector(':scope > div.text-lg'));
      const numbered = raw.match(/^(\d+)\.\s*(.*)$/s);

      const opzioni = queryAll<HTMLElement>(':scope > div.divide-y-2 > div[id]', block)
        .map((option) => ({
          lettera: option.querySelector<HTMLElement>('.w-2')?.textContent?.trim() ?? '',
          testo: cleanText(option.querySelector('.text-lg')),
        }))
        .filter((option) => option.testo);

      return {
        numero: numbered ? Number(numbered[1]) : index + 1,
        testo: numbered ? numbered[2].trim() : raw,
        opzioni,
      };
    })
    .filter((question) => question.testo && question.opzioni.length > 0);
};

/** Il test viene renderizzato dopo il caricamento della lezione. */
const waitForQuiz = (timeoutMs = 15000): Promise<QuizQuestion[]> =>
  new Promise((resolve) => {
    const immediate = extractQuiz();
    if (immediate.length > 0) return resolve(immediate);

    const observer = new MutationObserver(() => {
      const questions = extractQuiz();
      if (questions.length === 0) return;
      observer.disconnect();
      clearTimeout(timer);
      // Lasciamo assestare il rendering delle ultime domande.
      setTimeout(() => resolve(extractQuiz()), 600);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const timer = setTimeout(() => {
      observer.disconnect();
      resolve([]);
    }, timeoutMs);
  });

/** Il pulsante "Esegui": non è presente in tutte le lezioni. */
const findRunButton = (): HTMLButtonElement | null => {
  const candidates = queryAll<HTMLButtonElement>('button').filter((button) => {
    const label = (button.innerText || button.textContent || '').toLowerCase().trim();
    return label.includes('esegui') && !button.disabled;
  });
  // Prima quello con lo stile della piattaforma, per non pescare altri pulsanti.
  return candidates.find((b) => b.className.includes('border-platform-primary')) ?? candidates[0] ?? null;
};

export interface OpenTestOutcome {
  quiz?: QuizExtraction;
  error?: string;
}

/**
 * Apre il test di una lezione.
 *
 * Il test non è una pillola dell'elenco: è il pulsante "Esegui" che compare
 * dentro la pagina della lezione, subito prima del download delle dispense.
 * Quindi apriamo la lezione da una sua pillola qualsiasi e cerchiamo lì il
 * pulsante; se non c'è, quella lezione non prevede il test.
 */
export const openTest = async (
  row: HTMLElement,
  moduleName: string,
  moduleNumber: string,
): Promise<OpenTestOutcome> => {
  log('info', `Apro il test della lezione "${moduleName}"…`);
  row.click();

  // La pagina del test arriva con calma: aspettiamo finché il pulsante compare.
  let runButton: HTMLButtonElement | null = null;
  for (let attempt = 0; attempt < 8 && !runButton; attempt += 1) {
    await sleep(1500);
    runButton = findRunButton();
  }

  if (!runButton) {
    return { error: 'Questa lezione non ha un test di fine lezione: il pulsante "Esegui" non c\u2019è.' };
  }

  // La pillola aperta ha avviato il video: lo fermiamo prima di passare al test.
  document.querySelector<HTMLVideoElement>(SELECTORS.video)?.pause();
  runButton.click();
  const domande = await waitForQuiz();
  if (domande.length === 0) {
    return { error: 'Il test non si è caricato in tempo: riprova fra qualche secondo.' };
  }

  const path = location.pathname.split('/');
  log('success', `Test aperto: ${domande.length} domande estratte.`);
  return {
    quiz: {
      moduleName,
      moduleNumber,
      url: location.href,
      corso: path[2] ?? null,
      numeroLezione: path[3] ?? null,
      domande,
    },
  };
};
