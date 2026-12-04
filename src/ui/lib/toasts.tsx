// Short messages at the bottom of the screen: a job finished, a save failed. Announced to screen readers.

import { X } from 'lucide-react';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';

export type ToastKind = 'info' | 'ok' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
  action?: { label: string; run: () => void };
}

const LIFETIME_MS: Record<ToastKind, number> = { info: 5000, ok: 6000, error: 12000 };

interface ToastsValue {
  notify(toast: Omit<Toast, 'id'>): void;
}

const ToastsContext = createContext<ToastsValue | undefined>(undefined);

const KIND_STYLE: Record<ToastKind, string> = {
  info: 'border-line bg-card text-ink',
  ok: 'border-ok/30 bg-ok-soft text-ok',
  error: 'border-danger/30 bg-danger-soft text-danger',
};

let nextId = 1;

export function ToastsProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const notify = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId++;
      setToasts((all) => [...all.slice(-3), { ...toast, id }]);
      setTimeout(() => dismiss(id), LIFETIME_MS[toast.kind]);
    },
    [dismiss],
  );
  const value = useMemo(() => ({ notify }), [notify]);
  return (
    <ToastsContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex max-w-xl items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-[var(--shadow-pop)] ${KIND_STYLE[toast.kind]}`}
          >
            <p className="whitespace-pre-line">{toast.text}</p>
            {toast.action && (
              <button
                type="button"
                className="shrink-0 font-semibold underline underline-offset-2"
                onClick={() => {
                  toast.action?.run();
                  dismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Fermer"
              className="shrink-0 opacity-60 hover:opacity-100"
              onClick={() => dismiss(toast.id)}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastsContext.Provider>
  );
}

export function useToasts(): ToastsValue {
  const value = useContext(ToastsContext);
  if (!value) throw new Error('useToasts outside ToastsProvider');
  return value;
}
