// ─── Formattazione condivisa ─────────────────────────────────────────────────

/** 01:23:45 */
export const msToClock = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((v) => v.toString().padStart(2, '0')).join(':');
};

/** "3h 12m" oppure "12m" oppure "45s" */
export const msToHuman = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
};

export const formatTime = (at: number): string =>
  new Date(at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** "11 novembre 2026" */
export const formatDate = (at: number): string =>
  new Date(at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

export const clampPercent = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));
