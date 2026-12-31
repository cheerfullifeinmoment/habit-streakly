import { Check, X } from "lucide-react";
import { enumerateDates } from "../domain/dates";
import type { HabitPeriod } from "../domain/periods";
import { useCheckInActions } from "../hooks/useCheckInActions";
import { useHabits } from "../hooks/useHabits";
import { useI18n } from "../i18n/useI18n";
import type { Habit } from "../types";
import { formatDayWithWeekday, formatFullDate, formatShortRange } from "../utils/dateFormat";
import { Sheet } from "./Sheet";

interface PeriodPopoverProps {
  habit: Habit;
  period: HabitPeriod;
  today: string;
  onClose: () => void;
  onAnnounce?: (message: string) => void;
}

/**
 * Add or remove check-ins for one period (补记 / 更正). Every change applies
 * immediately and produces a 5-second Undo toast; streaks recalculate live.
 */
export function PeriodPopover({ habit, period, today, onClose, onAnnounce }: PeriodPopoverProps) {
  const { checkIns } = useHabits();
  const { t, language } = useI18n();
  const { checkIn, removeCheckIn } = useCheckInActions();

  const dates = enumerateDates(period.startDate, period.endDate);
  const periodCheckIns = checkIns.filter(
    (entry) => entry.habitId === habit.id && entry.date >= period.startDate && entry.date <= period.endDate,
  );
  const periodComplete = periodCheckIns.length >= period.target;

  return (
    <Sheet labelledBy="period-popover-title" onClose={onClose} widthClassName="sm:max-w-lg">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="period-popover-title" className="font-serif text-2xl font-semibold text-ink">
            {t("periodPopover.title")}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>{habit.name}</span>
            <span aria-hidden="true">·</span>
            <span>{t("periodPopover.range", { range: formatShortRange(period.startDate, period.endDate, language) })}</span>
            <span className="rounded-full border border-line bg-paper px-2 py-0.5 text-xs font-semibold tabular-nums text-ink">
              {periodCheckIns.length}/{period.target}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("periodPopover.close")}
          className="icon-button -mr-1 -mt-1"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 space-y-2">
        {dates.map((date) => {
          const existingCheckIn = periodCheckIns.find((entry) => entry.date === date);
          const checked = Boolean(existingCheckIn);
          const future = date > today;
          const disabled = !checked && (future || periodComplete || date < habit.startDate);
          const statusLabel = checked ? t("periodPopover.checked") : t("periodPopover.unchecked");
          const dateLabel = formatDayWithWeekday(date, language);
          const disabledReason = future
            ? t("periodPopover.future")
            : periodComplete
              ? t("periodPopover.complete")
              : date < habit.startDate
                ? t("periodPopover.pastDisabled")
                : undefined;

          return (
            <button
              key={date}
              type="button"
              role="checkbox"
              aria-checked={checked}
              aria-label={t("periodPopover.optionAria", { date: dateLabel, status: statusLabel })}
              disabled={disabled}
              title={disabledReason}
              onClick={() => {
                if (checked && existingCheckIn) {
                  if (removeCheckIn(existingCheckIn.id)) {
                    onAnnounce?.(
                      t("announce.checkInRemoved", {
                        name: habit.name,
                        date: formatFullDate(date, language),
                      }),
                    );
                  }
                } else if (checkIn(habit.id, date)) {
                  onAnnounce?.(
                    t("announce.checkInAdded", {
                      name: habit.name,
                      date: formatFullDate(date, language),
                    }),
                  );
                }
              }}
              className={[
                "flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                disabled
                  ? "cursor-not-allowed border-line bg-paper/50 text-muted opacity-60"
                  : checked
                    ? "border-accent/40 bg-accent-soft/60 text-ink hover:border-accent/70"
                    : "border-line bg-paper text-ink hover:border-accent/40",
              ].join(" ")}
            >
              <span className="flex items-center gap-3">
                <span
                  className={[
                    "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2",
                    checked ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface",
                  ].join(" ")}
                  aria-hidden="true"
                >
                  {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span className="text-sm font-medium tabular-nums">{dateLabel}</span>
              </span>
              <span className="text-xs text-muted">{statusLabel}</span>
            </button>
          );
        })}
      </div>

      {periodComplete && (
        <p className="mt-4 rounded-2xl border border-accent/30 bg-accent-soft/50 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
          {t("periodPopover.complete")}
        </p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted">{t("periodPopover.note")}</p>
    </Sheet>
  );
}
