import { describe, expect, it } from "vitest";
import type { Habit, PersistedState } from "../types";
import { selectTodayGroups } from "./selectors";

const today = "2026-12-30";

function habit(id: string, startDate: string): Habit {
  return {
    id,
    name: id,
    icon: "book-open",
    color: "persimmon",
    schedule: { type: "daily" },
    startDate,
    status: "active",
    createdAt: `${startDate}T01:00:00.000Z`,
  };
}

function state(habits: Habit[]): PersistedState {
  return {
    version: 1,
    habits,
    checkIns: [],
    settings: { language: "en", theme: "system" },
  };
}

describe("selectTodayGroups", () => {
  it("keeps future-start active habits in Upcoming instead of Due", () => {
    const groups = selectTodayGroups(
      state([habit("started", "2026-12-30"), habit("future", "2027-01-02")]),
      today,
    );
    expect(groups.due.map((entry) => entry.habit.id)).toEqual(["started"]);
    expect(groups.upcoming.map((entry) => entry.habit.id)).toEqual(["future"]);
    expect(groups.doneToday).toEqual([]);
    expect(groups.completeThisPeriod).toEqual([]);
    expect(groups.upcoming[0].periods).toEqual([]);
  });

  it("excludes archived habits from all Today groups", () => {
    const archived: Habit = { ...habit("archived", "2026-12-29"), status: "archived", archivedOn: "2026-12-30" };
    const groups = selectTodayGroups(state([archived, habit("future", "2027-01-02")]), today);
    expect(groups.due).toEqual([]);
    expect(groups.upcoming.map((entry) => entry.habit.id)).toEqual(["future"]);
  });
});
