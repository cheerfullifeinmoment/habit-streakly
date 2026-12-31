import { Check, Minus } from "lucide-react";
import { useEffect, useState } from "react";
import type { HabitEvaluation, PeriodEvaluation } from "../domain/evaluate";
import type { HabitPeriod } from "../domain/periods";
import type { TranslationKey } from "../i18n/translations";
import { useI18n } from "../i18n/useI18n";
import { formatFullDate, formatShortDate, formatShortRange } from "../utils/dateFormat";

interface StampWallProps {
  evaluation: HabitEvaluation;
  editable: boolean;
  onSelectPeriod: (period: HabitPeriod) => void;
}

const PAGE_SIZE = 12;

function rangeText(entry: PeriodEvaluation, language: "zh" | "en"): string {
  const { startDate, endDate } = entry.period;
  return startDate === endDate
    ? formatShortDate(startDate, language)
    : formatShortRange(startDate, endDate, language);
}

function stampClasses(status: PeriodEvaluation["status"]): string {
  switch (status) {
    case "complete":
      return "border-accent bg-accent text-accent-ink";
    case "current":
      return "border-dashed border-accent bg-transparent text-accent";
    case "ignored":
      return "border-dashed border-muted/50 bg-transparent text-muted";
    default:
      return "border-line bg-transparent text-muted";
  }
}

/** Period history grid ("stamp wall"): recent 12 periods first, earlier ones loadable. */
export function StampWall({ evaluation, editable, onSelectPeriod }: StampWallProps) {
  const { t, language } = useI18n();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [evaluation.habit.id]);

  const periods = evaluation.periods;
  const shown = periods.slice(-visibleCount);
  const hasEarlier = periods.length > visibleCount;

  if (periods.length === 0) {
    return (
      <section className="mt-8" aria-labelledby="stamp-wall-title">
        <h2 id="stamp-wall-title" className="mb-3 font-serif text-lg font-semibold text-ink">
          {t("detail.stampWallTitle")}
        </h2>
        <p className="rounded-2xl border border-line bg-paper px-4 py-4 text-sm leading-relaxed text-muted">
          {t("detail.noPeriodsYet", {
            date: formatFullDate(evaluation.habit.startDate, language),
          })}
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8" aria-labelledby="stamp-wall-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="stamp-wall-title" className="font-serif text-lg font-semibold text-ink">
          {t("detail.stampWallTitle")}
        </h2>
        {hasEarlier && (
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {t("detail.loadEarlier")}
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((entry) => {
          const range = rangeText(entry, language);
          const statusKey = `periodStatus.${entry.status}` as TranslationKey;
          const statusLabel = t(statusKey);
          const ariaLabel = editable
            ? t("detail.stampAria.editable", { range, status: statusLabel })
            : t("detail.stampAria.readonly", { range, status: statusLabel });
          const content = (
            <>
              <span className="flex items-start justify-between gap-2 text-xs text-muted">
                <span className="font-medium tabular-nums">{range}</span>
                <span className="tabular-nums">
                  {entry.count}/{entry.period.target}
                </span>
              </span>
              <span className="mt-3 flex items-center gap-2.5">
                <span
                  className={[
                    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2",
                    stampClasses(entry.status),
                  ].join(" ")}
                  aria-hidden="true"
                >
                  {entry.status === "complete" && <Check className="h-4 w-4" strokeWidth={2.8} />}
                  {entry.status === "current" && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  {entry.status === "ignored" && <Minus className="h-4 w-4" strokeWidth={2.2} />}
                </span>
                <span className="text-sm font-medium text-ink">{statusLabel}</span>
              </span>
            </>
          );

          if (!editable) {
            return (
              <div key={entry.period.index} role="group" aria-label={ariaLabel} className="surface-card p-3">
                {content}
              </div>
            );
          }

          return (
            <button
              key={entry.period.index}
              type="button"
              onClick={() => onSelectPeriod(entry.period)}
              aria-label={ariaLabel}
              className="surface-card min-h-[44px] w-full p-3 text-left transition hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              {content}
            </button>
          );
        })}
      </div>
    </section>
  );
}
