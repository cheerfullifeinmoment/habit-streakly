/**
 * Local-calendar-day helpers.
 *
 * Dates are stored as YYYY-MM-DD strings and only ever represent a calendar
 * day. "Today" is always obtained from a local Date via `toLocalDateString`;
 * calendar arithmetic uses UTC epoch days so DST and timezone changes never
 * shift a stored date. Parsing/formatting for display happens locally at noon
 * so Intl never sees a UTC-midnight boundary.
 */

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function parseDateParts(date: string): DateParts | null {
  if (typeof date !== "string") return null;
  const match = DATE_PATTERN.exec(date);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(0);
  check.setUTCHours(0, 0, 0, 0);
  check.setUTCFullYear(year, month - 1, day);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidDateString(date: unknown): date is string {
  return typeof date === "string" && parseDateParts(date) !== null;
}

function epochDay(parts: DateParts): number {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  return Math.floor(date.getTime() / MS_PER_DAY);
}

function fromEpochDay(dayNumber: number): string {
  const date = new Date(dayNumber * MS_PER_DAY);
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Format a local Date object as the user's local calendar day YYYY-MM-DD. */
export function toLocalDateString(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Local calendar day for "now". */
export function todayLocal(now: Date = new Date()): string {
  return toLocalDateString(now);
}

/** Convert a YYYY-MM-DD calendar day to a local Date at noon (safe for Intl formatting). */
export function toLocalNoonDate(date: string): Date | null {
  const parts = parseDateParts(date);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0);
}

export function addDays(date: string, days: number): string {
  const parts = parseDateParts(date);
  if (!parts) throw new Error(`Invalid date: ${date}`);
  if (!Number.isInteger(days)) throw new Error("days must be an integer");
  return fromEpochDay(epochDay(parts) + days);
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function diffDays(from: string, to: string): number {
  const a = parseDateParts(from);
  const b = parseDateParts(to);
  if (!a || !b) throw new Error("Invalid date");
  return epochDay(b) - epochDay(a);
}

/** Lexicographic comparison works for zero-padded YYYY-MM-DD calendar dates. */
export function compareDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isBefore(a: string, b: string): boolean {
  return a < b;
}

export function isAfter(a: string, b: string): boolean {
  return a > b;
}

export function isSameOrBefore(a: string, b: string): boolean {
  return a <= b;
}

/** Weekday index with Monday = 0 … Sunday = 6 for a calendar day. */
export function weekdayMondayFirst(date: string): number {
  const parts = parseDateParts(date);
  if (!parts) throw new Error(`Invalid date: ${date}`);
  // 1970-01-01 was a Thursday (Monday-first index 3).
  return (((epochDay(parts) + 3) % 7) + 7) % 7;
}

/** Monday of the Monday–Sunday week containing `date`. */
export function mondayOfWeek(date: string): string {
  return addDays(date, -weekdayMondayFirst(date));
}

/** Sunday of the Monday–Sunday week containing `date`. */
export function sundayOfWeek(date: string): string {
  return addDays(mondayOfWeek(date), 6);
}

/** All calendar days from start to end, inclusive, in ascending order. */
export function enumerateDates(start: string, end: string): string[] {
  if (!isValidDateString(start) || !isValidDateString(end) || start > end) return [];
  const total = diffDays(start, end);
  const dates: string[] = [];
  for (let offset = 0; offset <= total; offset += 1) dates.push(addDays(start, offset));
  return dates;
}

/** Milliseconds until the next local midnight (00:00:00.000 of the following day). */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}
