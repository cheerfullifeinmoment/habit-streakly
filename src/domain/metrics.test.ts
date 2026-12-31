import { describe, expect, it } from "vitest";
import type { CheckIn, Habit, Schedule } from "../types";
import { addDays, weekdayMondayFirst } from "./dates";
import { calculateCompletionRate, calculateHabitStrength, checkInsPerDay } from "./metrics";

function makeHabit(overrides: Partial<Habit> & { startDate: string; schedule: Schedule }): Habit {
  return {
    id: "habit-1",
    name: "Test",
    icon: "book-open",
    color: "persimmon",
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function checks(dates: string[]): CheckIn[] {
  return dates.map((date, index) => ({
    id: `c-${index}`,
    habitId: "habit-1",
    date,
    createdAt: `${date}T01:00:00.000Z`,
  }));
}

function dateRange(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

describe("checkInsPerDay", () => {
  it("maps each schedule to expected check-ins per day", () => {
    expect(checkInsPerDay({ type: "daily" })).toBe(1);
    expect(checkInsPerDay({ type: "weekly", timesPerWeek: 3 })).toBeCloseTo(3 / 7);
    expect(checkInsPerDay({ type: "interval", everyDays: 4 })).toBe(0.25);
  });
});

describe("calculateHabitStrength (Loop-inspired exponential smoothing)", () => {
  it("starts near zero and rises with consistent daily check-ins", () => {
    const habit = makeHabit({ startDate: "2026-12-01", schedule: { type: "daily" } });
    const firstDay = calculateHabitStrength(habit, checks(["2026-12-01"]), "2026-12-01");
    expect(firstDay).toBeGreaterThan(0);
    expect(firstDay).toBeLessThan(10);

    const month = Array.from({ length: 30 }, (_, index) => `2026-12-${String(index + 1).padStart(2, "0")}`);
    const strength = calculateHabitStrength(habit, checks(month), "2026-12-30");
    expect(strength).toBeGreaterThan(75);
    expect(strength).toBeLessThanOrEqual(100);
  });

  it("does not penalise an unfinished today until it ends", () => {
    const habit = makeHabit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const throughYesterday = calculateHabitStrength(habit, checks(["2026-12-28", "2026-12-29"]), "2026-12-30");
    const checkedToday = calculateHabitStrength(
      habit,
      checks(["2026-12-28", "2026-12-29", "2026-12-30"]),
      "2026-12-30",
    );
    const missedYesterday = calculateHabitStrength(habit, checks(["2026-12-28"]), "2026-12-30");
    expect(throughYesterday).toBeGreaterThan(0);
    expect(checkedToday).toBeGreaterThan(throughYesterday);
    expect(missedYesterday).toBeLessThan(throughYesterday);
  });

  it("returns 0 before the habit starts", () => {
    const habit = makeHabit({ startDate: "2027-01-05", schedule: { type: "daily" } });
    expect(calculateHabitStrength(habit, [], "2026-12-30")).toBe(0);
  });

  it("needs 100 consecutive daily check-ins from zero to round to 100", () => {
    const start = "2026-09-01";
    const habit = makeHabit({ startDate: start, schedule: { type: "daily" } });
    expect(calculateHabitStrength(habit, checks(dateRange(start, 99)), addDays(start, 98))).toBe(99);
    expect(calculateHabitStrength(habit, checks(dateRange(start, 100)), addDays(start, 99))).toBe(100);
  });

  it("lets perfectly followed weekly and interval habits reach 100 too", () => {
    const start = "2026-01-05"; // Monday
    const allDays = dateRange(start, 400);
    const weekly = makeHabit({ startDate: start, schedule: { type: "weekly", timesPerWeek: 3 } });
    const weeklyCheckIns = checks(allDays.filter((date) => weekdayMondayFirst(date) < 3));
    expect(calculateHabitStrength(weekly, weeklyCheckIns, addDays(start, 399))).toBe(100);

    const interval = makeHabit({ id: "interval", startDate: start, schedule: { type: "interval", everyDays: 3 } });
    const intervalCheckIns = allDays
      .filter((_, index) => index % 3 === 0)
      .map((date, index) => ({
        id: `interval-${index}`,
        habitId: "interval",
        date,
        createdAt: `${date}T01:00:00.000Z`,
      }));
    expect(calculateHabitStrength(interval, intervalCheckIns, addDays(start, 399))).toBe(100);
  });

  it("stays frozen for archived habits and ignores a non-completed archive day", () => {
    const active = makeHabit({ startDate: "2026-12-27", schedule: { type: "daily" } });
    const archived = makeHabit({
      startDate: "2026-12-27",
      schedule: { type: "daily" },
      status: "archived",
      archivedOn: "2026-12-30",
    });
    const history = checks(["2026-12-27", "2026-12-28", "2026-12-29"]);
    const asArchived = calculateHabitStrength(archived, history, "2027-06-01");
    const asActive = calculateHabitStrength(active, history, "2026-12-30");
    expect(asArchived).toBe(asActive);
    expect(calculateHabitStrength(archived, history, "2028-01-01")).toBe(asArchived);
  });
});

describe("calculateCompletionRate", () => {
  it("uses completed ÷ judged periods and excludes the current in-progress period", () => {
    const habit = makeHabit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const perfect = calculateCompletionRate(habit, checks(["2026-12-28", "2026-12-29"]), "2026-12-30");
    expect(perfect).toEqual({ completed: 2, judged: 2, percent: 100 });

    const mixed = calculateCompletionRate(habit, checks(["2026-12-28", "2026-12-30"]), "2026-12-30");
    expect(mixed).toEqual({ completed: 2, judged: 3, percent: 67 });

    const noJudged = calculateCompletionRate(
      makeHabit({ startDate: "2026-12-30", schedule: { type: "daily" } }),
      [],
      "2026-12-30",
    );
    expect(noJudged).toEqual({ completed: 0, judged: 0, percent: null });
  });

  it("counts weekly periods and excludes archived ignored periods", () => {
    const weekly = makeHabit({ startDate: "2026-12-21", schedule: { type: "weekly", timesPerWeek: 2 } });
    const doneWeek = checks(["2026-12-21", "2026-12-22"]);
    const result = calculateCompletionRate(weekly, doneWeek, "2026-12-30");
    expect(result).toEqual({ completed: 1, judged: 1, percent: 100 });

    const archived = makeHabit({
      startDate: "2026-12-28",
      schedule: { type: "weekly", timesPerWeek: 2 },
      status: "archived",
      archivedOn: "2026-12-30",
    });
    expect(calculateCompletionRate(archived, checks(["2026-12-28"]), "2027-01-10")).toEqual({
      completed: 0,
      judged: 0,
      percent: null,
    });
  });
});
