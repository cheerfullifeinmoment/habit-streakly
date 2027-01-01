import { History } from "lucide-react";
import { calculateHabitStrength } from "../domain/metrics";
import { addDays } from "../domain/dates";
import { useI18n } from "../i18n/useI18n";
import type { CheckIn, Habit } from "../types";
import { formatShortDate } from "../utils/dateFormat";

interface DotTrailProps {
  habit: Habit;
  checkIns: readonly CheckIn[];
  today: string;
  onOpen?: () => void;
}

const TRAIL_DAYS = 14;

/**
 * A compact 14-day dot trail: filled dots are check-in days, hollow dots are
 * days without a check-in. Checked days use the habit's own color so the trail
 * still reads as "this habit" inside every card.
 */
export function DotTrail({ habit, checkIns, today, onOpen }: DotTrailProps) {
  const { t, language } = useI18n();
  const dates = Array.from({ length: TRAIL_DAYS }, (_, index) => addDays(today, index - (TRAIL_DAYS - 1)));
  const checkedDates = new Set(
    checkIns.filter((checkIn) => checkIn.habitId === habit.id).map((checkIn) => checkIn.date),
  );
  const checkedCount = dates.filter((date) => checkedDates.has(date)).length;
  const uncheckedCount = TRAIL_DAYS - checkedCount;
  const strength = calculateHabitStrength(habit, checkIns, today);

  return (
    <div className="mt-3 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-3 text-[11px] leading-none text-muted">
        <span>{t("card.recent14")}</span>
        <span className="flex items-center gap-2">
          <span aria-label={t("card.strengthAria", { score: strength })}>
            {t("card.strength", { score: strength })}
          </span>
          {onOpen && (
            <button
              type="button"
              onClick={onOpen}
              aria-label={t("card.historyAria", { name: habit.name })}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-line bg-paper px-3 text-[11px] font-medium text-ink transition hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              {t("card.history")}
            </button>
          )}
        </span>
      </div>
      <div
        role="img"
        aria-label={t("card.dotsAria", { checked: checkedCount, unchecked: uncheckedCount })}
        className="mt-2 grid grid-cols-[repeat(14,minmax(0,1fr))] items-center justify-items-center"
      >
        {dates.map((date) => {
          const checked = checkedDates.has(date);
          const beforeStart = date < habit.startDate;
          const isToday = date === today;
          const status = checked
            ? t("dots.checked")
            : beforeStart
              ? t("dots.notStarted")
              : t("dots.unchecked");
          return (
            <span
              key={date}
              title={`${formatShortDate(date, language)} · ${status}`}
              aria-hidden="true"
              className={[
                "h-2.5 w-2.5 rounded-full border",
                checked
                  ? "border-transparent"
                  : beforeStart
                    ? "border-line/70"
                    : "border-ink/25",
                isToday ? "ring-2 ring-accent/35 ring-offset-2 ring-offset-surface" : "",
              ].join(" ")}
              style={checked ? { backgroundColor: `var(--habit-color-${habit.color})` } : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}
