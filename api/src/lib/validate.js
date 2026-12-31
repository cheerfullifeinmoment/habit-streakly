const LANGUAGES = new Set(["en", "zh"]);
const THEMES = new Set(["light", "dark", "system"]);
const PALETTES = new Set(["seal", "indigo", "pine", "plum", "ochre", "slate", "rose"]);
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
const HABIT_STATUSES = new Set(["active", "archived"]);
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MIN_NAME_LENGTH = 1;
const MAX_NAME_LENGTH = 30;
const MAX_NOTES_LENGTH = 500;

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Strictly validates a YYYY-MM-DD string as a real proleptic Gregorian calendar date. */
function isValidCalendarDate(value) {
  if (typeof value !== "string" || value.length !== 10) return false;
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= daysInMonth;
}

/** Length of a trimmed name in Unicode code points, not UTF-16 code units. */
function trimmedNameLength(name) {
  return Array.from(name.trim()).length;
}

/** Daily, weekly (1-7 integers) or interval (2-90 integers) schedule. */
function isValidSchedule(schedule) {
  if (!isRecord(schedule)) return false;
  const keys = Object.keys(schedule);
  switch (schedule.type) {
    case "daily":
      return keys.every((key) => key === "type");
    case "weekly":
      return (
        keys.every((key) => key === "type" || key === "timesPerWeek") &&
        Number.isInteger(schedule.timesPerWeek) &&
        schedule.timesPerWeek >= 1 &&
        schedule.timesPerWeek <= 7
      );
    case "interval":
      return (
        keys.every((key) => key === "type" || key === "everyDays") &&
        Number.isInteger(schedule.everyDays) &&
        schedule.everyDays >= 2 &&
        schedule.everyDays <= 90
      );
    default:
      return false;
  }
}

/** Returns a Map of habit id -> habit, or null when any habit is malformed. */
function validateHabits(habits) {
  if (!Array.isArray(habits)) return null;
  const byId = new Map();
  for (const habit of habits) {
    if (!isRecord(habit)) return null;
    if (!isNonEmptyString(habit.id) || byId.has(habit.id)) return null;
    if (typeof habit.name !== "string") return null;
    const nameLength = trimmedNameLength(habit.name);
    if (nameLength < MIN_NAME_LENGTH || nameLength > MAX_NAME_LENGTH) return null;
    if (habit.notes !== undefined) {
      if (typeof habit.notes !== "string") return null;
      if (Array.from(habit.notes.trim()).length > MAX_NOTES_LENGTH) return null;
    }
    if (typeof habit.icon !== "string" || !ICONS.has(habit.icon)) return null;
    if (typeof habit.color !== "string" || !COLORS.has(habit.color)) return null;
    if (!isValidSchedule(habit.schedule)) return null;
    if (!isValidCalendarDate(habit.startDate)) return null;
    if (typeof habit.status !== "string" || !HABIT_STATUSES.has(habit.status)) return null;
    if (!isNonEmptyString(habit.createdAt)) return null;
    if (habit.updatedAt !== undefined && typeof habit.updatedAt !== "string") return null;
    if (habit.status === "archived") {
      if (!isValidCalendarDate(habit.archivedOn)) return null;
      if (habit.archivedOn < habit.startDate) return null;
    } else if (habit.archivedOn !== undefined) {
      return null;
    }
    byId.set(habit.id, habit);
  }
  return byId;
}

function validateCheckIns(checkIns, habitsById) {
  if (!Array.isArray(checkIns)) return false;
  const ids = new Set();
  const habitDates = new Set();
  for (const checkIn of checkIns) {
    if (!isRecord(checkIn)) return false;
    if (!isNonEmptyString(checkIn.id) || ids.has(checkIn.id)) return false;
    if (typeof checkIn.habitId !== "string" || !habitsById.has(checkIn.habitId)) return false;
    if (!isValidCalendarDate(checkIn.date)) return false;
    if (!isNonEmptyString(checkIn.createdAt)) return false;
    const habit = habitsById.get(checkIn.habitId);
    if (checkIn.date < habit.startDate) return false;
    if (habit.status === "archived" && checkIn.date > habit.archivedOn) return false;
    const habitDateKey = `${checkIn.habitId}\u0000${checkIn.date}`;
    if (habitDates.has(habitDateKey)) return false;
    ids.add(checkIn.id);
    habitDates.add(habitDateKey);
  }
  return true;
}

/** Mirrors the Streakly persisted document (version 1); rejects malformed sync payloads. */
function validateState(state) {
  if (!isRecord(state)) return false;
  if (state.version !== 1) return false;
  if (!isRecord(state.settings)) return false;
  if (typeof state.settings.language !== "string" || !LANGUAGES.has(state.settings.language)) return false;
  if (typeof state.settings.theme !== "string" || !THEMES.has(state.settings.theme)) return false;
  if (
    state.settings.palette !== undefined &&
    (typeof state.settings.palette !== "string" || !PALETTES.has(state.settings.palette))
  ) {
    return false;
  }
  const habitsById = validateHabits(state.habits);
  if (!habitsById) return false;
  return validateCheckIns(state.checkIns, habitsById);
}

module.exports = { validateState };
