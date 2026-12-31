import { describe, expect, it } from "vitest";
import type { CheckIn, Habit, PersistedState } from "../types";
import { reducer, type HabitAction } from "./reducer";

const today = "2026-12-30";

function emptyState(): PersistedState {
  return {
    version: 1,
    habits: [],
    checkIns: [],
    settings: { language: "en", theme: "system" },
  };
}

const baseHabit: Habit = {
  id: "habit-1",
  name: "Reading",
  icon: "book-open",
  color: "persimmon",
  schedule: { type: "daily" },
  startDate: "2026-12-28",
  status: "active",
  createdAt: "2026-12-28T00:00:00.000Z",
};

function stateWith(habits: Habit[], checkIns: CheckIn[] = []): PersistedState {
  return { ...emptyState(), habits, checkIns };
}

function apply(state: PersistedState, ...actions: HabitAction[]): PersistedState {
  return actions.reduce((current, action) => reducer(current, action), state);
}

describe("habit lifecycle", () => {
  it("adds a habit with the local save date as startDate and appends it", () => {
    const next = reducer(emptyState(), {
      type: "ADD_HABIT",
      payload: {
        name: "  阅读 20 分钟  ",
        icon: "book-open",
        color: "persimmon",
        schedule: { type: "weekly", timesPerWeek: 3 },
        today,
      },
    });
    expect(next.habits).toHaveLength(1);
    expect(next.habits[0]).toMatchObject({
      name: "阅读 20 分钟",
      startDate: today,
      status: "active",
      schedule: { type: "weekly", timesPerWeek: 3 },
    });
    expect(next.habits[0].id).toBeTruthy();
    expect(next.habits[0].createdAt).toBeTruthy();
    expect(next.habits[0].archivedOn).toBeUndefined();

    const appended = reducer(next, {
      type: "ADD_HABIT",
      payload: { name: "Walk", icon: "footprints", color: "moss", schedule: { type: "daily" }, today },
    });
    expect(appended.habits.map((habit) => habit.name)).toEqual(["阅读 20 分钟", "Walk"]);
  });

  it("rejects invalid drafts", () => {
    const invalid = [
      { name: " ", icon: "book-open", color: "persimmon", schedule: { type: "daily" }, today },
      { name: "x".repeat(31), icon: "book-open", color: "persimmon", schedule: { type: "daily" }, today },
      { name: "Read", icon: "bad", color: "persimmon", schedule: { type: "daily" }, today },
      { name: "Read", icon: "book-open", color: "bad", schedule: { type: "daily" }, today },
      { name: "Read", icon: "book-open", color: "persimmon", schedule: { type: "weekly", timesPerWeek: 8 }, today },
      { name: "Read", icon: "book-open", color: "persimmon", schedule: { type: "daily" }, today: "bad" },
    ];
    for (const payload of invalid) {
      expect(reducer(emptyState(), { type: "ADD_HABIT", payload: payload as never })).toEqual(emptyState());
    }
  });

  it("accepts a future startDate when creating and rejects past or invalid start dates", () => {
    const future = reducer(emptyState(), {
      type: "ADD_HABIT",
      payload: {
        name: "Future habit",
        icon: "sun",
        color: "ochre",
        schedule: { type: "daily" },
        today,
        startDate: "2027-01-05",
      },
    });
    expect(future.habits).toHaveLength(1);
    expect(future.habits[0].startDate).toBe("2027-01-05");

    const past = reducer(emptyState(), {
      type: "ADD_HABIT",
      payload: {
        name: "Past habit",
        icon: "sun",
        color: "ochre",
        schedule: { type: "daily" },
        today,
        startDate: "2026-12-29",
      },
    });
    expect(past).toEqual(emptyState());

    const invalid = reducer(emptyState(), {
      type: "ADD_HABIT",
      payload: {
        name: "Invalid habit",
        icon: "sun",
        color: "ochre",
        schedule: { type: "daily" },
        today,
        startDate: "2027-02-30",
      },
    });
    expect(invalid).toEqual(emptyState());
  });

  it("stores optional notes on create and update, trims them, and clears them with an empty string", () => {
    const created = reducer(emptyState(), {
      type: "ADD_HABIT",
      payload: {
        name: "Read",
        notes: "  Before bed  ",
        icon: "camera",
        color: "rose",
        schedule: { type: "daily" },
        today,
      },
    });
    expect(created.habits[0]).toMatchObject({ notes: "Before bed", icon: "camera", color: "rose" });

    const updated = reducer(created, {
      type: "UPDATE_HABIT",
      payload: { id: created.habits[0].id, patch: { notes: "After lunch" } },
    });
    expect(updated.habits[0].notes).toBe("After lunch");

    const cleared = reducer(updated, {
      type: "UPDATE_HABIT",
      payload: { id: created.habits[0].id, patch: { notes: "   " } },
    });
    expect(cleared.habits[0].notes).toBeUndefined();

    const tooLong = reducer(created, {
      type: "UPDATE_HABIT",
      payload: { id: created.habits[0].id, patch: { notes: "x".repeat(501) } },
    });
    expect(tooLong).toEqual(created);

    const rejectedCreate = reducer(emptyState(), {
      type: "ADD_HABIT",
      payload: {
        name: "Read",
        notes: "x".repeat(501),
        icon: "book-open",
        color: "persimmon",
        schedule: { type: "daily" },
        today,
      },
    });
    expect(rejectedCreate).toEqual(emptyState());
  });

  it("updates name, icon and color, and lets the schedule change only without check-ins", () => {
    const noCheckIns = stateWith([baseHabit]);
    const changed = reducer(noCheckIns, {
      type: "UPDATE_HABIT",
      payload: { id: "habit-1", patch: { name: "Read more", schedule: { type: "interval", everyDays: 3 } } },
    });
    expect(changed.habits[0]).toMatchObject({
      name: "Read more",
      schedule: { type: "interval", everyDays: 3 },
    });

    const withCheckIn = stateWith([baseHabit], [
      { id: "c1", habitId: "habit-1", date: "2026-12-29", createdAt: "2026-12-29T00:00:00.000Z" },
    ]);
    const locked = reducer(withCheckIn, {
      type: "UPDATE_HABIT",
      payload: {
        id: "habit-1",
        patch: {
          name: "Read more",
          icon: "moon",
          color: "indigo",
          schedule: { type: "weekly", timesPerWeek: 5 },
        },
      },
    });
    expect(locked.habits[0]).toMatchObject({
      name: "Read more",
      icon: "moon",
      color: "indigo",
      schedule: { type: "daily" },
    });
  });

  it("rejects invalid update fields", () => {
    const state = stateWith([baseHabit]);
    expect(
      reducer(state, { type: "UPDATE_HABIT", payload: { id: "habit-1", patch: { name: " " } } }),
    ).toEqual(state);
    expect(
      reducer(state, { type: "UPDATE_HABIT", payload: { id: "habit-1", patch: { schedule: { type: "daily" } as never } } }),
    ).toEqual(state);
    expect(reducer(state, { type: "UPDATE_HABIT", payload: { id: "missing", patch: { name: "X" } } })).toEqual(state);
  });

  it("updates startDate as long as existing check-ins remain on or after it", () => {
    const withCheckIns = stateWith([baseHabit], [
      { id: "c1", habitId: "habit-1", date: "2026-12-29", createdAt: "x" },
      { id: "c2", habitId: "habit-1", date: "2026-12-30", createdAt: "x" },
    ]);
    const earlier = reducer(withCheckIns, {
      type: "UPDATE_HABIT",
      payload: { id: "habit-1", patch: { startDate: "2026-12-27" } },
    });
    expect(earlier.habits[0].startDate).toBe("2026-12-27");

    // 2026-12-30 is later than the earliest check-in (2026-12-29), so it must be rejected.
    expect(
      reducer(withCheckIns, {
        type: "UPDATE_HABIT",
        payload: { id: "habit-1", patch: { startDate: "2026-12-30" } },
      }),
    ).toEqual(withCheckIns);
    expect(
      reducer(withCheckIns, {
        type: "UPDATE_HABIT",
        payload: { id: "habit-1", patch: { startDate: "2026-02-30" } },
      }),
    ).toEqual(withCheckIns);

    const noCheckIns = stateWith([baseHabit]);
    const future = reducer(noCheckIns, {
      type: "UPDATE_HABIT",
      payload: { id: "habit-1", patch: { startDate: "2027-01-10" } },
    });
    expect(future.habits[0].startDate).toBe("2027-01-10");
  });

  it("archives once with the archive date and never unarchives", () => {
    const state = stateWith([baseHabit]);
    const archived = reducer(state, { type: "ARCHIVE_HABIT", payload: { id: "habit-1", today: "2026-12-30" } });
    expect(archived.habits[0]).toMatchObject({ status: "archived", archivedOn: "2026-12-30" });
    const again = reducer(archived, { type: "ARCHIVE_HABIT", payload: { id: "habit-1", today: "2027-01-05" } });
    expect(again).toEqual(archived);
    expect(reducer(state, { type: "ARCHIVE_HABIT", payload: { id: "habit-1", today: "2026-12-27" } })).toEqual(state);
  });

  it("deletes the habit together with all of its check-ins", () => {
    const other: Habit = { ...baseHabit, id: "habit-2", name: "Other" };
    const state = stateWith([baseHabit, other], [
      { id: "c1", habitId: "habit-1", date: "2026-12-29", createdAt: "x" },
      { id: "c2", habitId: "habit-2", date: "2026-12-29", createdAt: "x" },
    ]);
    const next = reducer(state, { type: "DELETE_HABIT", payload: { id: "habit-1" } });
    expect(next.habits.map((habit) => habit.id)).toEqual(["habit-2"]);
    expect(next.checkIns.map((checkIn) => checkIn.id)).toEqual(["c2"]);
  });
});

describe("check-ins", () => {
  it("adds a check-in with a generated id and audit timestamp", () => {
    const next = reducer(stateWith([baseHabit]), {
      type: "ADD_CHECK_IN",
      payload: { habitId: "habit-1", date: "2026-12-30", today },
    });
    expect(next.checkIns).toHaveLength(1);
    expect(next.checkIns[0]).toMatchObject({ habitId: "habit-1", date: "2026-12-30" });
    expect(next.checkIns[0].id).toBeTruthy();
    expect(next.checkIns[0].createdAt).toBeTruthy();
  });

  it("enforces future, duplicate, archived, before-start and completed-period rules", () => {
    const habit = stateWith([baseHabit]);
    expect(
      reducer(habit, { type: "ADD_CHECK_IN", payload: { habitId: "habit-1", date: "2026-12-31", today } }),
    ).toEqual(habit);
    expect(
      reducer(habit, { type: "ADD_CHECK_IN", payload: { habitId: "habit-1", date: "2026-12-27", today } }),
    ).toEqual(habit);

    const once = reducer(habit, {
      type: "ADD_CHECK_IN",
      payload: { habitId: "habit-1", date: "2026-12-30", today },
    });
    const twice = reducer(once, {
      type: "ADD_CHECK_IN",
      payload: { habitId: "habit-1", date: "2026-12-30", today },
    });
    expect(twice.checkIns).toHaveLength(1);

    const archived = reducer(once, { type: "ARCHIVE_HABIT", payload: { id: "habit-1", today } });
    const afterArchive = reducer(archived, {
      type: "ADD_CHECK_IN",
      payload: { habitId: "habit-1", date: "2026-12-29", today },
    });
    expect(afterArchive.checkIns).toHaveLength(1);
    expect(afterArchive.checkIns[0].date).toBe("2026-12-30");

    const weekly: Habit = {
      ...baseHabit,
      id: "weekly",
      schedule: { type: "weekly", timesPerWeek: 2 },
      startDate: "2026-12-28",
    };
    const completeWeek = apply(
      stateWith([weekly]),
      { type: "ADD_CHECK_IN", payload: { habitId: "weekly", date: "2026-12-28", today } },
      { type: "ADD_CHECK_IN", payload: { habitId: "weekly", date: "2026-12-29", today } },
    );
    expect(completeWeek.checkIns).toHaveLength(2);
    const third = reducer(completeWeek, {
      type: "ADD_CHECK_IN",
      payload: { habitId: "weekly", date: "2026-12-30", today },
    });
    expect(third.checkIns).toHaveLength(2);
  });

  it("allows backfilling an older incomplete period", () => {
    const next = reducer(stateWith([baseHabit]), {
      type: "ADD_CHECK_IN",
      payload: { habitId: "habit-1", date: "2026-12-29", today },
    });
    expect(next.checkIns.map((checkIn) => checkIn.date)).toEqual(["2026-12-29"]);
  });

  it("removes check-ins for active habits only and supports exact undo restoration", () => {
    const entry: CheckIn = {
      id: "checkin-1",
      habitId: "habit-1",
      date: "2026-12-29",
      createdAt: "2026-12-29T10:00:00.000Z",
    };
    const state = stateWith([baseHabit], [entry]);
    const removed = reducer(state, { type: "REMOVE_CHECK_IN", payload: { id: entry.id } });
    expect(removed.checkIns).toEqual([]);
    expect(reducer(state, { type: "REMOVE_CHECK_IN", payload: { id: "missing" } })).toEqual(state);

    const restored = reducer(removed, {
      type: "ADD_CHECK_IN",
      payload: {
        habitId: entry.habitId,
        date: entry.date,
        today,
        id: entry.id,
        createdAt: entry.createdAt,
      },
    });
    expect(restored.checkIns).toEqual([entry]);

    const archived = reducer(state, { type: "ARCHIVE_HABIT", payload: { id: "habit-1", today } });
    expect(reducer(archived, { type: "REMOVE_CHECK_IN", payload: { id: entry.id } })).toEqual(archived);
  });

  it("does not reuse an existing check-in id", () => {
    const state = stateWith([baseHabit], [
      { id: "checkin-1", habitId: "habit-1", date: "2026-12-29", createdAt: "x" },
    ]);
    const next = reducer(state, {
      type: "ADD_CHECK_IN",
      payload: { habitId: "habit-1", date: "2026-12-30", today, id: "checkin-1" },
    });
    expect(next).toEqual(state);
  });
});

describe("settings, import and theme", () => {
  it("updates language and theme inside settings", () => {
    const next = apply(
      emptyState(),
      { type: "SET_THEME", payload: { theme: "dark" } },
      { type: "SET_LANGUAGE", payload: { language: "zh" } },
    );
    expect(next.settings).toEqual({ language: "zh", theme: "dark" });
  });

  it("replaces the whole document on import", () => {
    const imported: PersistedState = {
      version: 1,
      habits: [baseHabit],
      checkIns: [{ id: "c1", habitId: "habit-1", date: "2026-12-29", createdAt: "x" }],
      settings: { language: "zh", theme: "light" },
    };
    expect(reducer(emptyState(), { type: "IMPORT_STATE", payload: imported })).toEqual(imported);
  });
});
