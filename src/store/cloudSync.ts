import type { PersistedState } from "../types";

/** Local bookkeeping for the last successful cloud sync of this origin. */
export const SYNC_META_KEY = "habit-streakly:sync";

export interface SyncMeta {
  etag: string | null;
  hash: string;
}

export interface CloudDocument {
  state: PersistedState;
  etag: string;
  updatedAt?: string | null;
}

export interface SyncConflict {
  kind: "first-sync" | "update";
  remote: CloudDocument;
}

export type CloudSyncStatus =
  | "checking"
  | "saving"
  | "synced"
  | "localOnly"
  | "offline"
  | "conflict"
  | "error";

export interface CloudSyncState {
  status: CloudSyncStatus;
  conflict: SyncConflict | null;
  resolveConflict: (choice: "cloud" | "local") => void;
  /** Manual sync entry used by the Settings screen. */
  syncNow: () => void;
}

export type SyncDecision =
  | { type: "synced"; meta: SyncMeta }
  | { type: "adopt"; remote: CloudDocument }
  | { type: "push"; etag: string | null; state: PersistedState }
  | { type: "conflict"; conflict: SyncConflict };

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const entry = (value as Record<string, unknown>)[key];
      if (entry !== undefined) result[key] = canonicalize(entry);
    }
    return result;
  }
  return value;
}

/** Stable 64-bit FNV-1a hash of the canonical JSON so key order doesn't matter. */
export function hashState(state: PersistedState): string {
  const text = JSON.stringify(canonicalize(state));
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

export function isEmptyState(state: PersistedState): boolean {
  return state.habits.length === 0 && state.checkIns.length === 0;
}

export function readSyncMeta(
  storage: Storage | undefined = typeof window !== "undefined" ? window.localStorage : undefined,
): SyncMeta | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SYNC_META_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const { etag, hash } = parsed as { etag?: unknown; hash?: unknown };
    if (typeof hash !== "string" || !hash) return null;
    if (etag !== null && typeof etag !== "string") return null;
    return { etag: etag ?? null, hash };
  } catch {
    return null;
  }
}

export function writeSyncMeta(meta: SyncMeta, storage?: Storage): boolean {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) return false;
  try {
    target.setItem(SYNC_META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure sync decision for a single-user, whole-state JSON document.
 *
 * - No cloud document → push local (create it).
 * - No local sync record yet → adopt cloud if local is empty, conflict if both have data.
 * - Same ETag → push only if local changed since last sync; otherwise in sync.
 * - New ETag → adopt cloud if local is clean; otherwise it's a conflict.
 *
 * Conflict resolution never merges automatically; the user chooses a whole copy.
 */
export function decideSync(local: PersistedState, meta: SyncMeta | null, remote: CloudDocument | null): SyncDecision {
  if (!remote) return { type: "push", etag: null, state: local };

  const localHash = hashState(local);
  const remoteHash = hashState(remote.state);
  if (localHash === remoteHash) return { type: "synced", meta: { etag: remote.etag, hash: remoteHash } };

  if (!meta) {
    return isEmptyState(local)
      ? { type: "adopt", remote }
      : { type: "conflict", conflict: { kind: "first-sync", remote } };
  }

  if (remote.etag === meta.etag) {
    return localHash === meta.hash ? { type: "synced", meta } : { type: "push", etag: meta.etag, state: local };
  }

  return localHash === meta.hash
    ? { type: "adopt", remote }
    : { type: "conflict", conflict: { kind: "update", remote } };
}
