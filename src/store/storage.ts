import { isValidDateString } from "../domain/dates";
import { isValidSchedule, validateState } from "../domain/validate";
import { isThemePalette } from "../constants/themePalettes";
import { detectLanguage } from "../i18n/detectLanguage";
import type {
  CheckIn,
  Habit,
  HabitColor,
  HabitIcon,
  Language,
  PersistedState,
  Schedule,
  Theme,
  ThemePalette,
} from "../types";
import { isHabitColor, isHabitIcon } from "../utils/habitRegistry";

export const STORAGE_KEY = "habit-streakly:state";

export function createEmptyState(language: Language = detectLanguage()): PersistedState {
  return {
    version: 1,
    habits: [],
    checkIns: [],
    settings: { language, theme: "system" },
  };
}

export const EMPTY_STATE: PersistedState = createEmptyState();

export type ImportResult =
  | { ok: true; state: PersistedState }
  | { ok: false; reason: "invalid" | "version" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeLanguage(value: unknown, fallback: Language): Language {
  return value === "en" || value === "zh" ? value : fallback;
}

function normalizeTheme(value: unknown): Theme {
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

function normalizePalette(value: unknown): ThemePalette | undefined {
  return isThemePalette(value) ? value : undefined;
}

function normalizeSchedule(value: unknown): Schedule | null {
  if (!isValidSchedule(value) || !isRecord(value)) return null;
  if (value.type === "daily") return { type: "daily" };
  if (value.type === "weekly") return { type: "weekly", timesPerWeek: value.timesPerWeek as number };
  return { type: "interval", everyDays: value.everyDays as number };
}

function normalizeHabit(raw: unknown): Habit | null {
  if (!isRecord(raw)) return null;
  const { id, name, icon, color, schedule, startDate, status, createdAt } = raw;
  if (typeof id !== "string" || !id) return null;
  if (typeof name !== "string") return null;
  const trimmed = name.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > 30) return null;
  if (!isHabitIcon(icon) || !isHabitColor(color)) return null;
  const normalizedSchedule = normalizeSchedule(schedule);
  if (!normalizedSchedule) return null;
  if (!isValidDateString(startDate)) return null;
  if (status !== "active" && status !== "archived") return null;
  if (typeof createdAt !== "string" || !createdAt) return null;
  const notes =
    typeof raw.notes === "string" && Array.from(raw.notes.trim()).length > 0 && Array.from(raw.notes.trim()).length <= 500
      ? raw.notes.trim()
      : undefined;
  if (status === "archived") {
    if (!isValidDateString(raw.archivedOn) || raw.archivedOn < startDate) return null;
    return {
      id,
      name: trimmed,
      ...(notes ? { notes } : {}),
      icon: icon as HabitIcon,
      color: color as HabitColor,
      schedule: normalizedSchedule,
      startDate,
      status,
      archivedOn: raw.archivedOn,
      createdAt,
    };
  }
  if (raw.archivedOn !== undefined) return null;
  return {
    id,
    name: trimmed,
    ...(notes ? { notes } : {}),
    icon: icon as HabitIcon,
    color: color as HabitColor,
    schedule: normalizedSchedule,
    startDate,
    status,
    createdAt,
  };
}

function normalizeCheckIn(raw: unknown, habits: Map<string, Habit>): CheckIn | null {
  if (!isRecord(raw)) return null;
  const { id, habitId, date, createdAt } = raw;
  if (typeof id !== "string" || !id) return null;
  if (typeof habitId !== "string" || !habitId) return null;
  const habit = habits.get(habitId);
  if (!habit) return null;
  if (!isValidDateString(date)) return null;
  if (date < habit.startDate) return null;
  if (habit.archivedOn && date > habit.archivedOn) return null;
  if (typeof createdAt !== "string" || !createdAt) return null;
  return { id, habitId, date, createdAt };
}

/**
 * Lenient converter used when loading local state. Invalid individual records
 * are dropped instead of discarding the whole document. Version 1 is the only
 * current version; future versions can extend this switch with migrations.
 */
export function migrate(raw: unknown, fallbackLanguage: Language = detectLanguage()): PersistedState {
  if (!isRecord(raw)) return createEmptyState(fallbackLanguage);
  if (raw.version !== 1) return createEmptyState(fallbackLanguage);

  if (validateState(raw)) {
    return {
      version: 1,
      habits: raw.habits.map((habit) => ({ ...habit, schedule: { ...habit.schedule } })),
      checkIns: raw.checkIns.map((checkIn) => ({ ...checkIn })),
      settings: {
        language: raw.settings.language,
        theme: raw.settings.theme,
        ...(raw.settings.palette !== undefined ? { palette: raw.settings.palette } : {}),
      },
    };
  }

  const habits: Habit[] = [];
  const habitMap = new Map<string, Habit>();
  if (Array.isArray(raw.habits)) {
    for (const entry of raw.habits) {
      const habit = normalizeHabit(entry);
      if (!habit || habitMap.has(habit.id)) continue;
      habitMap.set(habit.id, habit);
      habits.push(habit);
    }
  }

  const checkIns: CheckIn[] = [];
  const checkInIds = new Set<string>();
  const seats = new Set<string>();
  if (Array.isArray(raw.checkIns)) {
    for (const entry of raw.checkIns) {
      const checkIn = normalizeCheckIn(entry, habitMap);
      if (!checkIn || checkInIds.has(checkIn.id)) continue;
      const seat = `${checkIn.habitId}|${checkIn.date}`;
      if (seats.has(seat)) continue;
      checkInIds.add(checkIn.id);
      seats.add(seat);
      checkIns.push(checkIn);
    }
  }

  const settingsRaw = isRecord(raw.settings) ? raw.settings : {};
  const palette = normalizePalette(settingsRaw.palette);
  return {
    version: 1,
    habits,
    checkIns,
    settings: {
      language: normalizeLanguage(settingsRaw.language, fallbackLanguage),
      theme: normalizeTheme(settingsRaw.theme),
      ...(palette ? { palette } : {}),
    },
  };
}

/**
 * Strict parser for backup files. Version 1 must fully satisfy the document
 * schema; other explicit versions return a distinct "version" error so the UI
 * can tell the user the file is incompatible instead of silently overwriting.
 */
export function parseImport(raw: unknown): ImportResult {
  if (!isRecord(raw)) return { ok: false, reason: "invalid" };
  if (raw.version !== undefined && raw.version !== 1) return { ok: false, reason: "version" };
  if (raw.version !== 1) return { ok: false, reason: "invalid" };
  if (!validateState(raw)) return { ok: false, reason: "invalid" };
  return {
    ok: true,
    state: {
      version: 1,
      habits: raw.habits.map((habit) => ({
        ...(() => {
          const next: Habit = {
            ...habit,
            name: habit.name.trim(),
            schedule: { ...habit.schedule } as Schedule,
          };
          if (typeof habit.notes === "string") {
            const trimmedNotes = habit.notes.trim();
            if (trimmedNotes) next.notes = trimmedNotes;
            else delete next.notes;
          }
          return next;
        })(),
      })),
      checkIns: raw.checkIns.map((checkIn) => ({ ...checkIn })),
      settings: {
        language: raw.settings.language,
        theme: raw.settings.theme,
        ...(raw.settings.palette !== undefined ? { palette: raw.settings.palette } : {}),
      },
    },
  };
}

export function serializeBackup(state: PersistedState): string {
  const { version, habits, checkIns, settings } = state;
  return `${JSON.stringify({ version, habits, checkIns, settings }, null, 2)}\n`;
}

export function loadState(storage: Storage = window.localStorage): PersistedState {
  try {
    const rawText = storage.getItem(STORAGE_KEY);
    if (!rawText) return createEmptyState();
    return migrate(JSON.parse(rawText));
  } catch {
    return createEmptyState();
  }
}

export function saveState(state: PersistedState, storage: Storage = window.localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    // Storage unavailable or quota exceeded — the UI warns and points to export.
    return false;
  }
}
