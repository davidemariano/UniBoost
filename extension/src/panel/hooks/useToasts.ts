// ─── Notifiche non invasive (sostituiscono gli alert() del vecchio overlay) ──

import { useCallback, useRef, useState } from 'react';
import type { LogLevel } from '../../shared/types';

export interface Toast {
  id: number;
  level: LogLevel;
  text: string;
}

export const useToasts = () => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (level: LogLevel, text: string) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-2), { id, level, text }]);
      setTimeout(() => dismiss(id), level === 'error' ? 6000 : 3800);
    },
    [dismiss],
  );

  return { toasts, toast, dismiss };
};
