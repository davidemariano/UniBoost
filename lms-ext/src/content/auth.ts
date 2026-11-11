// ─── Sessione dell'utente sull'LMS ───────────────────────────────────────────
// L'API delle lezioni live vuole lo stesso `Authorization: Bearer …` della SPA
// dell'ateneo. Il content script condivide con la pagina localStorage,
// sessionStorage, cookie e IndexedDB: lì cerchiamo i JWT ancora validi, senza
// dipendere dal nome della chiave (che l'ateneo può cambiare quando vuole).
// Il token non viene salvato né registrato: serve solo per la richiesta all'API.

/** header.payload.firma, con header e payload JSON in base64url ("eyJ…"). */
const JWT_RE = /eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/g;
/** Token opachi (non JWT) salvati sotto chiavi che parlano di token. */
const OPAQUE_KEY_RE = /^(?:access[_-]?)?token$|access[_-]?token|auth[_-]?token|bearer|jwt/i;
const OPAQUE_VALUE_RE = /^[\w\-.~+/]{20,4096}={0,2}$/;

interface Candidate {
  token: string;
  score: number;
  exp: number;
}

type Found = Map<string, Candidate>;

const decodePayload = (token: string): Record<string, unknown> | null => {
  try {
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = segment + '='.repeat((4 - (segment.length % 4)) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** Punteggio del candidato; null se è scaduto o è un refresh token. */
const scoreOf = (source: string, payload: Record<string, unknown>): number | null => {
  const exp = typeof payload.exp === 'number' ? payload.exp : null;
  if (exp !== null && exp * 1000 < Date.now() + 30_000) return null;
  const kind = String(payload.typ ?? payload.token_use ?? payload.token_type ?? '').toLowerCase();
  const name = source.toLowerCase();
  if (kind.includes('refresh') || name.includes('refresh')) return null;

  let score = 0;
  if (name.includes('access') || kind === 'access' || kind === 'bearer') score += 3;
  if (/token|auth|jwt|bearer/.test(name)) score += 1;
  if (/id[_-]?token|idtoken/.test(name) || kind === 'id') score -= 1;
  if (exp === null) score -= 1;
  return score;
};

const addJwts = (source: string, text: string, found: Found) => {
  for (const match of text.matchAll(JWT_RE)) {
    const token = match[0];
    const payload = decodePayload(token);
    if (!payload) continue;
    const score = scoreOf(source, payload);
    if (score === null) continue;
    const previous = found.get(token);
    if (!previous || previous.score < score) {
      found.set(token, { token, score, exp: typeof payload.exp === 'number' ? payload.exp : 0 });
    }
  }
};

const webStorageEntries = (storage: Storage): [string, string][] => {
  const entries: [string, string][] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key) entries.push([key, storage.getItem(key) ?? '']);
  }
  return entries;
};

const cookieEntries = (): [string, string][] =>
  document.cookie
    .split(';')
    .map((part) => {
      const [name, ...rest] = part.split('=');
      let value = rest.join('=');
      try {
        value = decodeURIComponent(value);
      } catch {
        /* valore non codificato */
      }
      return [name.trim(), value] as [string, string];
    })
    .filter(([name]) => name !== '');

const safeEntries = (read: () => [string, string][]): [string, string][] => {
  try {
    return read();
  } catch {
    return []; // storage non accessibile (impostazioni del browser)
  }
};

// ─── IndexedDB (es. Firebase): solo se lo storage non ha dato nulla ──────────

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });

const openDatabase = (name: string) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close(); // non blocchiamo gli aggiornamenti della pagina
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('open'));
    request.onblocked = () => reject(new Error('blocked'));
    // Il database non esiste più: non lo creiamo noi.
    request.onupgradeneeded = () => {
      request.transaction?.abort();
      reject(new Error('missing'));
    };
  });

const readStore = (db: IDBDatabase, store: string) =>
  new Promise<unknown[]>((resolve, reject) => {
    const request = db.transaction(store, 'readonly').objectStore(store).getAll(undefined, 40);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('read'));
  });

const addFromIndexedDb = async (found: Found) => {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return;
  const databases = await withTimeout(indexedDB.databases(), 2000).catch(() => []);
  for (const info of databases.slice(0, 8)) {
    if (!info.name) continue;
    const db = await withTimeout(openDatabase(info.name), 2000).catch(() => null);
    if (!db) continue;
    try {
      for (const store of Array.from(db.objectStoreNames).slice(0, 12)) {
        const values = await withTimeout(readStore(db, store), 2000).catch(() => []);
        for (const value of values) {
          let text = '';
          try {
            text = typeof value === 'string' ? value : JSON.stringify(value);
          } catch {
            continue;
          }
          if (text) addJwts(`idb:${info.name}/${store}`, text, found);
        }
      }
    } finally {
      db.close();
    }
  }
};

/**
 * Token da provare, dal più promettente: prima i JWT di localStorage,
 * sessionStorage e cookie, poi IndexedDB, infine i token opachi.
 */
export const findBearerTokens = async (): Promise<string[]> => {
  const found: Found = new Map();
  const entries = [
    ...safeEntries(() => webStorageEntries(localStorage)).map(([k, v]) => [`local:${k}`, v] as const),
    ...safeEntries(() => webStorageEntries(sessionStorage)).map(([k, v]) => [`session:${k}`, v] as const),
    ...safeEntries(cookieEntries).map(([k, v]) => [`cookie:${k}`, v] as const),
  ];
  for (const [source, value] of entries) addJwts(source, value, found);

  if (found.size === 0) await addFromIndexedDb(found).catch(() => undefined);

  const ranked = [...found.values()].sort((a, b) => b.score - a.score || b.exp - a.exp).map((c) => c.token);
  if (ranked.length > 0) return ranked;

  // Ultima spiaggia: un token non JWT salvato sotto una chiave eloquente.
  const opaque = new Set<string>();
  for (const [source, raw] of entries) {
    const key = source.slice(source.indexOf(':') + 1);
    if (!OPAQUE_KEY_RE.test(key)) continue;
    const value = raw.trim().replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
    if (OPAQUE_VALUE_RE.test(value)) opaque.add(value);
  }
  return [...opaque];
};
