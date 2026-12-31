import { useRef } from "react";
import { useI18n } from "../i18n/useI18n";
import { Sheet } from "./Sheet";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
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
      <h2 id="confirm-dialog-title" className="font-serif text-xl font-semibold text-ink">
        {title}
      </h2>
      <p id="confirm-dialog-message" className="mt-2 text-sm leading-relaxed text-muted">
        {message}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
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
