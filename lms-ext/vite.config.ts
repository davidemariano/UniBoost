import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';
import tailwindcss from '@tailwindcss/vite';

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  build: {
    // In dev (`npm run dev`) crxjs riscrive la cartella di output con stub che
    // puntano a localhost: la teniamo separata, così `dist/` resta sempre il
    // pacchetto da caricare in Chrome.
    outDir: command === 'serve' ? 'dev-dist' : 'dist',
  },
}));
