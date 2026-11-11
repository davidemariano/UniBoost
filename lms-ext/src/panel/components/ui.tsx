// ─── Mattoncini dell'interfaccia ─────────────────────────────────────────────

import type { ReactNode } from 'react';
import {
  Ban,
  BookOpen,
  CircleCheck,
  ClipboardCheck,
  FileText,
  LoaderCircle,
  Play,
  Target,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { LessonKind, LogLevel } from '../../shared/types';
import type { Toast } from '../hooks/useToasts';
import type { Tone } from './tokens';
import { TONE_CLASSES, TONE_FILL } from './tokens';

export const Card = ({
  title,
  icon,
  action,
  children,
  className = '',
}: {
  title?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={`card ${className}`}>
    {title && (
      <header className="card-title justify-between">
        <span className="flex items-center gap-1.5">
          {icon}
          {title}
        </span>
        {action}
      </header>
    )}
    {children}
  </section>
);

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`badge ${TONE_CLASSES[tone]}`}>{children}</span>
);

export const ProgressBar = ({ value, tone = 'brand' }: { value: number; tone?: Tone }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-line">
    <div
      className={`h-full rounded-full transition-[width] duration-500 ${TONE_FILL[tone]}`}
      style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
    />
  </div>
);

export const StatTile = ({ label, value, hint }: { label: string; value: string; hint?: string }) => (
  <div className="rounded-xl border border-line bg-surface-soft px-2.5 py-2">
    <div className="text-[10px] font-bold tracking-[0.06em] text-ink-faint uppercase">{label}</div>
    <div className="mt-0.5 font-mono text-[13.5px] font-bold text-ink">{value}</div>
    {hint && <div className="text-[10px] text-ink-faint">{hint}</div>}
  </div>
);

export const EmptyState = ({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) => (
  <div className="flex flex-col items-center gap-2 px-4 py-7 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-brand">{icon}</div>
    <h3 className="text-[13px] font-bold text-ink">{title}</h3>
    <p className="text-[11.5px] leading-relaxed text-ink-soft">{description}</p>
    {action}
  </div>
);

export const Spinner = ({ size = 14 }: { size?: number }) => (
  <LoaderCircle size={size} className="spin" aria-hidden />
);

export const KindIcon = ({ kind, size = 13 }: { kind: LessonKind; size?: number }) => {
  if (kind === 'test') return <ClipboardCheck size={size} className="text-warn" aria-hidden />;
  if (kind === 'obiettivi') return <Target size={size} className="text-tutor" aria-hidden />;
  if (kind === 'dispensa') return <FileText size={size} className="text-ink-faint" aria-hidden />;
  return <Play size={size} className="text-brand" aria-hidden />;
};

export const CompletionBadge = ({ percent }: { percent: number }) => {
  if (percent >= 100)
    return (
      <Badge tone="play">
        <CircleCheck size={10} aria-hidden /> 100%
      </Badge>
    );
  if (percent > 0) return <Badge tone="warn">{percent}%</Badge>;
  return <Badge tone="neutral">0%</Badge>;
};

export const Toggle = ({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-1 py-1.5 text-left row-hover"
  >
    <span>
      <span className="block text-[12.5px] font-semibold text-ink">{label}</span>
      {description && <span className="block text-[11px] leading-snug text-ink-soft">{description}</span>}
    </span>
    <span
      className={`relative h-5 w-9 flex-shrink-0 rounded-full transition-colors ${checked ? 'bg-brand' : 'bg-line'}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-[left] ${checked ? 'left-[18px]' : 'left-0.5'}`}
      />
    </span>
  </button>
);

const TOAST_ICON: Record<LogLevel, ReactNode> = {
  info: <BookOpen size={13} aria-hidden />,
  success: <CircleCheck size={13} aria-hidden />,
  warn: <TriangleAlert size={13} aria-hidden />,
  error: <Ban size={13} aria-hidden />,
};

const TOAST_TONE: Record<LogLevel, Tone> = {
  info: 'brand',
  success: 'play',
  warn: 'warn',
  error: 'danger',
};

export const ToastStack = ({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) => (
  <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-20 flex flex-col gap-1.5">
    {toasts.map((t) => (
      <div
        key={t.id}
        className={`fade-in pointer-events-auto flex items-start gap-2 rounded-xl border border-line px-3 py-2 shadow-lg backdrop-blur ${TONE_CLASSES[TOAST_TONE[t.level]]}`}
      >
        <span className="mt-[1px]">{TOAST_ICON[t.level]}</span>
        <span className="flex-1 text-[11.5px] leading-snug font-medium">{t.text}</span>
        <button
          type="button"
          onClick={() => onDismiss(t.id)}
          className="cursor-pointer opacity-60 hover:opacity-100"
          aria-label="Chiudi notifica"
        >
          <X size={12} />
        </button>
      </div>
    ))}
  </div>
);
