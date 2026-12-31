import { evaluateHabit, type HabitEvaluation } from "../domain/evaluate";
import type { Habit, PersistedState } from "../types";

export interface TodayGroups {
  /** Active habits whose current period is not complete and that have no check-in today. */
  due: HabitEvaluation[];
  /** Active habits with a check-in today, regardless of current period completion. */
  doneToday: HabitEvaluation[];
  /** Active habits whose current period is complete but that have no check-in today. */
  completeThisPeriod: HabitEvaluation[];
  /** Active habits whose chosen start date is still in the future. */
  upcoming: HabitEvaluation[];
}

/** The three Today groups are mutually exclusive, decided in that exact order. */
export function selectTodayGroups(state: PersistedState, today: string): TodayGroups {
  const due: HabitEvaluation[] = [];
  const doneToday: HabitEvaluation[] = [];
  const completeThisPeriod: HabitEvaluation[] = [];
  const upcoming: HabitEvaluation[] = [];

  for (const habit of state.habits) {
    if (habit.status !== "active") continue;
    if (habit.startDate > today) {
      upcoming.push(evaluateHabit(habit, state.checkIns, today));
      continue;
    }
    const evaluation = evaluateHabit(habit, state.checkIns, today);
    if (evaluation.doneToday) {
      doneToday.push(evaluation);
    } else if (evaluation.currentPeriod?.complete) {
      completeThisPeriod.push(evaluation);
    } else {
      due.push(evaluation);
    }
  }

  return { due, doneToday, completeThisPeriod, upcoming };
}

export function selectHabit(state: PersistedState, habitId: string | null): Habit | null {
  if (!habitId) return null;
  return state.habits.find((habit) => habit.id === habitId) ?? null;
}

export function selectHabitEvaluation(
  state: PersistedState,
  habit: Habit,
  today: string,
): HabitEvaluation {
  return evaluateHabit(habit, state.checkIns, today);
}

export function selectArchivedHabits(state: PersistedState): Habit[] {
  return state.habits.filter((habit) => habit.status === "archived");
}

export function selectActiveHabits(state: PersistedState): Habit[] {
  return state.habits.filter((habit) => habit.status === "active");
}

export function selectAllEvaluations(state: PersistedState, today: string): HabitEvaluation[] {
  return state.habits.map((habit) => evaluateHabit(habit, state.checkIns, today));
}
