import { useCallback, useEffect, useRef, useState, type Dispatch } from "react";
import {
  decideSync,
  hashState,
  readSyncMeta,
  writeSyncMeta,
  type CloudDocument,
  type CloudSyncState,
  type CloudSyncStatus,
  type SyncConflict,
  type SyncMeta,
} from "../store/cloudSync";
import type { HabitAction } from "../store/reducer";
import type { PersistedState } from "../types";

const SYNC_DISABLED = import.meta.env.MODE === "test";
const PUSH_DEBOUNCE_MS = 1000;
const RETRY_PUSH_DELAY_MS = 300;

interface CloudGetResponse {
  state: PersistedState | null;
  etag: string | null;
  updatedAt?: string | null;
}

interface CloudPutSuccess {
  etag: string;
  updatedAt?: string | null;
}

interface CloudPutConflict {
  error?: string;
  state?: PersistedState | null;
  etag?: string | null;
  updatedAt?: string | null;
}

type FetchOutcome =
  | { kind: "ok"; state: PersistedState | null; etag: string | null; updatedAt?: string | null }
  | { kind: "unavailable" }
  | { kind: "offline" }
  | { kind: "unauthorized" }
  | { kind: "error"; status?: number };

type PutOutcome =
  | { kind: "ok"; etag: string; updatedAt?: string | null }
  | { kind: "conflict"; remote: CloudDocument }
  | { kind: "unavailable" }
  | { kind: "offline" }
  | { kind: "unauthorized" }
  | { kind: "error"; status?: number };

function isJsonResponse(response: Response): boolean {
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json");
}

async function getCloudState(): Promise<FetchOutcome> {
  if (typeof fetch !== "function") return { kind: "offline" };
  try {
    const response = await fetch("/api/state", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (response.status === 401 || response.status === 403) return { kind: "unauthorized" };
    if (response.status === 404) return { kind: "unavailable" };
    if (!isJsonResponse(response)) return { kind: "unavailable" };
    if (!response.ok) return { kind: "error", status: response.status };
    const data = (await response.json()) as CloudGetResponse;
    const state = data.state ?? null;
    const etag = data.etag ?? null;
    if (state !== null && !etag) return { kind: "error" };
    return { kind: "ok", state, etag, updatedAt: data.updatedAt };
  } catch {
    return { kind: "offline" };
  }
}

async function putCloudState(state: PersistedState, etag: string | null): Promise<PutOutcome> {
  if (typeof fetch !== "function") return { kind: "offline" };
  try {
    const response = await fetch("/api/state", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ state, etag }),
    });
    if (response.status === 401 || response.status === 403) return { kind: "unauthorized" };
    if (response.status === 404) return { kind: "unavailable" };
    if (!isJsonResponse(response)) return { kind: "unavailable" };
    if (response.status === 409 || response.status === 412) {
      const data = (await response.json().catch(() => null)) as CloudPutConflict | null;
      if (data?.state && data.etag) {
        return {
          kind: "conflict",
          remote: { state: data.state, etag: data.etag, updatedAt: data.updatedAt ?? null },
        };
      }
      return { kind: "error", status: response.status };
    }
    if (!response.ok) return { kind: "error", status: response.status };
    const data = (await response.json()) as CloudPutSuccess;
    if (!data.etag) return { kind: "error" };
    return { kind: "ok", etag: data.etag, updatedAt: data.updatedAt };
  } catch {
    return { kind: "offline" };
  }
}

/**
 * Optional cloud sync against the SWA Functions API (`/api/state`).
 *
 * It is intentionally silent when the API is unavailable (plain `npm run dev`
 * without the Functions emulator). The local reducer stays the source of truth
 * for immediate UI updates; cloud writes are debounced ~1s and protected by ETags.
 */
export function useCloudSync(state: PersistedState, dispatch: Dispatch<HabitAction>): CloudSyncState {
  const [status, setStatus] = useState<CloudSyncStatus>(SYNC_DISABLED ? "localOnly" : "checking");
  const [conflict, setConflict] = useState<SyncConflict | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const statusRef = useRef<CloudSyncStatus>(status);
  const conflictRef = useRef<SyncConflict | null>(conflict);
  const metaRef = useRef<SyncMeta | null>(null);
  const initializedRef = useRef(false);
  const startedRef = useRef(false);
  const pushingRef = useRef(false);
  const queuedRef = useRef(false);
  const mountedRef = useRef(true);
  const timerRef = useRef<number | null>(null);

  const pushSnapshotRef = useRef<(snapshot: PersistedState, etag: string | null) => Promise<void>>(async () => {});
  const pushCurrentRef = useRef<() => Promise<void>>(async () => {});
  const schedulePushRef = useRef<(delay: number) => void>(() => {});
  const bootstrapRef = useRef<() => Promise<void>>(async () => {});
  const retryRef = useRef<() => Promise<void>>(async () => {});
  const syncNowRef = useRef<() => Promise<void>>(async () => {});

  const updateStatus = (next: CloudSyncStatus) => {
    statusRef.current = next;
    if (mountedRef.current) setStatus(next);
  };
  const updateConflict = (next: SyncConflict | null) => {
    conflictRef.current = next;
    if (mountedRef.current) setConflict(next);
  };
  const saveMeta = (meta: SyncMeta) => {
    metaRef.current = meta;
    writeSyncMeta(meta);
  };

  const pushSnapshot = async (snapshot: PersistedState, etag: string | null): Promise<void> => {
    if (!mountedRef.current) return;
    if (pushingRef.current) {
      queuedRef.current = true;
      return;
    }
    pushingRef.current = true;
    queuedRef.current = false;
    if (statusRef.current !== "offline") updateStatus("saving");
    const outcome = await putCloudState(snapshot, etag);
    pushingRef.current = false;
    if (!mountedRef.current) return;

    if (outcome.kind === "ok") {
      const nextMeta: SyncMeta = { etag: outcome.etag, hash: hashState(snapshot) };
      saveMeta(nextMeta);
      if (hashState(stateRef.current) === nextMeta.hash) {
        updateStatus("synced");
      } else {
        // Local edits arrived while this write was in flight: push again.
        updateStatus("saving");
        schedulePushRef.current(RETRY_PUSH_DELAY_MS);
      }
    } else if (outcome.kind === "conflict") {
      updateConflict({ kind: "update", remote: outcome.remote });
      updateStatus("conflict");
    } else if (outcome.kind === "offline") {
      updateStatus("offline");
    } else if (outcome.kind === "unavailable") {
      updateStatus(metaRef.current ? "offline" : "localOnly");
    } else {
      updateStatus("error");
    }

    if (queuedRef.current) {
      queuedRef.current = false;
      if (
        initializedRef.current &&
        !conflictRef.current &&
        statusRef.current !== "offline" &&
        statusRef.current !== "error" &&
        statusRef.current !== "localOnly"
      ) {
        schedulePushRef.current(RETRY_PUSH_DELAY_MS);
      }
    }
  };
  pushSnapshotRef.current = pushSnapshot;

  const pushCurrent = async (): Promise<void> => {
    if (SYNC_DISABLED || !mountedRef.current) return;
    const meta = metaRef.current;
    if (!initializedRef.current || !meta || conflictRef.current) return;
    if (statusRef.current === "localOnly" || statusRef.current === "error") return;
    const snapshot = stateRef.current;
    if (hashState(snapshot) === meta.hash) {
      if (statusRef.current !== "conflict") updateStatus("synced");
      return;
    }
    await pushSnapshot(snapshot, meta.etag);
  };
  pushCurrentRef.current = pushCurrent;

  const schedulePush = (delay: number) => {
    if (SYNC_DISABLED) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void pushCurrentRef.current();
    }, delay);
  };
  schedulePushRef.current = schedulePush;

  const bootstrap = async (): Promise<void> => {
    if (SYNC_DISABLED || !mountedRef.current) return;
    updateStatus("checking");
    const meta = readSyncMeta();
    metaRef.current = meta;
    const outcome = await getCloudState();
    if (!mountedRef.current) return;
    if (outcome.kind === "unavailable") {
      updateStatus("localOnly");
      return;
    }
    if (outcome.kind === "offline") {
      updateStatus("offline");
      return;
    }
    if (outcome.kind === "unauthorized" || outcome.kind === "error") {
      updateStatus("error");
      return;
    }

    let remote: CloudDocument | null = null;
    if (outcome.state !== null) {
      if (!outcome.etag) {
        updateStatus("error");
        return;
      }
      remote = { state: outcome.state, etag: outcome.etag, updatedAt: outcome.updatedAt };
    }

    const decision = decideSync(stateRef.current, meta, remote);
    initializedRef.current = true;
    if (decision.type === "synced") {
      saveMeta(decision.meta);
      updateStatus("synced");
    } else if (decision.type === "adopt") {
      saveMeta({ etag: decision.remote.etag, hash: hashState(decision.remote.state) });
      updateStatus("synced");
      dispatch({ type: "IMPORT_STATE", payload: decision.remote.state });
    } else if (decision.type === "conflict") {
      updateConflict(decision.conflict);
      updateStatus("conflict");
    } else {
      updateStatus("saving");
      void pushSnapshotRef.current(decision.state, decision.etag);
    }
  };
  bootstrapRef.current = bootstrap;

  const retry = async (): Promise<void> => {
    if (SYNC_DISABLED || !mountedRef.current || conflictRef.current) return;
    if (
      !initializedRef.current ||
      statusRef.current === "offline" ||
      statusRef.current === "error" ||
      statusRef.current === "localOnly"
    ) {
      initializedRef.current = false;
      await bootstrapRef.current();
      return;
    }
    const meta = metaRef.current;
    if (meta && hashState(stateRef.current) !== meta.hash) schedulePushRef.current(0);
  };
  retryRef.current = retry;

  const syncNow = async (): Promise<void> => {
    if (SYNC_DISABLED || !mountedRef.current || conflictRef.current) return;
    if (
      !initializedRef.current ||
      statusRef.current === "offline" ||
      statusRef.current === "error" ||
      statusRef.current === "localOnly"
    ) {
      initializedRef.current = false;
      await bootstrapRef.current();
      return;
    }
    const meta = metaRef.current;
    if (meta && hashState(stateRef.current) !== meta.hash) {
      await pushCurrentRef.current();
      return;
    }
    // Nothing dirty locally: re-check the cloud for changes from other devices.
    initializedRef.current = false;
    await bootstrapRef.current();
  };
  syncNowRef.current = syncNow;

  useEffect(() => {
    if (SYNC_DISABLED) return;
    mountedRef.current = true;
    if (!startedRef.current) {
      startedRef.current = true;
      void bootstrapRef.current();
    }
    const handleOnline = () => {
      void retryRef.current();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void retryRef.current();
    };
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (SYNC_DISABLED) return;
    if (!initializedRef.current || conflictRef.current) return;
    const meta = metaRef.current;
    if (!meta) return;
    if (hashState(state) === meta.hash) return;
    if (statusRef.current === "localOnly" || statusRef.current === "error") return;
    if (statusRef.current !== "offline") updateStatus("saving");
    schedulePushRef.current(PUSH_DEBOUNCE_MS);
  }, [state]);

  const resolveConflict = useCallback(
    (choice: "cloud" | "local") => {
      const current = conflictRef.current;
      if (!current) return;
      conflictRef.current = null;
      if (mountedRef.current) setConflict(null);
      if (choice === "cloud") {
        const meta: SyncMeta = { etag: current.remote.etag, hash: hashState(current.remote.state) };
        metaRef.current = meta;
        writeSyncMeta(meta);
        statusRef.current = "synced";
        if (mountedRef.current) setStatus("synced");
        dispatch({ type: "IMPORT_STATE", payload: current.remote.state });
      } else {
        statusRef.current = "saving";
        if (mountedRef.current) setStatus("saving");
        void pushSnapshotRef.current(stateRef.current, current.remote.etag);
      }
    },
    [dispatch],
  );

  const syncNowCallback = useCallback(() => {
    void syncNowRef.current();
  }, []);

  return { status, conflict, resolveConflict, syncNow: syncNowCallback };
}
