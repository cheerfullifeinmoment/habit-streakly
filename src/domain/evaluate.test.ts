import { describe, expect, it } from "vitest";
import type { CheckIn, Habit, Schedule } from "../types";
import { evaluateHabit } from "./evaluate";

function habit(overrides: Partial<Habit> & { startDate: string; schedule: Schedule }): Habit {
  return {
    id: "habit-1",
    name: "Test habit",
    icon: "book-open",
    color: "persimmon",
    status: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function checks(habitId: string, dates: string[]): CheckIn[] {
  return dates.map((date, index) => ({
    id: `${date}-${index}`,
    habitId,
    date,
    createdAt: "2026-01-01T00:00:00.000Z",
  }));
}

describe("daily streaks", () => {
  it("keeps the existing streak while today's period is still in progress", () => {
    const h = habit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const result = evaluateHabit(h, checks("habit-1", ["2026-12-28", "2026-12-29"]), "2026-12-30");
    expect(result.currentStreak).toBe(2);
    expect(result.bestStreak).toBe(2);
    expect(result.cyclesCompleted).toBe(2);
    expect(result.currentPeriod?.status).toBe("current");
    expect(result.currentPeriod?.count).toBe(0);
    expect(result.doneToday).toBe(false);
    expect(result.totalCheckIns).toBe(2);
  });

  it("counts today immediately once checked in", () => {
    const h = habit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const result = evaluateHabit(h, checks("habit-1", ["2026-12-28", "2026-12-29", "2026-12-30"]), "2026-12-30");
    expect(result.currentStreak).toBe(3);
    expect(result.bestStreak).toBe(3);
    expect(result.cyclesCompleted).toBe(3);
    expect(result.currentPeriod?.complete).toBe(true);
    expect(result.currentPeriod?.status).toBe("complete");
    expect(result.doneToday).toBe(true);
    expect(result.todayCheckIn?.date).toBe("2026-12-30");
  });

  it("breaks the streak on a missed ended period, but keeps the historical best", () => {
    const h = habit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const result = evaluateHabit(h, checks("habit-1", ["2026-12-28", "2026-12-29"]), "2026-12-31");
    expect(result.periods.map((entry) => entry.status)).toEqual(["complete", "complete", "incomplete", "current"]);
    expect(result.currentStreak).toBe(0);
    expect(result.bestStreak).toBe(2);
    expect(result.cyclesCompleted).toBe(2);
  });

  it("goes to zero once the day ends without a check-in", () => {
    const h = habit({ startDate: "2026-12-29", schedule: { type: "daily" } });
    const result = evaluateHabit(h, checks("habit-1", ["2026-12-29"]), "2026-12-31");
    expect(result.currentStreak).toBe(0);
    expect(result.bestStreak).toBe(1);
    expect(result.cyclesCompleted).toBe(1);
    expect(result.currentPeriod?.status).toBe("current");
  });

  it("recalculates immediately when a past check-in is removed or added", () => {
    const h = habit({ startDate: "2026-12-28", schedule: { type: "daily" } });
    const today = "2026-12-30";
    const withRemoval = evaluateHabit(h, checks("habit-1", ["2026-12-28", "2026-12-30"]), today);
    expect(withRemoval.periods.map((entry) => entry.status)).toEqual(["complete", "incomplete", "complete"]);
    expect(withRemoval.currentStreak).toBe(1);
    expect(withRemoval.cyclesCompleted).toBe(2);

    const restored = evaluateHabit(h, checks("habit-1", ["2026-12-28", "2026-12-29", "2026-12-30"]), today);
    expect(restored.currentStreak).toBe(3);
    expect(restored.cyclesCompleted).toBe(3);
  });
});

describe("weekly streaks", () => {
  // Week 1: 2026-12-21..2026-12-27, week 2: 2026-12-28..2027-01-03.
  const h = habit({ startDate: "2026-12-21", schedule: { type: "weekly", timesPerWeek: 3 } });

  it("keeps last week's streak while this week is still 1/3", () => {
    const checkIns = checks("habit-1", ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-29"]);
    const result = evaluateHabit(h, checkIns, "2026-12-30");
    expect(result.currentStreak).toBe(1);
    expect(result.bestStreak).toBe(1);
    expect(result.cyclesCompleted).toBe(1);
    expect(result.currentPeriod?.count).toBe(1);
    expect(result.currentPeriod?.status).toBe("current");
    expect(result.doneToday).toBe(false);
  });

  it("counts the current week as soon as it reaches 3/3", () => {
    const checkIns = checks("habit-1", [
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
    ]);
    const result = evaluateHabit(h, checkIns, "2026-12-30");
    expect(result.currentStreak).toBe(2);
    expect(result.bestStreak).toBe(2);
    expect(result.cyclesCompleted).toBe(2);
    expect(result.currentPeriod?.complete).toBe(true);
    expect(result.doneToday).toBe(true);
  });

  it("resets only after the week actually ends short", () => {
    const checkIns = checks("habit-1", ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-29"]);
    const monday = "2027-01-04";
    const result = evaluateHabit(h, checkIns, monday);
    expect(result.periods.map((entry) => entry.status)).toEqual(["complete", "incomplete", "current"]);
    expect(result.currentStreak).toBe(0);
    expect(result.bestStreak).toBe(1);
    expect(result.cyclesCompleted).toBe(1);
  });

  it("uses the shortened first-week target for completion and extra check-ins are ignored", () => {
    const midweek = habit({ startDate: "2026-12-30", schedule: { type: "weekly", timesPerWeek: 7 } });
    const checkIns = checks("habit-1", [
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    const result = evaluateHabit(midweek, checkIns, "2027-01-03");
    expect(result.periods[0]).toMatchObject({ count: 5, complete: true, status: "complete" });
    expect(result.currentStreak).toBe(1);
    expect(result.cyclesCompleted).toBe(1);
  });
});

describe("interval streaks", () => {
  const h = habit({ startDate: "2026-12-30", schedule: { type: "interval", everyDays: 3 } });

  it("counts complete cycles and breaks only when an ended cycle was missed", () => {
    const checkIns = checks("habit-1", ["2026-12-31"]);
    const duringSecond = evaluateHabit(h, checkIns, "2027-01-03");
    expect(duringSecond.periods.map((entry) => entry.status)).toEqual(["complete", "current"]);
    expect(duringSecond.currentStreak).toBe(1);
    expect(duringSecond.currentPeriod?.period).toMatchObject({
      startDate: "2027-01-02",
      endDate: "2027-01-04",
    });

    const afterSecondMissed = evaluateHabit(h, checkIns, "2027-01-05");
    expect(afterSecondMissed.periods.map((entry) => entry.status)).toEqual([
      "complete",
      "incomplete",
      "current",
    ]);
    expect(afterSecondMissed.currentStreak).toBe(0);
    expect(afterSecondMissed.bestStreak).toBe(1);
    expect(afterSecondMissed.cyclesCompleted).toBe(1);
  });

  it("counts the current cycle immediately when checked in", () => {
    const checkIns = checks("habit-1", ["2026-12-31", "2027-01-04", "2027-01-06"]);
    const result = evaluateHabit(h, checkIns, "2027-01-06");
    expect(result.currentStreak).toBe(3);
    expect(result.bestStreak).toBe(3);
    expect(result.cyclesCompleted).toBe(3);
    expect(result.doneToday).toBe(true);
  });

  it("only counts check-ins inside their period, even if records are out of order", () => {
    const unordered = checks("habit-1", ["2027-01-04", "2026-12-31"]);
    const result = evaluateHabit(h, unordered, "2027-01-04");
    expect(result.periods.map((entry) => entry.count)).toEqual([1, 1]);
    expect(result.totalCheckIns).toBe(2);
  });
});

describe("archived habits", () => {
  const base = habit({ startDate: "2026-12-27", schedule: { type: "daily" } });

  it("ignores the period containing the archive day when it was not completed", () => {
    const archived: Habit = { ...base, status: "archived", archivedOn: "2026-12-30" };
    const result = evaluateHabit(archived, checks("habit-1", ["2026-12-27", "2026-12-28", "2026-12-29"]), "2027-02-01");
    expect(result.periods.map((entry) => entry.status)).toEqual(["complete", "complete", "complete", "ignored"]);
    expect(result.currentPeriod).toBeNull();
    expect(result.currentStreak).toBe(3);
    expect(result.bestStreak).toBe(3);
    expect(result.cyclesCompleted).toBe(3);
  });

  it("counts the archived-on period if it was already complete", () => {
    const archived: Habit = { ...base, status: "archived", archivedOn: "2026-12-30" };
    const result = evaluateHabit(
      archived,
      checks("habit-1", ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"]),
      "2027-02-01",
    );
    expect(result.periods.map((entry) => entry.status)).toEqual(["complete", "complete", "complete", "complete"]);
    expect(result.currentStreak).toBe(4);
    expect(result.bestStreak).toBe(4);
    expect(result.cyclesCompleted).toBe(4);
    expect(result.doneToday).toBe(false);
  });

  it("still judges periods that ended before the archive day", () => {
    const archived: Habit = { ...base, status: "archived", archivedOn: "2026-12-31" };
    const result = evaluateHabit(archived, checks("habit-1", ["2026-12-27", "2026-12-28", "2026-12-29"]), "2027-02-01");
    expect(result.periods.map((entry) => entry.status)).toEqual([
      "complete",
      "complete",
      "complete",
      "incomplete",
      "ignored",
    ]);
    expect(result.currentStreak).toBe(0);
    expect(result.bestStreak).toBe(3);
    expect(result.cyclesCompleted).toBe(3);
  });

  it("ignores an incomplete weekly period containing the archive day", () => {
    const weekly = habit({ startDate: "2026-12-28", schedule: { type: "weekly", timesPerWeek: 3 } });
    const archived: Habit = { ...weekly, status: "archived", archivedOn: "2026-12-30" };
    const result = evaluateHabit(archived, checks("habit-1", ["2026-12-28", "2026-12-29"]), "2027-01-10");
    expect(result.periods).toHaveLength(1);
    expect(result.periods[0].status).toBe("ignored");
    expect(result.currentStreak).toBe(0);
    expect(result.bestStreak).toBe(0);
    expect(result.cyclesCompleted).toBe(0);
  });

  it("freezes archived calculations regardless of the passing today", () => {
    const archived: Habit = { ...base, status: "archived", archivedOn: "2026-12-30" };
    const checkIns = checks("habit-1", ["2026-12-27", "2026-12-28", "2026-12-29"]);
    const first = evaluateHabit(archived, checkIns, "2026-12-31");
    const later = evaluateHabit(archived, checkIns, "2028-06-01");
    expect(later.currentStreak).toBe(first.currentStreak);
    expect(later.bestStreak).toBe(first.bestStreak);
    expect(later.cyclesCompleted).toBe(first.cyclesCompleted);
    expect(later.periods.map((entry) => entry.period.endDate)).toEqual(
      first.periods.map((entry) => entry.period.endDate),
    );
  });
});

describe("best streak", () => {
  it("finds the longest run across multiple separate runs", () => {
    const h = habit({ startDate: "2026-12-01", schedule: { type: "daily" } });
    const result = evaluateHabit(
      h,
      checks("habit-1", ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"]),
      "2026-12-08",
    );
    expect(result.bestStreak).toBe(3);
    expect(result.cyclesCompleted).toBe(5);
    expect(result.currentStreak).toBe(0);
  });
});
