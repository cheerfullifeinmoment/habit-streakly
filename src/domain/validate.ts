import type { PersistedState } from "../types";
import { isValidDateString } from "./dates";

/**
 * Strict document contract for imports, local persistence and cloud sync.
 * The server keeps an equivalent validator in api/src/lib/validate.js.
 * Business rules that depend on the user's local "today" (future dates,
 * archived habits, completed periods) live in rules.ts / the reducer.
 */

const ICONS = new Set([
  "book-open",
  "dumbbell",
  "droplet",
  "moon",
  "pencil",
  "heart",
  "footprints",
  "salad",
  "sun",
  "coffee",
  "music",
  "code",
  "bike",
  "apple",
  "bath",
  "bed",
  "brain",
  "brush",
  "camera",
  "feather",
  "flame",
  "glass-water",
  "guitar",
  "languages",
  "leaf",
  "medal",
  "notebook",
  "palette",
  "pill",
  "plane",
  "smile",
  "sparkles",
  "timer",
  "trophy",
  "wallet",
  "activity",
  "book-heart",
]);
const COLORS = new Set([
  "persimmon",
  "ochre",
  "moss",
  "teal",
  "indigo",
  "plum",
  "rose",
  "amber",
  "pine",
  "sky",
  "violet",
  "slate",
]);
const HABIT_NOTES_MAX = 500;
const LANGUAGES = new Set(["en", "zh"]);
const THEMES = new Set(["light", "dark", "system"]);
const PALETTES = new Set(["seal", "indigo", "pine", "plum", "ochre", "slate", "rose"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function characterLength(value: string): number {
  return Array.from(value).length;
}

export function isValidSchedule(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined);
  if (value.type === "daily") return keys.every((key) => key === "type");
  if (value.type === "weekly") {
    const n = value.timesPerWeek;
    return (
      keys.every((key) => key === "type" || key === "timesPerWeek") &&
      typeof n === "number" &&
      Number.isInteger(n) &&
      n >= 1 &&
      n <= 7
    );
  }
  if (value.type === "interval") {
    const n = value.everyDays;
    return (
      keys.every((key) => key === "type" || key === "everyDays") &&
      typeof n === "number" &&
      Number.isInteger(n) &&
      n >= 2 &&
      n <= 90
    );
  }
  return false;
}

export function validateState(value: unknown): value is PersistedState {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  if (!Array.isArray(value.habits) || !Array.isArray(value.checkIns)) return false;
  if (!isRecord(value.settings)) return false;
  const { language, theme, palette } = value.settings;
  if (typeof language !== "string" || !LANGUAGES.has(language)) return false;
  if (typeof theme !== "string" || !THEMES.has(theme)) return false;
  if (palette !== undefined && (typeof palette !== "string" || !PALETTES.has(palette))) return false;

  const habitById = new Map<string, { startDate: string; archivedOn?: string }>();
  for (const habit of value.habits) {
    if (!isRecord(habit)) return false;
    if (!isNonEmptyString(habit.id) || habitById.has(habit.id)) return false;
    if (typeof habit.name !== "string") return false;
    const trimmed = habit.name.trim();
    if (characterLength(trimmed) < 1 || characterLength(trimmed) > 30) return false;
    if (habit.notes !== undefined) {
      if (typeof habit.notes !== "string") return false;
      if (characterLength(habit.notes.trim()) > HABIT_NOTES_MAX) return false;
    }
    if (typeof habit.icon !== "string" || !ICONS.has(habit.icon)) return false;
    if (typeof habit.color !== "string" || !COLORS.has(habit.color)) return false;
    if (!isValidSchedule(habit.schedule)) return false;
    if (!isValidDateString(habit.startDate)) return false;
    if (habit.status !== "active" && habit.status !== "archived") return false;
    if (!isNonEmptyString(habit.createdAt)) return false;
    if (habit.updatedAt !== undefined && typeof habit.updatedAt !== "string") return false;
    if (habit.status === "archived") {
      if (!isValidDateString(habit.archivedOn)) return false;
      if (habit.archivedOn < habit.startDate) return false;
    } else if (habit.archivedOn !== undefined) {
      return false;
    }
    habitById.set(habit.id, {
      startDate: habit.startDate,
      ...(typeof habit.archivedOn === "string" ? { archivedOn: habit.archivedOn } : {}),
    });
  }

  const checkInIds = new Set<string>();
  const seatByHabitDate = new Set<string>();
  for (const checkIn of value.checkIns) {
    if (!isRecord(checkIn)) return false;
    if (!isNonEmptyString(checkIn.id) || checkInIds.has(checkIn.id)) return false;
    if (!isNonEmptyString(checkIn.habitId)) return false;
    const habit = habitById.get(checkIn.habitId);
    if (!habit) return false;
    if (!isValidDateString(checkIn.date)) return false;
    if (!isNonEmptyString(checkIn.createdAt)) return false;
    if (checkIn.date < habit.startDate) return false;
    if (habit.archivedOn && checkIn.date > habit.archivedOn) return false;
    const seat = `${checkIn.habitId}|${checkIn.date}`;
    if (seatByHabitDate.has(seat)) return false;
    seatByHabitDate.add(seat);
    checkInIds.add(checkIn.id);
  }

  return true;
}
