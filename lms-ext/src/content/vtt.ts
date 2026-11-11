// ─── Conversione dei sottotitoli VTT in testo continuo ───────────────────────
// Funzione pura (nessun accesso al DOM): usata sia per il download in .txt
// sia per il contesto passato al tutor Ambra.

/** "00:01:02.500 --> 00:01:05.000 align:start" (anche in forma MM:SS.mmm). */
const TIMESTAMP_LINE =
  /^(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{3}\s*-->\s*(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{3}.*$/;
/** Intestazioni del formato: WEBVTT, X-TIMESTAMP-MAP, ecc. */
const HEADER_LINE = /^(?:WEBVTT.*|X-[A-Z-]+\s*[:=].*)$/i;
/** Blocchi di servizio che proseguono fino alla riga vuota successiva. */
const BLOCK_LINE = /^(?:NOTE|STYLE|REGION)\b/i;
/** Identificativo numerico della battuta (la riga "1", "2", "3"…). */
const CUE_NUMBER = /^\d+$/;

/**
 * Restituisce il parlato del VTT come **testo continuo su una sola riga**:
 * via intestazioni, timestamp, tag inline e numeri di battuta; gli a capo
 * diventano spazi singoli, così le parole a cavallo di due righe non si
 * attaccano fra loro.
 */
export const vttToPlainText = (vtt: string): string => {
  const lines = vtt.replace(/\r\n?/g, '\n').split('\n');
  const parts: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].replace(/<[^>]+>/g, '').trim();

    if (!line || HEADER_LINE.test(line) || TIMESTAMP_LINE.test(line)) continue;

    if (BLOCK_LINE.test(line)) {
      while (i + 1 < lines.length && lines[i + 1].trim() !== '') i += 1;
      continue;
    }

    // Il numero è un identificativo solo se seguito dal timestamp della battuta:
    // così una cifra che fa parte del testo (un anno, un articolo) non si perde.
    if (CUE_NUMBER.test(line) && TIMESTAMP_LINE.test((lines[i + 1] ?? '').trim())) continue;

    parts.push(line);
  }

  return parts.join(' ').replace(/\s{2,}/g, ' ').trim();
};
