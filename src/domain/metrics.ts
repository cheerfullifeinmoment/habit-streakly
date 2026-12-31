import type { CheckIn, Habit, Schedule } from "../types";
import { addDays } from "./dates";
import { evaluateHabit } from "./evaluate";

/**
 * Expected check-in opportunities per calendar day.
 * Used as the `frequency` input of the Loop Habit Tracker strength formula.
 */
export function checkInsPerDay(schedule: Schedule): number {
  if (schedule.type === "daily") return 1;
  if (schedule.type === "weekly") return schedule.timesPerWeek / 7;
  return 1 / schedule.everyDays;
}

/**
 * Recent-weighted "habit strength" / consistency score (0–100).
 *
 * Adapted from Loop Habit Tracker's exponentially weighted score
 * (uhabits-core `Score.kt`):
 *
 *   multiplier = 0.5 ^ (sqrt(frequency) / 13)
 *   score      = previousScore * multiplier + checkmarkValue * (1 - multiplier)
 *
 * `frequency` is expected check-ins per day: daily = 1, weekly = N / 7,
 * interval = 1 / N. For non-daily schedules the completion value is a rolling
 * window ratio rather than a hard 0/1 per day (matching Loop's handling of
 * irregular schedules): weekly N uses the last 2N check-ins over 14 days,
 * interval every N days uses the last 2 check-ins over 2N days. This makes
 * perfect adherence capable of approaching 100 for every schedule.
 *
 * The current unfinished day is neutral (not penalised before it ends), and
 * so is an archive day whose period was not completed (the archive rule
 * ignores that period).
 */
export function calculateHabitStrength(
  habit: Habit,
  checkIns: readonly CheckIn[],
  today: string,
): number {
  const endDate = habit.status === "archived" && habit.archivedOn ? habit.archivedOn : today;
  if (habit.startDate > endDate) return 0;

  const checkedDates = new Set(
    checkIns.filter((checkIn) => checkIn.habitId === habit.id).map((checkIn) => checkIn.date),
  );
  const frequency = checkInsPerDay(habit.schedule);
  const multiplier = Math.pow(0.5, Math.sqrt(frequency) / 13);
  const gain = 1 - multiplier;
  const { windowDays, windowTarget } = (() => {
    if (habit.schedule.type === "daily") return { windowDays: 1, windowTarget: 1 };
    if (habit.schedule.type === "weekly") {
      if (habit.schedule.timesPerWeek === 7) return { windowDays: 1, windowTarget: 1 };
      return { windowDays: 14, windowTarget: habit.schedule.timesPerWeek * 2 };
    }
    return { windowDays: habit.schedule.everyDays * 2, windowTarget: 2 };
  })();

  let score = 0;
  let date = habit.startDate;
  while (date <= endDate) {
    const checked = checkedDates.has(date);
    const isNeutralEndDay = date === endDate && !checked;
    if (!isNeutralEndDay) {
      let rollingCount = 0;
      for (let offset = 0; offset < windowDays; offset += 1) {
        if (checkedDates.has(addDays(date, -offset))) rollingCount += 1;
      }
      const value = Math.min(1, rollingCount / windowTarget);
      score = score * multiplier + value * gain;
    }
    if (date === endDate) break;
    date = addDays(date, 1);
  }

  return Math.round(Math.max(0, Math.min(1, score)) * 100);
}

export interface CompletionRate {
  /** Completed periods that have a final or already-achieved result. */
  completed: number;
  /** Periods that were actually judged: completed + missed ended periods. */
  judged: number;
  /** 0–100, or null when no period has been judged yet. */
  percent: number | null;
}

/**
 * Transparent period-level success rate: completed ÷ judged.
 * The current in-progress period is excluded (not yet won or lost), and an
 * archived habit's ignored archive-day period is excluded as well.
 */
export function calculateCompletionRate(
  habit: Habit,
  checkIns: readonly CheckIn[],
  today: string,
): CompletionRate {
  const evaluation = evaluateHabit(habit, checkIns, today);
  let completed = 0;
  let judged = 0;
  for (const entry of evaluation.periods) {
    if (entry.status === "complete") {
      completed += 1;
      judged += 1;
    } else if (entry.status === "incomplete") {
      judged += 1;
    }
  }
  return {
    completed,
    judged,
    percent: judged === 0 ? null : Math.round((completed / judged) * 100),
  };
}
