import { AlertTriangle, Check, Cloud, CloudAlert, CloudOff, CloudUpload, HardDrive, RefreshCw } from "lucide-react";
import { useHabits } from "../hooks/useHabits";
import type { TranslationKey } from "../i18n/translations";
import { useI18n } from "../i18n/useI18n";
import type { CloudSyncStatus as CloudSyncStatusValue } from "../store/cloudSync";

const SHORT_LABEL_KEYS: Record<CloudSyncStatusValue, TranslationKey> = {
  checking: "sync.short.checking",
  saving: "sync.short.saving",
  synced: "sync.short.synced",
  localOnly: "sync.short.localOnly",
  offline: "sync.short.offline",
  conflict: "sync.short.conflict",
  error: "sync.short.error",
};

const LONG_LABEL_KEYS: Record<CloudSyncStatusValue, TranslationKey> = {
  checking: "sync.long.checking",
  saving: "sync.long.saving",
  synced: "sync.long.synced",
  localOnly: "sync.long.localOnly",
  offline: "sync.long.offline",
  conflict: "sync.long.conflict",
  error: "sync.long.error",
};

const TONE_CLASSES: Record<CloudSyncStatusValue, string> = {
  checking: "border-line bg-surface text-muted",
  saving: "border-accent/30 bg-accent-soft/60 text-accent-strong",
  synced: "border-accent/30 bg-accent-soft/50 text-accent-strong",
  localOnly: "border-line bg-surface text-muted",
  offline: "border-line bg-surface text-muted",
  conflict: "border-accent/45 bg-accent-soft/70 text-accent-strong",
  error: "border-accent/45 bg-accent-soft/70 text-accent-strong",
};

function StatusIcon({ status }: { status: CloudSyncStatusValue }) {
  const className = "h-4 w-4 shrink-0";
  if (status === "synced") {
    return (
      <span className="relative inline-flex h-4 w-4 shrink-0" aria-hidden="true">
        <Cloud className={className} />
        <span className="absolute -bottom-1 -right-1 inline-flex h-3 w-3 items-center justify-center rounded-full bg-accent text-accent-ink">
          <Check className="h-2 w-2" strokeWidth={3.5} />
        </span>
      </span>
    );
  }
  if (status === "checking") return <RefreshCw className={`${className} animate-spin`} aria-hidden="true" />;
  if (status === "saving") return <CloudUpload className={`${className} animate-pulse`} aria-hidden="true" />;
  if (status === "localOnly") return <HardDrive className={className} aria-hidden="true" />;
  if (status === "offline") return <CloudOff className={className} aria-hidden="true" />;
  if (status === "conflict") return <CloudAlert className={className} aria-hidden="true" />;
  return <AlertTriangle className={className} aria-hidden="true" />;
}

/** Top-bar sync status: text + small icon, always visible. */
export function CloudSyncStatus() {
  const { cloudSync } = useHabits();
  const { t } = useI18n();
  const { status } = cloudSync;
  const shortLabel = t(SHORT_LABEL_KEYS[status]);
  const longLabel = t(LONG_LABEL_KEYS[status]);

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={longLabel}
      title={longLabel}
      className={[
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors duration-200",
        TONE_CLASSES[status],
      ].join(" ")}
    >
      <StatusIcon status={status} />
      <span>{shortLabel}</span>
    </span>
  );
}
