import { toLocalNoonDate } from "../domain/dates";
import type { Language } from "../types";

function localeFor(language: Language): string {
  return language === "zh" ? "zh-CN" : "en-US";
}

function formatWith(date: string, language: Language, options: Intl.DateTimeFormatOptions): string {
  const local = toLocalNoonDate(date);
  if (!local) return date;
  try {
    return new Intl.DateTimeFormat(localeFor(language), options).format(local);
  } catch {
    return date;
  }
}

/** Big Today heading: "12月30日 周三" / "Dec 30 Wed". */
export function formatTodayHeading(date: string, language: Language): string {
  const monthDay = formatWith(date, language, { month: language === "zh" ? "long" : "short", day: "numeric" });
  const weekday = formatWith(date, language, { weekday: "short" });
  if (monthDay === date) return date;
  return `${monthDay} ${weekday}`;
}

/** Date option in the period popover: "12月30日 周三" / "Dec 30 Wed". */
export function formatDayWithWeekday(date: string, language: Language): string {
  return formatTodayHeading(date, language);
}

/** Full date used in detail headings and confirmations. */
export function formatFullDate(date: string, language: Language): string {
  const datePart = formatWith(date, language, {
    year: "numeric",
    month: language === "zh" ? "long" : "short",
    day: "numeric",
  });
  const weekday = formatWith(date, language, { weekday: "short" });
  if (datePart === date) return date;
  return `${datePart} ${weekday}`;
}

/** Compact numeric date: "12/30". */
export function formatShortDate(date: string, language: Language): string {
  return formatWith(date, language, { month: "2-digit", day: "2-digit" });
}

/** "12/30–01/01". */
export function formatShortRange(startDate: string, endDate: string, language: Language): string {
  return `${formatShortDate(startDate, language)}–${formatShortDate(endDate, language)}`;
}

/** Cloud conflict timestamps. */
export function formatDateTime(iso: string | null | undefined, language: Language): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(localeFor(language), {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parsed);
  } catch {
    return iso;
  }
}
