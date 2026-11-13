/**
 * true nella build personale (`npm run build`, `npm run dev`), false in quella
 * per il Chrome Web Store (`npm run package`, cioè `vite build --mode store`).
 * Lo sostituisce Vite (`define` in vite.config.ts): nella build per lo store i
 * blocchi `if (__MEDIA_TOOLS__)` spariscono, insieme al codice che usano.
 */
declare const __MEDIA_TOOLS__: boolean;
