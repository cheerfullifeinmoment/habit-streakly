import { CalendarDays, ChevronRight, Plus, Settings } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { evaluateHabit } from "../domain/evaluate";
import { useCheckInActions } from "../hooks/useCheckInActions";
import { useHabits } from "../hooks/useHabits";
import { useI18n } from "../i18n/useI18n";
import { selectTodayGroups } from "../store/selectors";
import { formatFullDate, formatTodayHeading } from "../utils/dateFormat";
import { formatSchedule } from "../utils/scheduleText";
import { BrandMark } from "./BrandMark";
import { CloudSyncStatus } from "./CloudSyncStatus";
import { EmptyState } from "./EmptyState";
import { HabitCard } from "./HabitCard";
import { HabitIcon } from "./HabitIcon";
import { ProgressIllustration } from "./ProgressIllustration";

interface TodayViewProps {
  onOpenHabit: (habitId: string) => void;
  onNewHabit: () => void;
  onOpenSettings: () => void;
}

type TodayTab = "today" | "all" | "archived";

export function TodayView({ onOpenHabit, onNewHabit, onOpenSettings }: TodayViewProps) {
  const { habits, checkIns, state, today } = useHabits();
  const { t, language } = useI18n();
  const { checkIn } = useCheckInActions();
  const groups = useMemo(() => selectTodayGroups(state, today), [state, today]);
  const [tab, setTab] = useState<TodayTab>("today");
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
  const archivedHabits = habits.filter((habit) => habit.status === "archived");
  const activeHabits = habits.filter((habit) => habit.status === "active");
  const allActiveEvaluations = useMemo(
    () => activeHabits.map((habit) => evaluateHabit(habit, checkIns, today)),
    [activeHabits, checkIns, today],
  );
  const doneCount = groups.doneToday.length;
  const dueCount = groups.due.length;
  const totalToday = groups.due.length + groups.doneToday.length + groups.completeThisPeriod.length;
  const todayPercent = totalToday === 0 ? 0 : Math.round((doneCount / totalToday) * 100);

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

  const tabs: { id: TodayTab; label: string; count: number }[] = [
    { id: "today", label: t("today.tab.today"), count: totalToday + groups.upcoming.length },
    { id: "all", label: t("today.tab.all"), count: activeHabits.length },
    { id: "archived", label: t("today.tab.archived"), count: archivedHabits.length },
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

      {hasActiveHabits ? (
        <section
          className="relative mt-6 overflow-hidden rounded-[1.5rem] border border-line bg-surface shadow-paper"
          aria-labelledby="today-progress-title"
        >
          <div className="grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] sm:items-center sm:gap-4 sm:p-6">
            <div className="relative z-10 min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {formatTodayHeading(today, language)}
              </p>
              <h1
                id="today-progress-title"
                className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl"
              >
                {t("today.progressTitle")}
              </h1>
              <div className="mt-5 flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-ink">
                  {t(totalToday === 1 ? "today.heroCompleted.one" : "today.heroCompleted.other", {
                    done: doneCount,
                    total: totalToday,
                  })}
                </span>
                <span className="font-serif text-2xl font-semibold leading-none tabular-nums text-accent-strong">
                  {todayPercent}%
                </span>
              </div>
              <div
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-line"
                role="progressbar"
                aria-label={t("today.progressAria")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={todayPercent}
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out motion-reduce:transition-none"
                  style={{ width: `${todayPercent}%` }}
                />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">{progressText}</p>
            </div>
            <div className="pointer-events-none h-32 w-full sm:h-44" aria-hidden="true">
              <ProgressIllustration />
            </div>
          </div>
        </section>
      ) : (
        <div className="mt-7 min-w-0">
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
            {formatTodayHeading(today, language)}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{progressText}</p>
        </div>
      )}

      <section className="mt-8" aria-labelledby="my-habits-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="my-habits-title" className="font-serif text-2xl font-semibold text-ink">
            {t("today.myHabits")}
          </h2>
          {hasActiveHabits && (
            <button type="button" onClick={onNewHabit} className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("today.newHabit")}
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label={t("today.myHabits")}
            className="inline-flex flex-wrap gap-1 rounded-2xl border border-line bg-paper p-1"
          >
            {tabs.map((item) => {
              const selected = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setTab(item.id)}
                  className={[
                    "inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    selected ? "bg-surface text-ink shadow-paper" : "text-muted hover:text-ink",
                  ].join(" ")}
                >
                  {item.label}
                  <span
                    className={[
                      "inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums",
                      selected ? "bg-accent-soft text-accent-strong" : "bg-line/60 text-muted",
                    ].join(" ")}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
          {hasActiveHabits && (
            <p className="text-[11px] leading-relaxed text-muted">{t("today.dotLegend")}</p>
          )}
        </div>

        {tab === "today" && (
          <div className="mt-5">
            {!hasActiveHabits ? (
              <EmptyState onNewHabit={onNewHabit} />
            ) : (
              sections
                .filter((section) => section.items.length > 0)
                .map((section) => (
                  <section key={section.key} className="mt-6" aria-labelledby={`group-${section.key}`}>
                    <div className="mb-3 flex items-center gap-2">
                      <h3 id={`group-${section.key}`} className="font-serif text-lg font-semibold text-ink">
                        {section.title}
                      </h3>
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
                ))
            )}
          </div>
        )}

        {tab === "all" && (
          <div className="mt-5">
            {allActiveEvaluations.length === 0 ? (
              <p className="surface-card p-5 text-sm text-muted">{t("today.noActiveHabits")}</p>
            ) : (
              <div className="space-y-3">
                {allActiveEvaluations.map((evaluation) => (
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
            )}
          </div>
        )}

        {tab === "archived" && (
          <div className="mt-5">
            {archivedHabits.length === 0 ? (
              <p className="surface-card p-5 text-sm text-muted">{t("today.noArchivedHabits")}</p>
            ) : (
              <div className="space-y-3">
                {archivedHabits.map((habit) => (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={() => onOpenHabit(habit.id)}
                    aria-label={t("settings.archivedAria", { name: habit.name })}
                    className="surface-card flex min-h-[56px] w-full items-center gap-3 p-4 text-left transition hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                  >
                    <HabitIcon icon={habit.icon} color={habit.color} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold leading-snug text-ink">{habit.name}</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {formatSchedule(habit.schedule, t)}
                        {habit.archivedOn
                          ? ` · ${t("detail.archivedOn", { date: formatFullDate(habit.archivedOn, language) })}`
                          : ""}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
