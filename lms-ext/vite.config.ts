import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';
import tailwindcss from '@tailwindcss/vite';

// https://vitejs.dev/config/
export default defineConfig(({ command, mode }) => {
  // `vite build --mode store` (npm run package) è la build per il Chrome Web
  // Store: senza il download di video e sottotitoli, che nella build personale
  // si avvia dalla console del pannello (src/panel/console-tools.ts).
  const store = mode === 'store';

  return {
    plugins: [react(), tailwindcss(), crx({ manifest })],
    define: {
      // Sostituito alla compilazione: i blocchi `if (__MEDIA_TOOLS__)` spariscono
      // dalla build per lo store, insieme al codice che usano.
      __MEDIA_TOOLS__: JSON.stringify(!store),
    },
    build: {
      // In dev (`npm run dev`) crxjs riscrive la cartella di output con stub che
      // puntano a localhost: la teniamo separata, così `dist/` resta sempre il
      // pacchetto da caricare in Chrome. Anche la build per lo store ha la sua
      // cartella, per non sovrascrivere quella personale.
      outDir: command === 'serve' ? 'dev-dist' : store ? 'dist-store' : 'dist',
    },
  };
});
