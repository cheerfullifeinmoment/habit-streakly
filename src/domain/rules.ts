import type { CheckIn, Habit, Schedule } from "../types";
import { isHabitColor, isHabitIcon } from "../utils/habitRegistry";
import { isValidDateString } from "./dates";
import { getPeriodForDate, type HabitPeriod } from "./periods";

export const HABIT_NAME_MAX = 30;
export const HABIT_NOTES_MAX = 500;
export const WEEKLY_MIN = 1;
export const WEEKLY_MAX = 7;
export const INTERVAL_MIN = 2;
export const INTERVAL_MAX = 90;

/** Count user-perceived characters (Unicode code points), not UTF-16 units. */
export function countCharacters(value: string): number {
  return Array.from(value).length;
}

export function normalizeHabitName(name: string): string {
  return name.trim();
}

export type HabitNameError = "required" | "too-long";

export function validateHabitName(name: string): HabitNameError | null {
  const trimmed = normalizeHabitName(name);
  if (!trimmed) return "required";
  if (countCharacters(trimmed) > HABIT_NAME_MAX) return "too-long";
  return null;
}

export function normalizeHabitNotes(notes: string | undefined): string | undefined {
  if (notes === undefined) return undefined;
  const trimmed = notes.trim();
  return trimmed ? trimmed : undefined;
}

export type HabitNotesError = "too-long";

export function validateHabitNotes(notes: string | undefined): HabitNotesError | null {
  if (notes === undefined) return null;
  if (countCharacters(notes.trim()) > HABIT_NOTES_MAX) return "too-long";
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isScheduleValid(value: unknown): value is Schedule {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined);
  if (value.type === "daily") return keys.every((key) => key === "type");
  if (value.type === "weekly") {
    const n = value.timesPerWeek;
    return (
      keys.every((key) => key === "type" || key === "timesPerWeek") &&
      typeof n === "number" &&
      Number.isInteger(n) &&
      n >= WEEKLY_MIN &&
      n <= WEEKLY_MAX
    );
  }
  if (value.type === "interval") {
    const n = value.everyDays;
    return (
      keys.every((key) => key === "type" || key === "everyDays") &&
      typeof n === "number" &&
      Number.isInteger(n) &&
      n >= INTERVAL_MIN &&
      n <= INTERVAL_MAX
    );
  }
  return false;
}

export function cloneSchedule(schedule: Schedule): Schedule {
  return schedule.type === "daily"
    ? { type: "daily" }
    : schedule.type === "weekly"
      ? { type: "weekly", timesPerWeek: schedule.timesPerWeek }
      : { type: "interval", everyDays: schedule.everyDays };
}

export function schedulesEqual(a: Schedule, b: Schedule): boolean {
  if (a.type !== b.type) return false;
  if (a.type === "weekly" && b.type === "weekly") return a.timesPerWeek === b.timesPerWeek;
  if (a.type === "interval" && b.type === "interval") return a.everyDays === b.everyDays;
  return true;
}

export function validateHabitDraft(draft: {
  name: string;
  icon: unknown;
  color: unknown;
  schedule: unknown;
}): boolean {
  return (
    validateHabitName(draft.name) === null &&
    isHabitIcon(draft.icon) &&
    isHabitColor(draft.color) &&
    isScheduleValid(draft.schedule)
  );
}

export function canEditSchedule(habitId: string, checkIns: readonly CheckIn[]): boolean {
  return !checkIns.some((checkIn) => checkIn.habitId === habitId);
}

export function getCheckInForDate(
  habitId: string,
  date: string,
  checkIns: readonly CheckIn[],
): CheckIn | undefined {
  return checkIns.find((checkIn) => checkIn.habitId === habitId && checkIn.date === date);
}

export function countPeriodCheckIns(habitId: string, period: HabitPeriod, checkIns: readonly CheckIn[]): number {
  let count = 0;
  for (const checkIn of checkIns) {
    if (checkIn.habitId !== habitId) continue;
    if (checkIn.date >= period.startDate && checkIn.date <= period.endDate) count += 1;
  }
  return count;
}

export type CheckInError =
  | "invalid-date"
  | "habit-not-found"
  | "habit-archived"
  | "future-date"
  | "before-start"
  | "duplicate-date"
  | "period-complete";

export type CheckInCheck = { ok: true } | { ok: false; reason: CheckInError };

/**
 * Business rules for adding a check-in at a specific local calendar date.
 * Mirrors the front-end validation contract described in design.md §5.1.
 */
export function canAddCheckIn(
  habit: Habit | undefined,
  checkIns: readonly CheckIn[],
  date: string,
  today: string,
): CheckInCheck {
  if (!habit) return { ok: false, reason: "habit-not-found" };
  if (!isValidDateString(date)) return { ok: false, reason: "invalid-date" };
  if (habit.status === "archived") return { ok: false, reason: "habit-archived" };
  if (date > today) return { ok: false, reason: "future-date" };
  if (date < habit.startDate) return { ok: false, reason: "before-start" };
  if (getCheckInForDate(habit.id, date, checkIns)) return { ok: false, reason: "duplicate-date" };
  const period = getPeriodForDate(habit, date);
  if (!period) return { ok: false, reason: "before-start" };
  if (countPeriodCheckIns(habit.id, period, checkIns) >= period.target) {
    return { ok: false, reason: "period-complete" };
  }
  return { ok: true };
}

export type RemoveCheckInError = "not-found" | "habit-archived" | "habit-not-found";

export type RemoveCheckInCheck = { ok: true } | { ok: false; reason: RemoveCheckInError };

export function canRemoveCheckIn(
  habits: readonly Habit[],
  checkIns: readonly CheckIn[],
  checkInId: string,
): RemoveCheckInCheck {
  const checkIn = checkIns.find((entry) => entry.id === checkInId);
  if (!checkIn) return { ok: false, reason: "not-found" };
  const habit = habits.find((entry) => entry.id === checkIn.habitId);
  if (!habit) return { ok: false, reason: "habit-not-found" };
  if (habit.status === "archived") return { ok: false, reason: "habit-archived" };
  return { ok: true };
}
