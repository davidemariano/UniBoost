// ─── Tutor Ambra: contesto, stile delle risposte e stream ────────────────────

import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { AmbraAsk, AmbraStreamEvent } from '../shared/messages';
import { AMBRA_PORT } from '../shared/messages';
import { toPlainText } from '../shared/plain-text';
import {
  AMBRA_SYSTEM,
  TEST_SYSTEM,
  buildOpeningMessage,
  buildTestFallback,
  buildTestOpening,
  contextKeyOf,
} from '../shared/prompts';
import { hasExtensionApis } from './bridge';
import { isShowcase } from './mock';

export {
  AMBRA_SYSTEM,
  TEST_SYSTEM,
  buildOpeningMessage,
  buildTestFallback,
  buildTestOpening,
  contextKeyOf,
  toPlainText,
};

const MAX_PDF_PAGES = 12;
const MAX_PDF_CHARS = 12000;

/** pdf.js pesa ~1MB: lo carichiamo solo quando serve davvero una dispensa. */
const loadPdfjs = async () => {
  const lib = await import('pdfjs-dist');
  // Il worker viene servito dall'estensione: MV3 vieta gli script remoti.
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  return lib;
};

export const extractPdfText = async (url: string): Promise<string> => {
  try {
    const pdfjsLib = await loadPdfjs();
    const pdf = await pdfjsLib.getDocument({ url }).promise;
    const pages = Math.min(pdf.numPages, MAX_PDF_PAGES);
    let text = '';
    for (let i = 1; i <= pages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += `${content.items.map((item) => ('str' in item ? item.str : '')).join(' ')}\n`;
      if (text.length > MAX_PDF_CHARS) break;
    }
    return text.slice(0, MAX_PDF_CHARS);
  } catch {
    // Dispensa non raggiungibile: si prosegue con il solo contesto disponibile.
    return '';
  }
};

// ─── Stream ──────────────────────────────────────────────────────────────────

export interface AmbraResult {
  text: string;
  interactionId?: string;
  error?: string;
  retryWithoutState?: boolean;
}

export interface AmbraRequest extends Omit<AmbraAsk, 'type'> {
  /** Riceve il testo accumulato finora, già ripulito. */
  onChunk: (text: string) => void;
}

// Risposta simulata, coerente con il corso finto di `mock.ts`.
const PREVIEW_REPLY = `Per l'art. 2082 del codice civile è imprenditore chi esercita professionalmente un'attività economica organizzata al fine della produzione o dello scambio di beni o di servizi.

• Professionalità: l'attività è abituale, anche se non esclusiva.
• Organizzazione: l'imprenditore coordina capitale e lavoro, propri o altrui.
• Economicità: i ricavi devono almeno coprire i costi.

Vuoi qualche domanda di verifica su questi requisiti?`;

const PREVIEW_NOTE = "Questa è un'anteprima locale: su Chrome risponde il modello configurato.";

/** Simula lo stream fuori da Chrome, così l'anteprima resta usabile. */
export const previewStream = async (onChunk: (text: string) => void): Promise<AmbraResult> => {
  // Nella vetrina per gli screenshot la nota d'anteprima non serve.
  const reply = isShowcase() ? PREVIEW_REPLY : `${PREVIEW_REPLY}\n\n${PREVIEW_NOTE}`;
  const words = reply.split(' ');
  let text = '';
  for (const word of words) {
    text += (text ? ' ' : '') + word;
    onChunk(toPlainText(text));
    await new Promise((r) => setTimeout(r, 25));
  }
  return { text: toPlainText(text), interactionId: 'anteprima' };
};

/**
 * Invia la domanda al service worker e riceve la risposta a pezzi.
 * Con `previousInteractionId` la cronologia resta sui server del modello:
 * non rispediamo la conversazione a ogni domanda.
 */
export const streamAmbra = ({
  prompt,
  systemInstruction,
  previousInteractionId,
  onChunk,
}: AmbraRequest): Promise<AmbraResult> => {
  if (!hasExtensionApis()) return previewStream(onChunk);

  return new Promise<AmbraResult>((resolve) => {
    let raw = '';
    let settled = false;
    const finish = (result: AmbraResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    let port: chrome.runtime.Port;
    try {
      port = chrome.runtime.connect({ name: AMBRA_PORT });
    } catch {
      finish({ text: '', error: 'Impossibile contattare il service worker.' });
      return;
    }

    port.onMessage.addListener((event: AmbraStreamEvent) => {
      if (event.type === 'CHUNK') {
        raw += event.text;
        onChunk(toPlainText(raw));
        return;
      }
      if (event.type === 'DONE') {
        finish({ text: toPlainText(raw), interactionId: event.interactionId });
      } else {
        finish({
          text: toPlainText(raw),
          error: event.error,
          retryWithoutState: event.retryWithoutState,
        });
      }
      port.disconnect();
    });

    port.onDisconnect.addListener(() => {
      finish({ text: toPlainText(raw), error: raw ? undefined : 'Connessione interrotta.' });
    });

    const ask: AmbraAsk = { type: 'ASK', prompt, systemInstruction, previousInteractionId };
    port.postMessage(ask);
  });
};
