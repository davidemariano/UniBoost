// ─── Token riusabili dalla UI (tenuti fuori dai file di componenti) ──────────

import type { LessonKind } from '../../shared/types';

export type Tone = 'neutral' | 'brand' | 'play' | 'warn' | 'danger' | 'gold' | 'tutor';

export const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-surface-soft text-ink-soft',
  brand: 'bg-brand-soft text-brand',
  play: 'bg-play-soft text-play',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  gold: 'bg-gold-soft text-gold',
  tutor: 'bg-tutor-soft text-tutor',
};

export const TONE_FILL: Record<Tone, string> = {
  neutral: 'bg-ink-faint',
  brand: 'bg-brand',
  play: 'bg-play',
  warn: 'bg-warn',
  danger: 'bg-danger',
  gold: 'bg-gold',
  tutor: 'bg-tutor',
};

export const KIND_LABEL: Record<LessonKind, string> = {
  video: 'Video',
  obiettivi: 'Obiettivi',
  test: 'Test',
  dispensa: 'Dispensa',
};
