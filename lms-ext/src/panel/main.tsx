import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { installConsoleTools } from './console-tools';

// Solo build personale: scaricaVideo() e scaricaSottotitoli() dalla console del
// pannello. Nella build per lo store (`npm run package`) la chiamata sparisce.
if (__MEDIA_TOOLS__) installConsoleTools();

const root = document.getElementById('panel-root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
