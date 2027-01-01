import { Check, Circle, Clock, Flame } from "lucide-react";
import type { HabitEvaluation } from "../domain/evaluate";
import { getNextPeriodStart } from "../domain/periods";
import { useI18n } from "../i18n/useI18n";
import type { CheckIn, ScheduleType } from "../types";
import { formatFullDate, formatShortDate, formatShortRange } from "../utils/dateFormat";
import { formatSchedule, formatStreakBadge } from "../utils/scheduleText";
import { DotTrail } from "./DotTrail";
import { HabitIcon } from "./HabitIcon";

interface HabitCardProps {
  evaluation: HabitEvaluation;
  checkIns: readonly CheckIn[];
  today: string;
  onOpen: (habitId: string) => void;
  onCheckIn: (habitId: string) => void;
  /** Briefly stamps the card right after a check-in. */
  stamping?: boolean;
}

function progressText(evaluation: HabitEvaluation, t: ReturnType<typeof useI18n>["t"], language: "zh" | "en") {
  const habit = evaluation.habit;
  const current = evaluation.currentPeriod;
  const isCompleteGroup = !evaluation.doneToday && Boolean(current?.complete);
  const type: ScheduleType = habit.schedule.type;

  if (habit.status === "active" && evaluation.periods.length === 0) {
    return t("card.startsOn", { date: formatShortDate(habit.startDate, language) });
  }
  if (type === "daily") return null;
  if (type === "weekly") {
    if (isCompleteGroup) return t("card.weeklyComplete");
    if (!current) return null;
    return current.period.isShortFirstWeek
      ? t("card.firstWeekProgress", { done: current.count, target: current.period.target })
      : t("card.weeklyProgress", { done: current.count, target: current.period.target });
  }
  // interval
  if (isCompleteGroup && current) {
    const nextStart = getNextPeriodStart(current.period);
    return t("card.intervalComplete", { date: formatShortDate(nextStart, language) });
  }
  if (!current) return null;
  return t("card.intervalPeriod", {
    range: formatShortRange(current.period.startDate, current.period.endDate, language),
  });
}

/**
 * Today page habit card. The body opens the detail view; the right-hand action
 * is an independent button. Group status is expressed with icon + text, never
 * color alone.
 */
export function HabitCard({ evaluation, checkIns, today, onOpen, onCheckIn, stamping = false }: HabitCardProps) {
  const { t, language } = useI18n();
  const { habit } = evaluation;
  const current = evaluation.currentPeriod;
  const isCompleteGroup = !evaluation.doneToday && Boolean(current?.complete);
  const upcoming = habit.status === "active" && evaluation.periods.length === 0;
  const frequency = formatSchedule(habit.schedule, t);
  const progress = progressText(evaluation, t, language);
  const streak =
    evaluation.currentStreak > 0
      ? formatStreakBadge(habit.schedule.type, evaluation.currentStreak, t)
      : null;
  const baseStatus = [frequency, progress].filter(Boolean).join(" · ");

  return (
    <article
      className={["surface-card p-4 transition-colors", stamping ? "stamp-in" : ""].join(" ")}
      data-habit-card={habit.id}
    >
      <div className="flex items-center gap-3">
        <HabitIcon icon={habit.icon} color={habit.color} />
        <button
          type="button"
          onClick={() => onOpen(habit.id)}
          data-habit-open={habit.id}
          aria-label={t("card.openAria", { name: habit.name })}
          className="min-h-[44px] min-w-0 flex-1 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <span className="block break-words font-semibold leading-snug text-ink">{habit.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-relaxed text-muted">
            <span>{baseStatus}</span>
            {streak && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-ink/70">
                  <Flame className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  {streak}
                </span>
              </>
            )}
          </span>
        </button>

        {upcoming ? (
          <button
            type="button"
            disabled
            aria-label={t("card.upcomingAria", {
              name: habit.name,
              date: formatFullDate(habit.startDate, language),
            })}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-semibold text-muted"
          >
            <Clock className="h-4 w-4" aria-hidden="true" />
            {t("card.action.upcoming")}
          </button>
        ) : evaluation.doneToday ? (
          <button
            type="button"
            disabled
            aria-label={t("card.doneAria", { name: habit.name })}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-3 text-xs font-semibold text-accent-strong"
          >
            <Check className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
            {t("card.action.done")}
          </button>
        ) : isCompleteGroup ? (
          <button
            type="button"
            disabled
            aria-label={t("card.completeAria", { name: habit.name })}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-semibold text-muted"
          >
            <Check className="h-4 w-4" aria-hidden="true" strokeWidth={2.5} />
            {t("card.action.complete")}
          </button>
        ) : (
          <button
            type="button"
            data-habit-action={habit.id}
            onClick={() => onCheckIn(habit.id)}
            aria-label={t("card.checkInAria", { name: habit.name })}
            className="btn-primary min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-xs"
          >
            <Circle className="h-4 w-4" aria-hidden="true" />
            {t("card.action.checkIn")}
          </button>
        )}
      </div>

      {!upcoming && (
        <DotTrail habit={habit} checkIns={checkIns} today={today} onOpen={() => onOpen(habit.id)} />
      )}
    </article>
  );
}
