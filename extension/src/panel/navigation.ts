// ─── Schede del pannello ─────────────────────────────────────────────────────
// Le usano la barra di navigazione della shell e la guida, che le illustra una
// a una: etichette e icone restano le stesse in entrambi i posti.

import type { LucideIcon } from 'lucide-react';
import {
  Bot,
  BookOpenCheck,
  CalendarDays,
  Download,
  LayoutDashboard,
  ListTree,
  Settings as SettingsIcon,
} from 'lucide-react';

export type ViewId = 'overview' | 'lessons' | 'agenda' | 'downloads' | 'test' | 'tutor' | 'settings';

export const NAV: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'lessons', label: 'Lezioni', icon: ListTree },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'downloads', label: 'Download', icon: Download },
  { id: 'test', label: 'Test', icon: BookOpenCheck },
  // Ambra usa Gemini Nano; il modello cloud si collega in Opzioni con la propria chiave.
  { id: 'tutor', label: 'Ambra', icon: Bot },
  { id: 'settings', label: 'Opzioni', icon: SettingsIcon },
];

export const navLabel = (id: ViewId): string => NAV.find((item) => item.id === id)?.label ?? id;
