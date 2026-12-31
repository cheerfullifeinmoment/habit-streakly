import { useEffect, useRef, type ReactNode, type RefObject } from "react";

interface SheetProps {
  /** id of the element that labels the dialog. */
  labelledBy: string;
  describedBy?: string;
  role?: "dialog" | "alertdialog";
  onClose: () => void;
  initialFocusRef?: RefObject<HTMLElement>;
  children: ReactNode;
  /** Extra classes for the panel. */
  panelClassName?: string;
  /** Desktop max width class. */
  widthClassName?: string;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

// Only the topmost mounted sheet handles Escape and focus trapping, so nested
// dialogs (for example a confirm above Settings) do not close their parent too.
const sheetStack: symbol[] = [];

/**
 * Modal dialog that becomes a bottom sheet on phones and a centered sheet on
 * larger screens. Handles Escape, overlay click, focus entry, focus trap and
 * focus restoration.
 */
export function Sheet({
  labelledBy,
  describedBy,
  role = "dialog",
  onClose,
  initialFocusRef,
  children,
  panelClassName = "",
  widthClassName = "sm:max-w-lg",
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (!panel) return;
    const token = Symbol("sheet");
    sheetStack.push(token);

    const focusFirst = () => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
        return;
      }
      const target = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (target ?? panel).focus();
    };
    // Let autoFocus inputs settle first, then make sure focus is inside.
    const focusTimer = window.setTimeout(() => {
      if (!panel.contains(document.activeElement)) focusFirst();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (sheetStack[sheetStack.length - 1] !== token) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.offsetParent !== null || element === document.activeElement,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panelRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panelRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      const index = sheetStack.indexOf(token);
      if (index !== -1) sheetStack.splice(index, 1);
      previouslyFocused?.focus?.();
    };
    // initialFocusRef identity is stable for the lifetime of a mounted sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={[
          "sheet-in safe-bottom max-h-[92vh] w-full overflow-y-auto rounded-t-[1.75rem] border border-line bg-surface p-5 text-ink shadow-modal outline-none sm:rounded-[1.5rem] sm:p-6",
          widthClassName,
          panelClassName,
        ].join(" ")}
      >
        {children}
      </div>
    </div>
  );
}
