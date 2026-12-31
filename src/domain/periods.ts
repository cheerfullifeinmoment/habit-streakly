import type { Habit, ScheduleType } from "../types";
import { addDays, diffDays, isValidDateString, sundayOfWeek } from "./dates";

export interface HabitPeriod {
  /** Zero-based chronological index, unique within a habit. */
  index: number;
  startDate: string;
  endDate: string;
  /** Number of check-ins required for this period. */
  target: number;
  type: ScheduleType;
  /**
   * True only for a weekly habit's first, shortened period when its target is
   * lower than the configured timesPerWeek (e.g. created on Wednesday).
   */
  isShortFirstWeek: boolean;
  /** For weekly first periods: how many calendar days are available. */
  firstWeekAvailableDays?: number;
}

/**
 * The period that contains `date`, or null when `date` is before the habit's
 * startDate. Independent of "today" and archival: used for validation too.
 */
export function getPeriodForDate(habit: Habit, date: string): HabitPeriod | null {
  if (!isValidDateString(date) || date < habit.startDate) return null;
  const { schedule, startDate } = habit;

  if (schedule.type === "daily") {
    return {
      index: diffDays(startDate, date),
      startDate: date,
      endDate: date,
      target: 1,
      type: "daily",
      isShortFirstWeek: false,
    };
  }

  if (schedule.type === "weekly") {
    const firstEnd = sundayOfWeek(startDate);
    const availableDays = diffDays(startDate, firstEnd) + 1;
    const firstTarget = Math.min(schedule.timesPerWeek, availableDays);
    if (date <= firstEnd) {
      return {
        index: 0,
        startDate,
        endDate: firstEnd,
        target: firstTarget,
        type: "weekly",
        isShortFirstWeek: firstTarget < schedule.timesPerWeek,
        firstWeekAvailableDays: availableDays,
      };
    }
    // Every following period is a full Monday–Sunday week.
    const weeksAfterFirst = Math.floor(diffDays(addDays(firstEnd, 1), date) / 7);
    const periodStart = addDays(addDays(firstEnd, 1), weeksAfterFirst * 7);
    return {
      index: 1 + weeksAfterFirst,
      startDate: periodStart,
      endDate: addDays(periodStart, 6),
      target: schedule.timesPerWeek,
      type: "weekly",
      isShortFirstWeek: false,
    };
  }

  // interval: anchored at startDate, every N calendar days, back to back.
  const n = schedule.everyDays;
  const periodIndex = Math.floor(diffDays(startDate, date) / n);
  const periodStart = addDays(startDate, periodIndex * n);
  return {
    index: periodIndex,
    startDate: periodStart,
    endDate: addDays(periodStart, n - 1),
    target: 1,
    type: "interval",
    isShortFirstWeek: false,
  };
}

/**
 * Every period from the habit's first period through the period containing
 * `throughDate`, inclusive. Callers pass today for active habits and the
 * archive date for archived habits.
 */
export function getPeriodsThrough(habit: Habit, throughDate: string): HabitPeriod[] {
  if (!isValidDateString(throughDate)) return [];
  if (throughDate < habit.startDate) return [];
  const periods: HabitPeriod[] = [];
  const { schedule, startDate } = habit;

  if (schedule.type === "daily") {
    const total = diffDays(startDate, throughDate);
    for (let index = 0; index <= total; index += 1) {
      const date = addDays(startDate, index);
      periods.push({ index, startDate: date, endDate: date, target: 1, type: "daily", isShortFirstWeek: false });
    }
    return periods;
  }

  if (schedule.type === "weekly") {
    const firstEnd = sundayOfWeek(startDate);
    const availableDays = diffDays(startDate, firstEnd) + 1;
    const firstTarget = Math.min(schedule.timesPerWeek, availableDays);
    periods.push({
      index: 0,
      startDate,
      endDate: firstEnd,
      target: firstTarget,
      type: "weekly",
      isShortFirstWeek: firstTarget < schedule.timesPerWeek,
      firstWeekAvailableDays: availableDays,
    });
    let periodStart = addDays(firstEnd, 1);
    let index = 1;
    while (periodStart <= throughDate) {
      const periodEnd = addDays(periodStart, 6);
      periods.push({
        index,
        startDate: periodStart,
        endDate: periodEnd,
        target: schedule.timesPerWeek,
        type: "weekly",
        isShortFirstWeek: false,
      });
      periodStart = addDays(periodEnd, 1);
      index += 1;
    }
    return periods;
  }

  const n = schedule.everyDays;
  let periodStart = startDate;
  let index = 0;
  while (periodStart <= throughDate) {
    const periodEnd = addDays(periodStart, n - 1);
    periods.push({
      index,
      startDate: periodStart,
      endDate: periodEnd,
      target: 1,
      type: "interval",
      isShortFirstWeek: false,
    });
    periodStart = addDays(periodStart, n);
    index += 1;
  }
  return periods;
}

/** The period that the habit's next check-in opportunity begins with. */
export function getNextPeriodStart(period: Pick<HabitPeriod, "endDate">): string {
  return addDays(period.endDate, 1);
}
