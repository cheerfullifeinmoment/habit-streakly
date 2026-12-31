import type { TranslationKey } from "../i18n/translations";
import type { Schedule, ScheduleType } from "../types";

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

export function formatSchedule(schedule: Schedule, t: Translate): string {
  if (schedule.type === "daily") return t("schedule.daily");
  if (schedule.type === "weekly") return t("schedule.weekly", { count: schedule.timesPerWeek });
  return t("schedule.interval", { count: schedule.everyDays });
}

export function streakUnitLabel(type: ScheduleType, count: number, t: Translate): string {
  const key = `unit.streak.${type}.${count === 1 ? "one" : "other"}` as TranslationKey;
  return t(key);
}

export function formatStreakCount(type: ScheduleType, count: number, t: Translate): string {
  return `${count} ${streakUnitLabel(type, count, t)}`;
}

export function formatStreakBadge(type: ScheduleType, count: number, t: Translate): string {
  return t("streak.badge", { count, unit: streakUnitLabel(type, count, t) });
}

export function formatDaysLeft(days: number, t: Translate): string {
  return t(days === 1 ? "detail.daysLeft.one" : "detail.daysLeft.other", { days });
}
