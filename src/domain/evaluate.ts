import type { CheckIn, Habit } from "../types";
import { getPeriodsThrough, type HabitPeriod } from "./periods";

export type PeriodStatus = "complete" | "incomplete" | "current" | "ignored";

export interface PeriodEvaluation {
  period: HabitPeriod;
  checkIns: CheckIn[];
  count: number;
  complete: boolean;
  /**
   * complete   → counted in streaks and totals
   * incomplete → ended without reaching target; breaks streak
   * current    → active habit's current period, not yet at target; neutral
   * ignored    → archived-on period that missed target; neutral, not a failure
   */
  status: PeriodStatus;
  /** The period still contains today and belongs to an active habit. */
  isCurrent: boolean;
}

export interface HabitEvaluation {
  habit: Habit;
  periods: PeriodEvaluation[];
  /** For active habits, the period containing today (even when already complete). */
  currentPeriod: PeriodEvaluation | null;
  doneToday: boolean;
  todayCheckIn: CheckIn | null;
  currentStreak: number;
  bestStreak: number;
  cyclesCompleted: number;
  totalCheckIns: number;
}

function decideStatus(
  habit: Habit,
  period: HabitPeriod,
  complete: boolean,
  today: string,
): { status: PeriodStatus; isCurrent: boolean } {
  if (habit.status === "archived") {
    const archivedOn = habit.archivedOn ?? habit.startDate;
    if (period.endDate < archivedOn) {
      return { status: complete ? "complete" : "incomplete", isCurrent: false };
    }
    // The period containing the archive day counts only when it was completed;
    // otherwise it is ignored rather than treated as a failure.
    if (period.startDate <= archivedOn && archivedOn <= period.endDate) {
      return { status: complete ? "complete" : "ignored", isCurrent: false };
    }
    // Defensive: periods after the archive date are never generated.
    return { status: "ignored", isCurrent: false };
  }

  const isCurrent = period.startDate <= today && today <= period.endDate;
  if (isCurrent) {
    return { status: complete ? "complete" : "current", isCurrent: true };
  }
  return { status: complete ? "complete" : "incomplete", isCurrent: false };
}

export function evaluateHabit(habit: Habit, allCheckIns: readonly CheckIn[], today: string): HabitEvaluation {
  const throughDate = habit.status === "archived" && habit.archivedOn ? habit.archivedOn : today;
  const basePeriods = getPeriodsThrough(habit, throughDate);
  const habitCheckIns = allCheckIns
    .filter((checkIn) => checkIn.habitId === habit.id)
    .slice()
    .sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));

  const periods: PeriodEvaluation[] = basePeriods.map((period) => {
    const periodCheckIns = habitCheckIns.filter(
      (checkIn) => checkIn.date >= period.startDate && checkIn.date <= period.endDate,
    );
    const count = periodCheckIns.length;
    const complete = count >= period.target;
    const { status, isCurrent } = decideStatus(habit, period, complete, today);
    return { period, checkIns: periodCheckIns, count, complete, status, isCurrent };
  });

  const currentPeriod = habit.status === "active" ? (periods.find((entry) => entry.isCurrent) ?? null) : null;

  const bestStreak = (() => {
    let best = 0;
    let run = 0;
    for (const entry of periods) {
      if (entry.status === "complete") {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    return best;
  })();

  const currentStreak = (() => {
    let index = periods.length - 1;
    if (index < 0) return 0;
    // A period still in progress is neutral: look at the period before it.
    if (periods[index].status === "current" || periods[index].status === "ignored") index -= 1;
    let streak = 0;
    while (index >= 0 && periods[index].status === "complete") {
      streak += 1;
      index -= 1;
    }
    return streak;
  })();

  const cyclesCompleted = periods.reduce((sum, entry) => sum + (entry.status === "complete" ? 1 : 0), 0);
  const totalCheckIns = periods.reduce((sum, entry) => sum + entry.count, 0);
  const todayCheckIn = habitCheckIns.find((checkIn) => checkIn.date === today) ?? null;

  return {
    habit,
    periods,
    currentPeriod,
    doneToday: habit.status === "active" && todayCheckIn !== null,
    todayCheckIn,
    currentStreak,
    bestStreak,
    cyclesCompleted,
    totalCheckIns,
  };
}
