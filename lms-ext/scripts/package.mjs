#!/usr/bin/env node
// ─── Pacchetto per il Chrome Web Store ───────────────────────────────────────
// Comprime dist-store/, la build per lo store (`vite build --mode store`), in
// release/uniboost-<versione>.zip, con manifest.json alla radice dello zip come
// vuole lo store. Si lancia dopo quella build:
//
//   npm run package        (= npm run build:store + questo script)
//
// dist/ è la build personale, con le funzioni da console per video e
// sottotitoli: non va mai caricata sullo store.

import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist-store');
const RELEASE = join(ROOT, 'release');

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const manifest = JSON.parse(await readFile(join(DIST, 'manifest.json'), 'utf8').catch(() => 'null'));
if (!manifest?.version) fail('dist-store/manifest.json non trovato: esegui `npm run package`, non solo questo script.');

// Il manifest compilato deve puntare solo a file presenti nel pacchetto.
const referenced = [
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  manifest.side_panel?.default_path,
  manifest.background?.service_worker,
  ...(manifest.content_scripts ?? []).flatMap((script) => [...(script.js ?? []), ...(script.css ?? [])]),
].filter(Boolean);
const missing = [];
for (const path of referenced) {
  await stat(join(DIST, path)).catch(() => missing.push(path));
}
if (missing.length > 0) fail(`Il manifest cita file assenti in dist-store/: ${missing.join(', ')}`);

// Nessuna traccia del download di video e sottotitoli (src/panel/console-tools.ts):
// le norme dello store vietano di facilitarlo e di nascondere funzioni nel pacchetto.
const MEDIA_TOOLS_MARKERS = ['scaricaVideo', 'scaricaSottotitoli', 'HARVEST_MEDIA', 'Media_Corsi'];
const leaks = [];
for (const file of await readdir(DIST, { recursive: true })) {
  if (!/\.(m?js|html)$/.test(file)) continue;
  const text = await readFile(join(DIST, file), 'utf8');
  for (const marker of MEDIA_TOOLS_MARKERS) if (text.includes(marker)) leaks.push(`${file} → ${marker}`);
}
if (leaks.length > 0) {
  fail(`La build per lo store contiene il download di video o sottotitoli:\n  ${leaks.join('\n  ')}`);
}

await mkdir(RELEASE, { recursive: true });
const zipPath = join(RELEASE, `uniboost-${manifest.version}.zip`);
await rm(zipPath, { force: true });

// .vite/ è il manifest interno di Vite: allo store non serve.
execFileSync('zip', ['-r', '-X', '-q', zipPath, '.', '-x', '.vite/*', '*.DS_Store'], { cwd: DIST, stdio: 'inherit' });

const { size } = await stat(zipPath);
console.log(`${relative(ROOT, zipPath)} · versione ${manifest.version} · ${(size / 1024).toFixed(0)} KB`);
console.log('Build per lo store: nessun download di video o sottotitoli.');
console.log('Caricalo dalla dashboard del Chrome Web Store: Pacchetto → Carica nuovo pacchetto.');
