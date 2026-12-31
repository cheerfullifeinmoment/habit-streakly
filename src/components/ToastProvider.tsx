import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../i18n/useI18n";
import { createId } from "../utils/ids";
import { ToastContext } from "./toastContext";

interface UndoToast {
  id: string;
  message: string;
  onUndo: () => void;
}

const TOAST_DURATION_MS = 5000;

/** Global 5-second undo toasts, announced politely and with a focusable Undo button. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState<UndoToast[]>([]);
  const toastsRef = useRef<UndoToast[]>([]);
  toastsRef.current = toasts;
  const timersRef = useRef(new Map<string, number>());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const remove = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const pushUndo = useCallback(
    (message: string, onUndo: () => void) => {
      const id = createId();
      setToasts((previous) => [...previous, { id, message, onUndo }]);
      const timer = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((previous) => previous.filter((toast) => toast.id !== id));
      }, TOAST_DURATION_MS);
      timersRef.current.set(id, timer);
    },
    [],
  );

  const undo = (id: string) => {
    const toast = toastsRef.current.find((entry) => entry.id === id);
    if (!toast) return;
    remove(id);
    toast.onUndo();
  };

  return (
    <ToastContext.Provider value={{ pushUndo }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="card-in pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface px-4 py-1 text-sm text-ink shadow-modal"
          >
            <span>{toast.message}</span>
            <span aria-hidden="true" className="text-muted">
              ·
            </span>
            <button
              type="button"
              onClick={() => undo(toast.id)}
              className="inline-flex min-h-[44px] items-center rounded-full px-2 font-semibold text-accent underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {t("toast.undo")}
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
