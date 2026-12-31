import { describe, expect, it } from "vitest";
import type { CheckIn, Habit, Schedule } from "../types";
import { addDays, mondayOfWeek } from "./dates";
import {
  canAddCheckIn,
  canEditSchedule,
  canRemoveCheckIn,
  countCharacters,
  isScheduleValid,
  normalizeHabitNotes,
  validateHabitDraft,
  validateHabitName,
  validateHabitNotes,
} from "./rules";

function makeHabit(overrides: Partial<Habit> & { schedule: Schedule; startDate: string }): Habit {
  return {
    id: "habit-1",
    name: "Reading",
    icon: "book-open",
    color: "persimmon",
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function checkIn(habitId: string, date: string, id = `${habitId}-${date}`): CheckIn {
  return { id, habitId, date, createdAt: "2026-01-01T00:00:00.000Z" };
}

describe("habit name rules", () => {
  it("requires 1–30 trimmed characters and counts code points", () => {
    expect(validateHabitName("   ")).toBe("required");
    expect(validateHabitName("")).toBe("required");
    expect(validateHabitName("Read")).toBeNull();
    expect(validateHabitName(`  ${"a".repeat(30)}  `)).toBeNull();
    expect(validateHabitName("a".repeat(31))).toBe("too-long");
    expect(countCharacters("📚".repeat(30))).toBe(30);
    expect(validateHabitName("📚".repeat(30))).toBeNull();
    expect(validateHabitName("📚".repeat(31))).toBe("too-long");
  });
});

describe("habit notes rules", () => {
  it("allows optional notes up to 500 trimmed characters", () => {
    expect(validateHabitNotes(undefined)).toBeNull();
    expect(validateHabitNotes("")).toBeNull();
    expect(validateHabitNotes("   ")).toBeNull();
    expect(validateHabitNotes("Read before bed")).toBeNull();
    expect(validateHabitNotes(`  ${"x".repeat(500)}  `)).toBeNull();
    expect(validateHabitNotes("x".repeat(501))).toBe("too-long");
    expect(normalizeHabitNotes("  line one\nline two  ")).toBe("line one\nline two");
    expect(normalizeHabitNotes("   ")).toBeUndefined();
    expect(normalizeHabitNotes(undefined)).toBeUndefined();
  });
});

describe("schedule rules", () => {
  it("accepts only the supported discriminated schedules and ranges", () => {
    expect(isScheduleValid({ type: "daily" })).toBe(true);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: 1 })).toBe(true);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: 7 })).toBe(true);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: 0 })).toBe(false);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: 8 })).toBe(false);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: 2.5 })).toBe(false);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: "3" })).toBe(false);
    expect(isScheduleValid({ type: "interval", everyDays: 2 })).toBe(true);
    expect(isScheduleValid({ type: "interval", everyDays: 90 })).toBe(true);
    expect(isScheduleValid({ type: "interval", everyDays: 1 })).toBe(false);
    expect(isScheduleValid({ type: "interval", everyDays: 91 })).toBe(false);
    expect(isScheduleValid({ type: "monthly" })).toBe(false);
    expect(isScheduleValid(null)).toBe(false);
    expect(isScheduleValid({ type: "daily", timesPerWeek: 3 })).toBe(false);
    expect(isScheduleValid({ type: "weekly", timesPerWeek: 3, everyDays: 3 })).toBe(false);
  });

  it("validates complete drafts", () => {
    expect(
      validateHabitDraft({
        name: "Read",
        icon: "book-open",
        color: "persimmon",
        schedule: { type: "weekly", timesPerWeek: 3 },
      }),
    ).toBe(true);
    expect(
      validateHabitDraft({
        name: " ",
        icon: "book-open",
        color: "persimmon",
        schedule: { type: "daily" },
      }),
    ).toBe(false);
    expect(
      validateHabitDraft({
        name: "Read",
        icon: "not-an-icon",
        color: "persimmon",
        schedule: { type: "daily" },
      }),
    ).toBe(false);
    expect(
      validateHabitDraft({
        name: "Read",
        icon: "book-open",
        color: "neon",
        schedule: { type: "daily" },
      }),
    ).toBe(false);
  });
});

describe("check-in rules", () => {
  const today = "2026-12-30";

  it("rejects future, pre-start, archived, duplicate and completed-period check-ins", () => {
    const daily = makeHabit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    expect(canAddCheckIn(daily, [], "2026-12-31", today)).toEqual({ ok: false, reason: "future-date" });
    expect(canAddCheckIn(daily, [], "2026-12-27", today)).toEqual({ ok: false, reason: "before-start" });
    expect(canAddCheckIn(daily, [], "not-a-date", today)).toEqual({ ok: false, reason: "invalid-date" });
    expect(canAddCheckIn(undefined, [], "2026-12-30", today)).toEqual({ ok: false, reason: "habit-not-found" });

    const archived = makeHabit({
      startDate: "2026-12-28",
      schedule: { type: "daily" },
      status: "archived",
      archivedOn: "2026-12-30",
    });
    expect(canAddCheckIn(archived, [], "2026-12-30", today)).toEqual({ ok: false, reason: "habit-archived" });

    const existing = [checkIn("habit-1", "2026-12-30")];
    expect(canAddCheckIn(daily, existing, "2026-12-30", today)).toEqual({
      ok: false,
      reason: "duplicate-date",
    });
  });

  it("allows backfilling an older incomplete period", () => {
    const daily = makeHabit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    expect(canAddCheckIn(daily, [], "2026-12-29", today)).toEqual({ ok: true });
  });

  it("rejects new check-ins once the period reached its target", () => {
    const weekly = makeHabit({
      startDate: "2026-12-28",
      schedule: { type: "weekly", timesPerWeek: 2 },
    });
    const twoCheckIns = [checkIn("habit-1", "2026-12-28"), checkIn("habit-1", "2026-12-29")];
    expect(canAddCheckIn(weekly, twoCheckIns, "2026-12-30", today)).toEqual({
      ok: false,
      reason: "period-complete",
    });
    // A different week is unaffected.
    expect(canAddCheckIn(weekly, twoCheckIns, "2027-01-04", "2027-01-04")).toEqual({ ok: true });
  });

  it("enforces the shortened first-week target", () => {
    // Wednesday start, weekly target 3 → first week has 5 available days,
    // so the target is 3 and the fourth check-in in that week is rejected.
    const weekly = makeHabit({
      startDate: "2026-12-30",
      schedule: { type: "weekly", timesPerWeek: 3 },
    });
    const three = ["2026-12-30", "2026-12-31", "2027-01-01"].map((date) =>
      checkIn("habit-1", date),
    );
    expect(canAddCheckIn(weekly, three, "2027-01-02", "2027-01-02")).toEqual({
      ok: false,
      reason: "period-complete",
    });
    expect(three).toHaveLength(3);
  });

  it("only checks dates within the same habit", () => {
    const daily = makeHabit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const otherHabitCheckIn = checkIn("other-habit", "2026-12-30");
    expect(canAddCheckIn(daily, [otherHabitCheckIn], "2026-12-30", today)).toEqual({ ok: true });
  });

  it("blocks removals for archived habits and missing records, allows active ones", () => {
    const active = makeHabit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const archived = makeHabit({
      startDate: "2026-12-28",
      schedule: { type: "daily" },
      status: "archived",
      archivedOn: "2026-12-30",
    });
    const entry = checkIn("habit-1", "2026-12-29");
    expect(canRemoveCheckIn([active], [entry], entry.id)).toEqual({ ok: true });
    expect(canRemoveCheckIn([archived], [entry], entry.id)).toEqual({ ok: false, reason: "habit-archived" });
    expect(canRemoveCheckIn([active], [entry], "missing")).toEqual({ ok: false, reason: "not-found" });
  });

  it("locks the period rule while any check-in exists", () => {
    const entry = checkIn("habit-1", "2026-12-30");
    expect(canEditSchedule("habit-1", [])).toBe(true);
    expect(canEditSchedule("habit-1", [entry])).toBe(false);
    expect(canEditSchedule("habit-2", [entry])).toBe(true);
  });

  it("works with weekly periods across month and year boundaries", () => {
    const monday = mondayOfWeek("2026-12-30");
    const weekly = makeHabit({
      startDate: monday,
      schedule: { type: "weekly", timesPerWeek: 3 },
    });
    const nextYear = addDays(monday, 7);
    expect(canAddCheckIn(weekly, [], nextYear, nextYear)).toEqual({ ok: true });
  });
});
