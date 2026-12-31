import { isValidDateString } from "../domain/dates";
import {
  canAddCheckIn,
  canEditSchedule,
  canRemoveCheckIn,
  cloneSchedule,
  isScheduleValid,
  normalizeHabitName,
  normalizeHabitNotes,
  validateHabitName,
  validateHabitDraft,
  validateHabitNotes,
} from "../domain/rules";
import type {
  CheckIn,
  Habit,
  HabitDraft,
  HabitPatch,
  Language,
  PersistedState,
  Theme,
  ThemePalette,
} from "../types";
import { isHabitColor, isHabitIcon } from "../utils/habitRegistry";
import { createId } from "../utils/ids";

export type HabitAction =
  | { type: "ADD_HABIT"; payload: HabitDraft & { today: string } }
  | { type: "UPDATE_HABIT"; payload: { id: string; patch: HabitPatch } }
  | { type: "ARCHIVE_HABIT"; payload: { id: string; today: string } }
  | { type: "DELETE_HABIT"; payload: { id: string } }
  | {
      type: "ADD_CHECK_IN";
      payload: { habitId: string; date: string; today: string; id?: string; createdAt?: string };
    }
  | { type: "REMOVE_CHECK_IN"; payload: { id: string } }
  | { type: "IMPORT_STATE"; payload: PersistedState }
  | { type: "SET_THEME"; payload: { theme: Theme } }
  | { type: "SET_PALETTE"; payload: { palette: ThemePalette } }
  | { type: "SET_LANGUAGE"; payload: { language: Language } };

function nowIso(): string {
  return new Date().toISOString();
}

export function reducer(state: PersistedState, action: HabitAction): PersistedState {
  switch (action.type) {
    case "ADD_HABIT": {
      const { name, notes, icon, color, schedule, today, startDate } = action.payload;
      if (!isValidDateString(today)) return state;
      const effectiveStartDate = startDate ?? today;
      // New habits can start today or on a future local day, never in the past.
      if (!isValidDateString(effectiveStartDate) || effectiveStartDate < today) return state;
      if (!validateHabitDraft({ name, icon, color, schedule })) return state;
      if (validateHabitNotes(notes) !== null) return state;
      const normalizedNotes = normalizeHabitNotes(notes);
      const habit: Habit = {
        id: createId(),
        name: normalizeHabitName(name),
        ...(normalizedNotes ? { notes: normalizedNotes } : {}),
        icon,
        color,
        schedule: cloneSchedule(schedule),
        startDate: effectiveStartDate,
        status: "active",
        createdAt: nowIso(),
      };
      // New habits are appended so they land at the end of today's pending group.
      return { ...state, habits: [...state.habits, habit] };
    }

    case "UPDATE_HABIT": {
      const { id, patch } = action.payload;
      const exists = state.habits.some((habit) => habit.id === id);
      if (!exists) return state;

      if (patch.name !== undefined && validateHabitName(patch.name) !== null) return state;
      if (patch.notes !== undefined && validateHabitNotes(patch.notes) !== null) return state;
      if (patch.startDate !== undefined) {
        if (!isValidDateString(patch.startDate)) return state;
        const earliestCheckIn = state.checkIns
          .filter((checkIn) => checkIn.habitId === id)
          .reduce<string | null>(
            (earliest, checkIn) => (earliest === null || checkIn.date < earliest ? checkIn.date : earliest),
            null,
          );
        // Existing check-ins must stay on or after the new start date.
        if (earliestCheckIn !== null && patch.startDate > earliestCheckIn) return state;
      }
      if (patch.icon !== undefined && !isHabitIcon(patch.icon)) return state;
      if (patch.color !== undefined && !isHabitColor(patch.color)) return state;
      if (patch.schedule !== undefined && !isScheduleValid(patch.schedule)) return state;

      return {
        ...state,
        habits: state.habits.map((habit) => {
          if (habit.id !== id) return habit;
          const updated: Habit = { ...habit };
          if (patch.name !== undefined) updated.name = normalizeHabitName(patch.name);
          if (patch.notes !== undefined) {
            const normalizedNotes = normalizeHabitNotes(patch.notes);
            if (normalizedNotes) updated.notes = normalizedNotes;
            else delete updated.notes;
          }
          if (patch.startDate !== undefined) updated.startDate = patch.startDate;
          if (patch.icon !== undefined) updated.icon = patch.icon;
          if (patch.color !== undefined) updated.color = patch.color;
          // Period rules are locked while any check-in exists.
          if (patch.schedule !== undefined && canEditSchedule(id, state.checkIns)) {
            updated.schedule = cloneSchedule(patch.schedule);
          }
          return updated;
        }),
      };
    }

    case "ARCHIVE_HABIT": {
      const { id, today } = action.payload;
      const habit = state.habits.find((entry) => entry.id === id);
      if (!habit || habit.status === "archived") return state;
      if (!isValidDateString(today) || today < habit.startDate) return state;
      return {
        ...state,
        habits: state.habits.map((entry) =>
          entry.id === id ? { ...entry, status: "archived", archivedOn: today } : entry,
        ),
      };
    }

    case "DELETE_HABIT": {
      const { id } = action.payload;
      if (!state.habits.some((habit) => habit.id === id)) return state;
      return {
        ...state,
        habits: state.habits.filter((habit) => habit.id !== id),
        checkIns: state.checkIns.filter((checkIn) => checkIn.habitId !== id),
      };
    }

    case "ADD_CHECK_IN": {
      const { habitId, date, today, id, createdAt } = action.payload;
      if (!isValidDateString(today)) return state;
      const habit = state.habits.find((entry) => entry.id === habitId);
      const check = canAddCheckIn(habit, state.checkIns, date, today);
      if (!check.ok) return state;
      const checkInId = id ?? createId();
      if (state.checkIns.some((entry) => entry.id === checkInId)) return state;
      const checkIn: CheckIn = {
        id: checkInId,
        habitId,
        date,
        createdAt: createdAt ?? nowIso(),
      };
      return { ...state, checkIns: [...state.checkIns, checkIn] };
    }

    case "REMOVE_CHECK_IN": {
      const check = canRemoveCheckIn(state.habits, state.checkIns, action.payload.id);
      if (!check.ok) return state;
      return { ...state, checkIns: state.checkIns.filter((checkIn) => checkIn.id !== action.payload.id) };
    }

    case "IMPORT_STATE":
      return action.payload;

    case "SET_THEME":
      return { ...state, settings: { ...state.settings, theme: action.payload.theme } };

    case "SET_PALETTE":
      return { ...state, settings: { ...state.settings, palette: action.payload.palette } };

    case "SET_LANGUAGE":
      return { ...state, settings: { ...state.settings, language: action.payload.language } };

    default:
      return state;
  }
}
