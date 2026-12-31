import { useEffect, useState } from "react";
import { useHabits } from "../hooks/useHabits";
import { useI18n } from "../i18n/useI18n";
import { downloadBackup } from "../utils/backupFile";
import { formatDateTime } from "../utils/dateFormat";
import { Sheet } from "./Sheet";

interface CloudSyncDialogProps {
  onAnnounce?: (message: string) => void;
}

/**
 * Conflict resolution never merges: the owner picks the cloud copy or the
 * local copy. Using the cloud copy asks for a second confirmation and offers
 * to export the local copy first.
 */
export function CloudSyncDialog({ onAnnounce }: CloudSyncDialogProps) {
  const { habits, checkIns, cloudSync, state, today } = useHabits();
  const { t, language, formatCount } = useI18n();
  const { conflict, resolveConflict } = cloudSync;
  const [confirmingCloud, setConfirmingCloud] = useState(false);

  useEffect(() => {
    if (!conflict) setConfirmingCloud(false);
  }, [conflict]);

  if (!conflict) return null;

  const remote = conflict.remote;
  const isFirstSync = conflict.kind === "first-sync";
  const localSummary = `${formatCount("habit", habits.length)} · ${formatCount("checkIn", checkIns.length)}`;
  const cloudSummary = `${formatCount("habit", remote.state.habits.length)} · ${formatCount(
    "checkIn",
    remote.state.checkIns.length,
  )}`;
  const cloudTime = formatDateTime(remote.updatedAt, language) || "—";

  const exportLocal = () => {
    try {
      downloadBackup(state, today);
      onAnnounce?.(t("announce.exported"));
    } catch {
      // Export failure is non-fatal here; the dialog stays open.
    }
  };

  const titleId = "cloud-conflict-title";
  const messageId = "cloud-conflict-message";

  return (
    <Sheet
      role="alertdialog"
      labelledBy={titleId}
      describedBy={messageId}
      onClose={() => {
        // Conflict must be resolved explicitly; Escape/overlay does nothing.
      }}
      panelClassName="z-[60]"
    >
      <h2 id={titleId} className="font-serif text-xl font-semibold text-ink">
        {!confirmingCloud
          ? t(isFirstSync ? "cloud.conflict.firstTitle" : "cloud.conflict.updateTitle")
          : t("cloud.conflict.confirmCloudTitle")}
      </h2>
      <p id={messageId} className="mt-2 text-sm leading-relaxed text-muted">
        {!confirmingCloud
          ? t(isFirstSync ? "cloud.conflict.firstMessage" : "cloud.conflict.updateMessage")
          : t("cloud.conflict.confirmCloudMessage")}
      </p>

      {!confirmingCloud ? (
        <>
          <p className="mt-4 whitespace-pre-line rounded-2xl border border-line bg-paper px-3.5 py-3 text-xs leading-relaxed text-muted">
            {t("cloud.conflict.detail", {
              cloud: cloudSummary,
              cloudTime,
              local: localSummary,
            })}
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => setConfirmingCloud(true)} className="btn-secondary">
              {t("cloud.conflict.keepCloud")}
            </button>
            <button type="button" onClick={() => resolveConflict("local")} className="btn-primary">
              {t("cloud.conflict.keepLocal")}
            </button>
          </div>
        </>
      ) : (
        <div className="mt-4 space-y-3">
          <button type="button" onClick={exportLocal} className="btn-secondary w-full sm:w-auto">
            {t("cloud.conflict.exportLocal")}
          </button>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => setConfirmingCloud(false)} className="btn-secondary">
              {t("cloud.conflict.back")}
            </button>
            <button type="button" onClick={() => resolveConflict("cloud")} className="btn-primary">
              {t("cloud.conflict.confirmUseCloud")}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
