import { describe, expect, it } from "vitest";
import type { Habit, Schedule } from "../types";
import { getNextPeriodStart, getPeriodForDate, getPeriodsThrough } from "./periods";

function makeHabit(startDate: string, schedule: Schedule): Habit {
  return {
    id: "habit-1",
    name: "Test",
    icon: "book-open",
    color: "persimmon",
    schedule,
    startDate,
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("daily periods", () => {
  it("creates one single-day period per day from the start date through today", () => {
    const habit = makeHabit("2026-12-30", { type: "daily" });
    const periods = getPeriodsThrough(habit, "2027-01-02");
    expect(periods).toHaveLength(4);
    expect(periods.map((period) => [period.startDate, period.endDate, period.target])).toEqual([
      ["2026-12-30", "2026-12-30", 1],
      ["2026-12-31", "2026-12-31", 1],
      ["2027-01-01", "2027-01-01", 1],
      ["2027-01-02", "2027-01-02", 1],
    ]);
    expect(periods.map((period) => period.index)).toEqual([0, 1, 2, 3]);
  });

  it("returns nothing before the start date", () => {
    const habit = makeHabit("2026-12-30", { type: "daily" });
    expect(getPeriodsThrough(habit, "2026-12-29")).toEqual([]);
    expect(getPeriodForDate(habit, "2026-12-29")).toBeNull();
  });
});

describe("weekly periods (Monday–Sunday, Monday-first)", () => {
  it("keeps the first period short when created mid-week and shortens its target", () => {
    // Wednesday 2026-12-30: only Wed–Sun (5 days) are available in the first week.
    const habit = makeHabit("2026-12-30", { type: "weekly", timesPerWeek: 7 });
    const periods = getPeriodsThrough(habit, "2026-12-30");
    expect(periods).toHaveLength(1);
    expect(periods[0]).toMatchObject({
      startDate: "2026-12-30",
      endDate: "2027-01-03",
      target: 5,
      isShortFirstWeek: true,
      firstWeekAvailableDays: 5,
    });

    const nextWeek = getPeriodsThrough(habit, "2027-01-04");
    expect(nextWeek).toHaveLength(2);
    expect(nextWeek[1]).toMatchObject({
      index: 1,
      startDate: "2027-01-04",
      endDate: "2027-01-10",
      target: 7,
      isShortFirstWeek: false,
    });
  });

  it("does not shorten a first week target when the requested target already fits", () => {
    const wednesday = makeHabit("2026-12-30", { type: "weekly", timesPerWeek: 3 });
    expect(getPeriodsThrough(wednesday, "2026-12-30")[0]).toMatchObject({
      target: 3,
      isShortFirstWeek: false,
      firstWeekAvailableDays: 5,
    });

    const sunday = makeHabit("2027-01-03", { type: "weekly", timesPerWeek: 3 });
    expect(getPeriodsThrough(sunday, "2027-01-03")[0]).toMatchObject({
      startDate: "2027-01-03",
      endDate: "2027-01-03",
      target: 1,
      isShortFirstWeek: true,
      firstWeekAvailableDays: 1,
    });
  });

  it("uses full Monday–Sunday weeks after the first and includes the current week", () => {
    const habit = makeHabit("2026-12-30", { type: "weekly", timesPerWeek: 2 });
    const periods = getPeriodsThrough(habit, "2027-01-10");
    expect(periods.map((period) => [period.startDate, period.endDate, period.target])).toEqual([
      ["2026-12-30", "2027-01-03", 2],
      ["2027-01-04", "2027-01-10", 2],
    ]);
    expect(getPeriodForDate(habit, "2027-01-04")).toMatchObject({
      index: 1,
      startDate: "2027-01-04",
      endDate: "2027-01-10",
      target: 2,
    });
    expect(getPeriodForDate(habit, "2027-01-10")?.index).toBe(1);
    expect(getPeriodForDate(habit, "2027-01-11")).toMatchObject({
      index: 2,
      startDate: "2027-01-11",
      endDate: "2027-01-17",
    });
  });

  it("starts a Monday-created habit with a full first week", () => {
    const habit = makeHabit("2026-12-28", { type: "weekly", timesPerWeek: 7 });
    const [first] = getPeriodsThrough(habit, "2026-12-29");
    expect(first).toMatchObject({
      startDate: "2026-12-28",
      endDate: "2027-01-03",
      target: 7,
      isShortFirstWeek: false,
      firstWeekAvailableDays: 7,
    });
  });
});

describe("interval periods (anchored at startDate)", () => {
  it("cuts back-to-back N-day periods from the start date, regardless of check-ins", () => {
    const habit = makeHabit("2026-12-30", { type: "interval", everyDays: 3 });
    const periods = getPeriodsThrough(habit, "2027-01-05");
    expect(periods.map((period) => [period.startDate, period.endDate, period.target])).toEqual([
      ["2026-12-30", "2027-01-01", 1],
      ["2027-01-02", "2027-01-04", 1],
      ["2027-01-05", "2027-01-07", 1],
    ]);
    expect(getPeriodForDate(habit, "2027-01-01")?.index).toBe(0);
    expect(getPeriodForDate(habit, "2027-01-02")?.index).toBe(1);
    expect(getPeriodForDate(habit, "2027-01-04")?.index).toBe(1);
    expect(getPeriodForDate(habit, "2027-01-05")?.index).toBe(2);
  });

  it("handles N=2 and N=90 boundaries", () => {
    const everyTwo = makeHabit("2026-12-30", { type: "interval", everyDays: 2 });
    expect(getPeriodsThrough(everyTwo, "2027-01-03").map((period) => period.endDate)).toEqual([
      "2026-12-31",
      "2027-01-02",
      "2027-01-04",
    ]);

    const everyNinety = makeHabit("2026-01-01", { type: "interval", everyDays: 90 });
    const periods = getPeriodsThrough(everyNinety, "2026-06-01");
    expect(periods).toHaveLength(2);
    expect(periods[0]).toMatchObject({ startDate: "2026-01-01", endDate: "2026-03-31", target: 1 });
    expect(periods[1]).toMatchObject({ startDate: "2026-04-01", endDate: "2026-06-29", target: 1 });
  });

  it("crosses month and year boundaries without losing a day", () => {
    const habit = makeHabit("2026-12-30", { type: "interval", everyDays: 4 });
    const periods = getPeriodsThrough(habit, "2027-01-08");
    expect(periods.map((period) => [period.startDate, period.endDate])).toEqual([
      ["2026-12-30", "2027-01-02"],
      ["2027-01-03", "2027-01-06"],
      ["2027-01-07", "2027-01-10"],
    ]);
    expect(getPeriodsThrough(habit, "2027-01-06")).toHaveLength(2);
  });
});

describe("helper exports", () => {
  it("computes the next period start as the day after the period end", () => {
    expect(getNextPeriodStart({ endDate: "2027-01-03" })).toBe("2027-01-04");
  });
});
