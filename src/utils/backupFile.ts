import { serializeBackup } from "../store/storage";
import type { PersistedState } from "../types";

/** Trigger a browser download of `streakly-backup-YYYY-MM-DD.json` using the local date. */
export function downloadBackup(state: PersistedState, today: string): void {
  const blob = new Blob([serializeBackup(state)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `streakly-backup-${today}.json`;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
