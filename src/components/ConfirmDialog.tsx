import { AlertTriangle } from "lucide-react";
import { useRef } from "react";
import { useI18n } from "../i18n/useI18n";
import { Sheet } from "./Sheet";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "warning" renders a large, prominent consequence reminder. */
  variant?: "default" | "warning";
  /** Optional highlighted line shown under the message. */
  highlight?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = "default",
  highlight,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const cancelRef = useRef<HTMLButtonElement>(null);

  if (!open) return null;

  return (
    <Sheet
      role="alertdialog"
      labelledBy="confirm-dialog-title"
      describedBy="confirm-dialog-message"
      onClose={onCancel}
      initialFocusRef={cancelRef}
      widthClassName="sm:max-w-md"
    >
      {variant === "warning" && (
        <div className="mb-4 flex justify-center">
          <span
            className="inline-flex h-16 w-16 items-center justify-center rounded-full border-2 border-accent/45 bg-accent-soft text-accent"
            aria-hidden="true"
          >
            <AlertTriangle className="h-8 w-8" strokeWidth={1.8} />
          </span>
        </div>
      )}
      <h2
        id="confirm-dialog-title"
        className={[
          "font-serif font-semibold text-ink",
          variant === "warning" ? "text-center text-2xl" : "text-xl",
        ].join(" ")}
      >
        {title}
      </h2>
      <p
        id="confirm-dialog-message"
        className={[
          "text-sm leading-relaxed text-muted",
          variant === "warning" ? "mt-3 text-center" : "mt-2",
        ].join(" ")}
      >
        {message}
      </p>
      {highlight && (
        <p className="mt-4 rounded-2xl border border-accent/35 bg-accent-soft/50 px-4 py-3 text-center font-serif text-lg font-semibold leading-snug text-ink">
          {highlight}
        </p>
      )}
      <div
        className={[
          "mt-6 flex flex-wrap gap-3",
          variant === "warning" ? "justify-center" : "justify-end",
        ].join(" ")}
      >
        <button ref={cancelRef} type="button" onClick={onCancel} className="btn-secondary">
          {cancelLabel ?? t("common.cancel")}
        </button>
        <button type="button" onClick={onConfirm} className="btn-danger">
          {confirmLabel ?? t("common.confirm")}
        </button>
      </div>
    </Sheet>
  );
}
