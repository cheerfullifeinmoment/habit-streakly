import { describe, expect, it } from "vitest";
import type { CheckIn, Habit, PersistedState } from "../types";
import { EMPTY_STATE, STORAGE_KEY, loadState, migrate, parseImport, saveState, serializeBackup } from "./storage";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const habit: Habit = {
  id: "habit-1",
  name: "阅读 20 分钟",
  icon: "book-open",
  color: "persimmon",
  schedule: { type: "daily" },
  startDate: "2026-12-28",
  status: "active",
  createdAt: "2026-12-28T01:00:00.000Z",
};

const checkIn: CheckIn = {
  id: "checkin-1",
  habitId: "habit-1",
  date: "2026-12-29",
  createdAt: "2026-12-29T01:00:00.000Z",
};

const validState: PersistedState = {
  version: 1,
  habits: [habit],
  checkIns: [checkIn],
  settings: { language: "zh", theme: "dark" },
};

describe("storage", () => {
  it("uses the habit-streakly keys and returns an empty state when nothing is stored", () => {
    expect(STORAGE_KEY).toBe("habit-streakly:state");
    const state = loadState(createMemoryStorage());
    expect(state).toEqual(EMPTY_STATE);
    expect(state.version).toBe(1);
    expect(["en", "zh"]).toContain(state.settings.language);
  });

  it("falls back to an empty state for malformed JSON or an unknown version", () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, "{not json");
    expect(loadState(storage)).toEqual(EMPTY_STATE);

    storage.setItem(STORAGE_KEY, JSON.stringify({ ...validState, version: 2 }));
    expect(loadState(storage)).toEqual(EMPTY_STATE);
  });

  it("round-trips state through saveState and loadState", () => {
    const storage = createMemoryStorage();
    expect(saveState(validState, storage)).toBe(true);
    expect(loadState(storage)).toEqual(validState);
  });

  it("reports a failed save instead of throwing", () => {
    const storage = createMemoryStorage();
    storage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    expect(saveState(validState, storage)).toBe(false);
  });

  it("leniently drops malformed habits and check-ins during local load", () => {
    const raw = {
      version: 1,
      habits: [
        habit,
        { ...habit, id: "h2", name: "x".repeat(31) },
        { ...habit, id: "h3", icon: "not-real" },
        { ...habit, id: "h4", schedule: { type: "weekly", timesPerWeek: 8 } },
        { ...habit, id: "h5", schedule: { type: "daily", timesPerWeek: 2 } },
        { ...habit, id: "h6", startDate: "2026-02-30" },
        { ...habit, id: "h7", status: "archived" },
        { ...habit, id: "h8", status: "active", archivedOn: "2026-12-29" },
        { ...habit },
      ],
      checkIns: [
        checkIn,
        { ...checkIn, id: "c2", habitId: "missing" },
        { ...checkIn, id: "c3", date: "2026-12-27" },
        { ...checkIn, id: "c4", date: "2026-12-29" },
        { ...checkIn, id: "checkin-1", date: "2026-12-28" },
        { ...checkIn, id: "c5", date: "2026-12-30", habitId: "h2" },
      ],
      settings: { language: "fr", theme: "neon" },
    };
    const migrated = migrate(raw, "en");
    expect(migrated.version).toBe(1);
    expect(migrated.habits.map((entry) => entry.id)).toEqual(["habit-1"]);
    expect(migrated.checkIns.map((entry) => entry.id)).toEqual(["checkin-1"]);
    expect(migrated.settings).toEqual({ language: "en", theme: "system" });
  });

  it("keeps valid archived habits and drops check-ins after the archive date", () => {
    const archived: Habit = { ...habit, id: "archived-1", status: "archived", archivedOn: "2026-12-29" };
    const raw = {
      version: 1,
      habits: [archived],
      checkIns: [
        { ...checkIn, id: "c1", habitId: "archived-1", date: "2026-12-28" },
        { ...checkIn, id: "c2", habitId: "archived-1", date: "2026-12-30" },
      ],
      settings: { language: "en", theme: "light" },
    };
    const migrated = migrate(raw, "en");
    expect(migrated.habits).toHaveLength(1);
    expect(migrated.habits[0].archivedOn).toBe("2026-12-29");
    expect(migrated.checkIns.map((entry) => entry.id)).toEqual(["c1"]);
  });
});

describe("strict import validation", () => {
  it("accepts a valid version 1 backup and normalizes names", () => {
    const result = parseImport({ ...validState, habits: [{ ...habit, name: "  Read  " }] });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.habits[0].name).toBe("Read");
      expect(result.state).toEqual({ ...validState, habits: [{ ...habit, name: "Read" }] });
    }
  });

  it("round-trips optional notes, trims them on import, and drops invalid notes leniently", () => {
    const withNotes = { ...validState, habits: [{ ...habit, notes: "  Before bed  " }] };
    const imported = parseImport(withNotes);
    expect(imported.ok).toBe(true);
    if (imported.ok) expect(imported.state.habits[0].notes).toBe("Before bed");

    expect(parseImport({ ...validState, habits: [{ ...habit, notes: "x".repeat(501) }] }).ok).toBe(false);
    expect(parseImport({ ...validState, habits: [{ ...habit, notes: 42 }] }).ok).toBe(false);
    expect(parseImport({ ...validState, habits: [{ ...habit, notes: "   " }] }).ok).toBe(true);

    const lenient = migrate(
      {
        ...validState,
        habits: [
          { ...habit, id: "with-notes", notes: "  Keep me  " },
          { ...habit, id: "bad-notes", notes: "x".repeat(501) },
        ],
      },
      "en",
    );
    expect(lenient.habits.map((entry) => entry.id)).toEqual(["with-notes", "bad-notes"]);
    expect(lenient.habits[0].notes).toBe("Keep me");
    expect(lenient.habits[1].notes).toBeUndefined();
  });

  it("accepts the expanded icon and color registries in v1 backups", () => {
    expect(
      parseImport({
        ...validState,
        habits: [{ ...habit, icon: "camera", color: "rose", notes: "Test" }],
      }).ok,
    ).toBe(true);
    expect(parseImport({ ...validState, habits: [{ ...habit, icon: "photography" }] }).ok).toBe(false);
    expect(parseImport({ ...validState, habits: [{ ...habit, color: "black" }] }).ok).toBe(false);
  });

  it("persists the optional color palette while staying compatible with legacy documents", () => {
    const withPalette = {
      ...validState,
      settings: { ...validState.settings, palette: "indigo" as const },
    };
    expect(parseImport(withPalette)).toEqual({ ok: true, state: withPalette });
    expect(migrate(withPalette, "en")).toEqual(withPalette);
    expect(parseImport({ ...validState, settings: { ...validState.settings, palette: "neon" } }).ok).toBe(false);

    const legacy = migrate(
      {
        ...validState,
        settings: { language: "zh", theme: "dark", palette: "neon" },
      },
      "en",
    );
    expect(legacy.settings).toEqual({ language: "zh", theme: "dark" });
    expect(loadState(createMemoryStorage()).settings).toEqual(EMPTY_STATE.settings);
  });

  it("reports an incompatible version separately from an invalid file", () => {
    expect(parseImport({ ...validState, version: 2 })).toEqual({ ok: false, reason: "version" });
    expect(parseImport({ ...validState, version: 0 })).toEqual({ ok: false, reason: "version" });
    expect(parseImport({ ...validState, version: "1" })).toEqual({ ok: false, reason: "version" });
    expect(parseImport({ habits: [] })).toEqual({ ok: false, reason: "invalid" });
    expect(parseImport(null)).toEqual({ ok: false, reason: "invalid" });
    expect(parseImport([])).toEqual({ ok: false, reason: "invalid" });
  });

  it("rejects missing settings, bad enums, bad schedules and bad dates", () => {
    const withoutSettings = { version: 1, habits: [habit], checkIns: [checkIn] };
    expect(parseImport(withoutSettings).ok).toBe(false);
    expect(parseImport({ ...validState, settings: { language: "fr", theme: "dark" } }).ok).toBe(false);
    expect(parseImport({ ...validState, settings: { language: "en", theme: "neon" } }).ok).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, icon: "not-real" }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, color: "neon" }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, schedule: { type: "weekly", timesPerWeek: 0 } }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, schedule: { type: "interval", everyDays: 91 } }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, schedule: { type: "daily", everyDays: 3 } }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, startDate: "2026-02-30" }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, name: " " }] }).ok,
    ).toBe(false);
    expect(
      parseImport({ ...validState, habits: [{ ...habit, name: "a".repeat(31) }] }).ok,
    ).toBe(false);
  });

  it("rejects invalid archive boundaries", () => {
    expect(parseImport({ ...validState, habits: [{ ...habit, status: "archived" }] }).ok).toBe(false);
    expect(
      parseImport({
        ...validState,
        habits: [{ ...habit, status: "archived", archivedOn: "2026-12-27" }],
      }).ok,
    ).toBe(false);
    expect(
      parseImport({
        ...validState,
        habits: [{ ...habit, status: "active", archivedOn: "2026-12-29" }],
      }).ok,
    ).toBe(false);
    expect(
      parseImport({
        ...validState,
        habits: [{ ...habit, status: "archived", archivedOn: "2026-12-29" }],
      }).ok,
    ).toBe(true);
  });

  it("rejects broken references, duplicate ids and duplicate habit/date pairs", () => {
    expect(parseImport({ ...validState, checkIns: [{ ...checkIn, habitId: "missing" }] }).ok).toBe(false);
    expect(parseImport({ ...validState, checkIns: [checkIn, { ...checkIn, id: "c2" }] }).ok).toBe(false);
    expect(parseImport({ ...validState, checkIns: [checkIn, { ...checkIn, date: "2026-12-29", id: "c2" }] }).ok).toBe(
      false,
    );
    expect(parseImport({ ...validState, habits: [habit, { ...habit }] }).ok).toBe(false);
    expect(
      parseImport({
        ...validState,
        checkIns: [{ ...checkIn, date: "2026-12-27" }],
      }).ok,
    ).toBe(false);
    expect(
      parseImport({
        ...validState,
        habits: [{ ...habit, status: "archived", archivedOn: "2026-12-29" }],
        checkIns: [checkIn, { ...checkIn, id: "c2", date: "2026-12-30" }],
      }).ok,
    ).toBe(false);
  });

  it("serializes a pretty backup with only persisted fields and round-trips it", () => {
    const text = serializeBackup(validState);
    const parsed = JSON.parse(text);
    expect(parsed.version).toBe(1);
    expect(Object.keys(parsed).sort()).toEqual(["checkIns", "habits", "settings", "version"]);
    expect(text).toContain('\n  "habits"');
    expect(text).toContain('\n  "checkIns"');
    expect(text).toContain('\n  "settings"');
    expect(text.endsWith("\n")).toBe(true);
    expect(parseImport(parsed)).toEqual({ ok: true, state: validState });
  });
});
