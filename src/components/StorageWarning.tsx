import { Download, ShieldAlert } from "lucide-react";
import { useHabits } from "../hooks/useHabits";
import { useI18n } from "../i18n/useI18n";
import { downloadBackup } from "../utils/backupFile";

/** Prominent alert when localStorage writes fail, with an immediate export action. */
export function StorageWarning() {
  const { storageError, state, today } = useHabits();
  const { t } = useI18n();
  if (!storageError) return null;

  const handleExport = () => {
    try {
      downloadBackup(state, today);
    } catch {
      // Nothing else we can do if the browser blocks downloads too.
    }
  };

  return (
    <div
      role="alert"
      className="fixed inset-x-0 top-4 z-[70] mx-auto flex w-[calc(100%-2rem)] max-w-xl items-start gap-3 rounded-2xl border border-accent/50 bg-surface px-4 py-3 text-sm text-ink shadow-modal"
    >
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
      <p className="flex-1 leading-relaxed">{t("storage.saveError")}</p>
      <button type="button" onClick={handleExport} className="btn-primary shrink-0 px-3 py-2 text-xs">
        <Download className="h-4 w-4" aria-hidden="true" />
        {t("storage.exportNow")}
      </button>
    </div>
  );
}
