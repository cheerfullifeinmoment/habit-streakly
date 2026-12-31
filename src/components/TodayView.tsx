import { Plus, Settings } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCheckInActions } from "../hooks/useCheckInActions";
import { useHabits } from "../hooks/useHabits";
import { useI18n } from "../i18n/useI18n";
import { selectTodayGroups } from "../store/selectors";
import { formatTodayHeading } from "../utils/dateFormat";
import { BrandMark } from "./BrandMark";
import { CloudSyncStatus } from "./CloudSyncStatus";
import { EmptyState } from "./EmptyState";
import { HabitCard } from "./HabitCard";

interface TodayViewProps {
  onOpenHabit: (habitId: string) => void;
  onNewHabit: () => void;
  onOpenSettings: () => void;
}

export function TodayView({ onOpenHabit, onNewHabit, onOpenSettings }: TodayViewProps) {
  const { habits, checkIns, state, today } = useHabits();
  const { t, language } = useI18n();
  const { checkIn } = useCheckInActions();
  const groups = useMemo(() => selectTodayGroups(state, today), [state, today]);
  const [recentlyStampedId, setRecentlyStampedId] = useState<string | null>(null);
  const [focusHabitId, setFocusHabitId] = useState<string | null>(null);
  const stampTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (stampTimer.current !== null) window.clearTimeout(stampTimer.current);
    };
  }, []);

  // After a check-in moves the card to "Done today", keep keyboard focus on
  // that habit's new card instead of dropping it back to the page top.
  useEffect(() => {
    if (!focusHabitId) return;
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-habit-open]")).find(
      (element) => element.dataset.habitOpen === focusHabitId,
    );
    if (target) {
      target.focus();
      setFocusHabitId(null);
    }
  }, [focusHabitId, groups]);

  const hasActiveHabits = habits.some((habit) => habit.status === "active");
  const doneCount = groups.doneToday.length;
  const dueCount = groups.due.length;

  let progressText: string;
  if (doneCount === 0 && dueCount === 0) {
    progressText = t("today.progress.none");
  } else if (doneCount === 0) {
    progressText = t(dueCount === 1 ? "today.progress.pending.one" : "today.progress.pending.other", {
      count: dueCount,
    });
  } else if (dueCount === 0) {
    progressText = t("today.progress.doneOnly", { count: doneCount });
  } else {
    progressText = t("today.progress.both", { count: doneCount, pending: dueCount });
  }

  const handleCheckIn = (habitId: string) => {
    const ok = checkIn(habitId, today);
    if (!ok) return;
    setRecentlyStampedId(habitId);
    if (stampTimer.current !== null) window.clearTimeout(stampTimer.current);
    stampTimer.current = window.setTimeout(() => setRecentlyStampedId(null), 450);
    setFocusHabitId(habitId);
  };

  const sections = [
    { key: "due", title: t("group.due"), items: groups.due },
    { key: "doneToday", title: t("group.doneToday"), items: groups.doneToday },
    { key: "completeThisPeriod", title: t("group.completeThisPeriod"), items: groups.completeThisPeriod },
    { key: "upcoming", title: t("group.upcoming"), items: groups.upcoming },
  ];

  return (
    <div className="w-full">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="min-w-0">
          <BrandMark />
          <p className="mt-1.5 text-xs leading-relaxed text-muted">{t("today.slogan")}</p>
        </div>
        <div className="flex items-center gap-2">
          <CloudSyncStatus />
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t("today.settings")}
            title={t("today.settings")}
            className="icon-button"
          >
            <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
            {formatTodayHeading(today, language)}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{progressText}</p>
          {hasActiveHabits && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{t("today.dotLegend")}</p>
          )}
        </div>
        {hasActiveHabits && (
          <button type="button" onClick={onNewHabit} className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("today.newHabit")}
          </button>
        )}
      </div>

      {!hasActiveHabits ? (
        <EmptyState onNewHabit={onNewHabit} />
      ) : (
        <div>
          {sections
            .filter((section) => section.items.length > 0)
            .map((section) => (
              <section key={section.key} className="mt-8" aria-labelledby={`group-${section.key}`}>
                <div className="mb-3 flex items-center gap-2">
                  <h2 id={`group-${section.key}`} className="font-serif text-lg font-semibold text-ink">
                    {section.title}
                  </h2>
                  <span className="text-xs font-medium text-muted" aria-hidden="true">
                    {section.items.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {section.items.map((evaluation) => (
                    <HabitCard
                      key={evaluation.habit.id}
                      evaluation={evaluation}
                      checkIns={checkIns}
                      today={today}
                      onOpen={onOpenHabit}
                      onCheckIn={handleCheckIn}
                      stamping={recentlyStampedId === evaluation.habit.id}
                    />
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}
