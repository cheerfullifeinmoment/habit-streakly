import { describe, expect, it } from "vitest";
import type { Habit, PersistedState } from "../types";
import {
  SYNC_META_KEY,
  decideSync,
  hashState,
  isEmptyState,
  readSyncMeta,
  writeSyncMeta,
  type CloudDocument,
} from "./cloudSync";

const habit: Habit = {
  id: "habit-1",
  name: "Read",
  icon: "book-open",
  color: "persimmon",
  schedule: { type: "daily" },
  startDate: "2026-12-28",
  status: "active",
  createdAt: "2026-12-28T00:00:00.000Z",
};

const local: PersistedState = {
  version: 1,
  habits: [habit],
  checkIns: [],
  settings: { language: "en", theme: "system" },
};

function remoteOf(state: PersistedState, etag = '"e1"'): CloudDocument {
  return { state, etag, updatedAt: "2026-12-30T10:00:00.000Z" };
}

describe("state hashing", () => {
  it("is stable regardless of object key order", () => {
    const reordered = {
      settings: { theme: "system", language: "en" },
      checkIns: [],
      habits: [
        {
          createdAt: "2026-12-28T00:00:00.000Z",
          status: "active",
          startDate: "2026-12-28",
          schedule: { type: "daily" },
          color: "persimmon",
          icon: "book-open",
          name: "Read",
          id: "habit-1",
        },
      ],
      version: 1,
    } as PersistedState;
    expect(hashState(local)).toBe(hashState(reordered));
    expect(hashState({ ...local, settings: { ...local.settings, theme: "dark" } })).not.toBe(hashState(local));
  });

  it("recognizes an empty state", () => {
    expect(isEmptyState({ ...local, habits: [], checkIns: [] })).toBe(true);
    expect(isEmptyState(local)).toBe(false);
  });
});

describe("sync decision", () => {
  it("pushes local when there is no cloud document", () => {
    expect(decideSync(local, null, null)).toEqual({ type: "push", etag: null, state: local });
  });

  it("treats identical content as already synced", () => {
    const decision = decideSync(local, null, remoteOf(local, '"e9"'));
    expect(decision).toEqual({ type: "synced", meta: { etag: '"e9"', hash: hashState(local) } });
  });

  it("adopts the cloud copy when local is empty and has never synced", () => {
    const empty: PersistedState = { ...local, habits: [] };
    expect(decideSync(empty, null, remoteOf(local))).toEqual({ type: "adopt", remote: remoteOf(local) });
  });

  it("opens a first-sync conflict when both sides have data and no sync record exists", () => {
    const decision = decideSync(local, null, remoteOf({ ...local, settings: { ...local.settings, theme: "dark" } }));
    expect(decision.type).toBe("conflict");
    if (decision.type === "conflict") {
      expect(decision.conflict.kind).toBe("first-sync");
      expect(decision.conflict.remote.etag).toBe('"e1"');
    }
  });

  it("pushes when the cloud ETag is unchanged but local changed since the last sync", () => {
    const meta = { etag: '"e1"', hash: hashState({ ...local, habits: [] }) };
    const decision = decideSync(local, meta, remoteOf({ ...local, habits: [] }));
    expect(decision).toEqual({ type: "push", etag: '"e1"', state: local });
  });

  it("reports synced when ETag is unchanged and local matches the last synced hash", () => {
    const meta = { etag: '"e1"', hash: hashState(local) };
    expect(decideSync(local, meta, remoteOf(local))).toEqual({ type: "synced", meta });
  });

  it("adopts a newer remote version when local has no unsynced changes", () => {
    const meta = { etag: '"e1"', hash: hashState(local) };
    const remoteState = { ...local, settings: { ...local.settings, theme: "dark" as const } };
    const remote = remoteOf(remoteState, '"e2"');
    expect(decideSync(local, meta, remote)).toEqual({ type: "adopt", remote });
  });

  it("opens an update conflict when remote changed and local also has unsynced changes", () => {
    const meta = { etag: '"e1"', hash: hashState({ ...local, habits: [] }) };
    const remote = remoteOf({ ...local, settings: { ...local.settings, theme: "dark" } }, '"e2"');
    const decision = decideSync(local, meta, remote);
    expect(decision.type).toBe("conflict");
    if (decision.type === "conflict") {
      expect(decision.conflict.kind).toBe("update");
      expect(decision.conflict.remote.etag).toBe('"e2"');
    }
  });
});

describe("sync metadata persistence", () => {
  it("reads and writes the sync meta under the habit-streakly key", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    } as unknown as Storage;
    expect(readSyncMeta(storage)).toBeNull();
    expect(writeSyncMeta({ etag: '"e1"', hash: "abc" }, storage)).toBe(true);
    expect(data.get(SYNC_META_KEY)).toBe(JSON.stringify({ etag: '"e1"', hash: "abc" }));
    expect(readSyncMeta(storage)).toEqual({ etag: '"e1"', hash: "abc" });
  });

  it("ignores malformed sync metadata", () => {
    const storage = {
      getItem: () => '{"etag": 5, "hash": "abc"}',
    } as unknown as Storage;
    expect(readSyncMeta(storage)).toBeNull();
  });
});
