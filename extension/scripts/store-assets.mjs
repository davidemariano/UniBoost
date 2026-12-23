#!/usr/bin/env node
// ─── Immagini per il Chrome Web Store e per la pagina di presentazione ──────
// Avvia l'anteprima del pannello (dati finti, modalità «vetrina»), la fotografa
// con Chrome headless e compone le immagini a misura di store dai modelli HTML
// in store/templates. Rilancialo quando cambia l'interfaccia:
//
//   npm run store:assets            (CHROME_PATH=… per un Chrome non standard)
//
// Genera:
//   uniboost/img/panel-*.webp      catture del pannello (400×760 a 2×, tema chiaro e scuro)
//   uniboost/img/og-1200x630.png   anteprima per i social della pagina
//   uniboost/img/logo-256.png      logo del sito e favicon
//   store/screenshots/*.png    screenshot dello store, 1280×800, PNG 24 bit
//   store/promo/*.png          tile piccolo 440×280 e marquee 1400×560
//   store/icon-128.png         icona dello store: 96 px + 16 px trasparenti

import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// uniboost/ (sito) e store/ stanno nella radice del repository, accanto a extension/.
const REPO = join(ROOT, '..');
const SITE_IMG = join(REPO, 'uniboost', 'img');
const STORE = join(REPO, 'store');
const TEMPLATES = join(STORE, 'templates');

const CHROME =
  process.env.CHROME_PATH ??
  {
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  }[process.platform] ??
  'google-chrome';

const PANEL = { width: 400, height: 760, scale: 2 };

// ─── Testi delle immagini dello store ────────────────────────────────────────

const SCREENSHOTS = [
  {
    file: '01-home.png',
    panel: 'home',
    kicker: 'Home',
    title: 'Il tuo corso a colpo d’occhio',
    lead: 'UniBoost legge le pillole del corso e le avvia una dopo l’altra, nell’ordine giusto.',
    points: ['Tutte, solo da completare o solo i video', 'Durata, tempo che resta e avanzamento', 'Registro di ciò che succede, in tempo reale'],
  },
  {
    file: '02-lezioni.png',
    panel: 'lessons',
    kicker: 'Lezioni',
    title: 'Ogni pillola, sezione per sezione',
    lead: 'Titoli completi, stato e durata di tutto il corso, con ricerca e filtri.',
    points: ['Apri una pillola sul portale con un clic', 'Riparti da qualunque punto del corso', 'Filtra le pillole da completare, i video o i test'],
  },
  {
    file: '03-agenda.png',
    panel: 'agenda',
    kicker: 'Agenda',
    title: 'Le lezioni live nel tuo calendario',
    lead: 'Recupera le lezioni sincrone programmate di tutti i corsi e scegli quali esportare.',
    points: ['File .ics per Google, Apple e Outlook', 'Promemoria un giorno e un’ora prima', 'Nessun doppione quando riesporti'],
  },
  {
    file: '04-test.png',
    panel: 'test',
    kicker: 'Test',
    title: 'Preparati al test di fine lezione',
    lead: 'Ambra legge le domande del test e ti prepara un ripasso di tutta la lezione.',
    points: ['Basato sulle trascrizioni della lezione', 'Domande di approfondimento quando serve', 'Non indica mai la risposta: il test è tuo'],
  },
  {
    file: '05-ambra.png',
    panel: 'tutor',
    kicker: 'Ambra',
    title: 'La tutor che conosce la lezione',
    lead: 'Chiedi chiarimenti, riassunti o domande di verifica sulla pillola che stai guardando.',
    points: ['Gemini Nano: gratis, sul tuo computer', 'Oppure la tua chiave Gemini, OpenAI o Claude', 'Legge trascrizione e dispensa della pillola'],
  },
];

const PROMO_TITLE = 'Il tuo corso online, più semplice da seguire';
const PROMO_LEAD = 'Pillole in ordine, lezioni live nel calendario e una tutor IA, nel pannello laterale di Chrome.';

// ─── Scene del pannello ──────────────────────────────────────────────────────
// Ogni scena riparte da una pagina nuova: in anteprima chrome.storage non c'è,
// quindi la guida si riapre ogni volta e va accettata. Ogni scena si cattura in
// tema chiaro (panel-<nome>.webp) e scuro (panel-<nome>-dark.webp): la pagina di
// presentazione mostra quella del tema del visitatore.

const PANEL_SCENES = [
  { name: 'guide', keepGuide: true },
  { name: 'home', tab: 'Home' },
  { name: 'lessons', tab: 'Lezioni' },
  {
    name: 'agenda',
    tab: 'Agenda',
    async setup(page) {
      // Riquadro «Perché seguire le lezioni live» chiuso, tutte le lezioni selezionate.
      await page.eval(`document.querySelector('main button[aria-expanded="true"]')?.click()`);
      await page.clickText('main button', 'Tutte');
      // In cima il conteggio delle selezionate, poi le lezioni sopra la barra di esportazione.
      await page.eval(`(() => {
        const main = document.querySelector('main');
        const count = [...main.querySelectorAll('p')].find((p) => p.textContent.includes('visibil'));
        main.scrollTop = count.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 14;
      })()`);
    },
  },
  { name: 'downloads', tab: 'Download' },
  { name: 'test', tab: 'Test' },
  {
    name: 'tutor',
    tab: 'Ambra',
    async setup(page) {
      await page.eval(`document.querySelector('textarea').focus()`);
      await page.send('Input.insertText', { text: 'Riassumimi la nozione di imprenditore dell’art. 2082' });
      await page.clickText('button', 'Invia');
      await page.waitFor(`document.body.innerText.includes('Contesto:')`, 15000);
      await page.eval(`document.activeElement?.blur()`);
    },
  },
  { name: 'settings', tab: 'Opzioni' },
];

// Prima del codice della pagina: vetrina, Gemini Nano «pronto» e niente Prompt API.
// Chrome espone LanguageModel anche alle pagine: lasciandola, Ambra chiederebbe il
// modello vero e Chrome inizierebbe a scaricarlo nel profilo temporaneo.
const PANEL_INIT = `
  try {
    localStorage.setItem('uniboost-preview-showcase', '1');
    localStorage.setItem('uniboost-preview-nano', 'available');
  } catch {}
  try {
    Object.defineProperty(window, 'LanguageModel', { value: undefined, configurable: true, writable: true });
  } catch {}
`;

// ─── Protocollo DevTools (WebSocket nativo, Node 22+) ────────────────────────

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const connect = async (url) => {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error(`DevTools non raggiungibile su ${url}`)), { once: true });
  });
  let lastId = 0;
  const pending = new Map();
  const waiters = new Set();
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id !== undefined) {
      const call = pending.get(msg.id);
      if (!call) return;
      pending.delete(msg.id);
      if (msg.error) call.reject(new Error(`${call.method}: ${msg.error.message}`));
      else call.resolve(msg.result);
      return;
    }
    for (const waiter of [...waiters]) waiter(msg);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const once = (predicate, timeoutMs) =>
    new Promise((resolve, reject) => {
      const check = (msg) => {
        if (!predicate(msg)) return;
        clearTimeout(timer);
        waiters.delete(check);
        resolve(msg);
      };
      const timer = setTimeout(() => {
        waiters.delete(check);
        reject(new Error('Tempo scaduto in attesa della pagina'));
      }, timeoutMs);
      waiters.add(check);
    });
  return { send, once, close: () => ws.close() };
};

const openPage = async (cdp, { width, height, scale = 1, dark = false, transparent = false, init = '' }) => {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  await send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Rome' });
  await send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ],
  });
  if (transparent) {
    await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  }
  if (init) await send('Page.addScriptToEvaluateOnNewDocument', { source: init });

  const page = {
    send,
    async goto(url) {
      const loaded = cdp.once((m) => m.sessionId === sessionId && m.method === 'Page.loadEventFired', 30000);
      await send('Page.navigate', { url });
      await loaded;
      await page.eval(`document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))`);
    },
    async eval(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    async waitFor(expression, timeoutMs = 10000) {
      const until = Date.now() + timeoutMs;
      while (!(await page.eval(`!!(${expression})`))) {
        if (Date.now() > until) throw new Error(`Condizione non raggiunta: ${expression}`);
        await sleep(100);
      }
    },
    /** Clic sul primo elemento con quel testo, titolo o aria-label (lo attende fino a 5 s). */
    async clickText(selector, text) {
      const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((node) => {
        const want = ${JSON.stringify(text)};
        const label = (node.innerText || '').trim().replace(/\\s+/g, ' ');
        return label === want || node.title === want || node.getAttribute('aria-label') === want;
      })`;
      await page.waitFor(find, 5000).catch(() => {
        throw new Error(`Elemento non trovato: ${text}`);
      });
      await page.eval(`${find}.click()`);
    },
    async press(key, code, keyCode) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
    },
    async capture(format = 'png', quality) {
      const { data } = await send('Page.captureScreenshot', { format, ...(quality ? { quality } : {}) });
      return Buffer.from(data, 'base64');
    },
    close: () => cdp.send('Target.closeTarget', { targetId }),
  };
  return page;
};

// ─── Avvio di anteprima e Chrome ─────────────────────────────────────────────

const startPreview = async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199 } });
  await server.listen();
  const url = server.resolvedUrls?.local?.[0];
  if (!url) throw new Error("L'anteprima non ha restituito un indirizzo");
  return { server, url };
};

const launchChrome = async () => {
  const profile = await mkdtemp(join(tmpdir(), 'uniboost-assets-'));
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--lang=it-IT',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  proc.on('error', (err) => console.error(`Impossibile avviare Chrome (${CHROME}): ${err.message}`));

  // Con la porta 0 Chrome scrive in DevToolsActivePort quella scelta davvero.
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 150; i += 1) {
    const text = await readFile(portFile, 'utf8').catch(() => '');
    const [port, path] = text.split('\n');
    if (port && path) {
      return {
        cdp: await connect(`ws://127.0.0.1:${port.trim()}${path.trim()}`),
        async stop() {
          proc.kill();
          await sleep(300);
          await rm(profile, { recursive: true, force: true });
        },
      };
    }
    await sleep(100);
  }
  proc.kill();
  throw new Error(`Chrome non si è avviato: imposta CHROME_PATH (ora: ${CHROME})`);
};

// ─── Produzione delle immagini ───────────────────────────────────────────────

const written = [];
const save = async (path, buffer) => {
  await writeFile(path, buffer);
  written.push(path);
};

const panelShots = async (cdp, previewUrl) => {
  const runs = PANEL_SCENES.flatMap((scene) => [
    { scene, dark: false, file: `panel-${scene.name}.webp` },
    { scene, dark: true, file: `panel-${scene.name}-dark.webp` },
  ]);
  for (const { scene, dark, file } of runs) {
    const page = await openPage(cdp, { ...PANEL, dark, init: PANEL_INIT });
    try {
      await page.goto(new URL('sidepanel.html', previewUrl).href);
      await page.waitFor(`document.querySelector('nav button')`);
      if (!scene.keepGuide) {
        await page.clickText('button', 'Ho letto e accetto');
        await page.press('Escape', 'Escape', 27);
        await page.waitFor(`![...document.querySelectorAll('button')].some((b) => b.innerText.trim() === 'Avanti')`);
        await page.eval(`document.querySelector('nav button[title=${JSON.stringify(scene.tab)}]').click()`);
        await sleep(400);
        if (scene.setup) await scene.setup(page);
      }
      await sleep(500);
      await save(join(SITE_IMG, file), await page.capture('webp', 90));
    } finally {
      await page.close();
    }
  }
};

const template = (name, data) =>
  `${pathToFileURL(join(TEMPLATES, name)).href}#${encodeURIComponent(JSON.stringify(data))}`;

const render = async (cdp, { url, width, height, transparent = false }) => {
  const page = await openPage(cdp, { width, height, transparent });
  try {
    await page.goto(url);
    await sleep(150);
    return await page.capture('png');
  } finally {
    await page.close();
  }
};

const composites = async (cdp) => {
  for (const shot of SCREENSHOTS) {
    const png = await render(cdp, { url: template('screenshot.html', shot), width: 1280, height: 800 });
    await save(join(STORE, 'screenshots', shot.file), png);
  }

  const promos = [
    { path: join(STORE, 'promo', 'small-tile-440x280.png'), width: 440, height: 280, data: { variant: 'small', tagline: 'Assistente allo studio universitario' } },
    { path: join(STORE, 'promo', 'marquee-1400x560.png'), width: 1400, height: 560, data: { variant: 'marquee', title: PROMO_TITLE, lead: PROMO_LEAD } },
    { path: join(SITE_IMG, 'og-1200x630.png'), width: 1200, height: 630, data: { variant: 'og', title: PROMO_TITLE, lead: PROMO_LEAD } },
  ];
  for (const promo of promos) {
    await save(promo.path, await render(cdp, { url: template('promo.html', promo.data), ...promo }));
  }

  const icons = [
    { path: join(STORE, 'icon-128.png'), size: 128, pad: 16 },
    { path: join(SITE_IMG, 'logo-256.png'), size: 256, pad: 0 },
  ];
  for (const icon of icons) {
    const url = template('icon.html', { size: icon.size, pad: icon.pad, outline: true });
    await save(icon.path, await render(cdp, { url, width: icon.size, height: icon.size, transparent: true }));
  }
};

/** Dimensioni e tipo di colore dall'intestazione PNG (2 = RGB, 6 = RGBA). */
const pngInfo = (buffer) =>
  buffer.subarray(1, 4).toString() === 'PNG'
    ? `${buffer.readUInt32BE(16)}×${buffer.readUInt32BE(20)} ${buffer[25] === 6 ? 'RGBA' : 'RGB'}`
    : 'webp';

const main = async () => {
  if (typeof WebSocket === 'undefined') throw new Error('Serve Node 22 o successivo (WebSocket nativo).');
  for (const dir of [SITE_IMG, join(STORE, 'screenshots'), join(STORE, 'promo')]) {
    await mkdir(dir, { recursive: true });
  }

  const { server, url } = await startPreview();
  let chrome;
  try {
    chrome = await launchChrome();
    console.log(`Anteprima su ${url} — catturo il pannello…`);
    await panelShots(chrome.cdp, url);
    console.log('Compongo le immagini dello store…');
    await composites(chrome.cdp);
  } finally {
    chrome?.cdp.close();
    await chrome?.stop();
    await server.close();
  }

  for (const path of written) {
    const buffer = await readFile(path);
    const { size } = await stat(path);
    console.log(`  ${relative(REPO, path).padEnd(42)} ${pngInfo(buffer).padEnd(16)} ${(size / 1024).toFixed(0)} KB`);
  }
};

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
