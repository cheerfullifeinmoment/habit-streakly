import { Archive, ArrowLeft, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { diffDays } from "../domain/dates";
import { evaluateHabit } from "../domain/evaluate";
import { calculateCompletionRate, calculateHabitStrength } from "../domain/metrics";
import { useCheckInActions } from "../hooks/useCheckInActions";
import { useHabits } from "../hooks/useHabits";
import { useI18n } from "../i18n/useI18n";
import type { Habit } from "../types";
import { formatFullDate, formatShortRange } from "../utils/dateFormat";
import { formatDaysLeft, formatSchedule, streakUnitLabel } from "../utils/scheduleText";
import { ConfirmDialog } from "./ConfirmDialog";
import { HabitIcon } from "./HabitIcon";
import { PeriodPopover } from "./PeriodPopover";
import { StampWall } from "./StampWall";

interface HabitDetailProps {
  habitId: string;
  onBack: () => void;
  onEdit: (habit: Habit) => void;
  onDeleted: () => void;
  onAnnounce: (message: string) => void;
}

export function HabitDetail({ habitId, onBack, onEdit, onDeleted, onAnnounce }: HabitDetailProps) {
  const { habits, checkIns, today, dispatch } = useHabits();
  const { t, language } = useI18n();
  const { checkIn } = useCheckInActions();
  const habit = habits.find((entry) => entry.id === habitId) ?? null;

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedPeriodIndex, setSelectedPeriodIndex] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const evaluation = useMemo(
    () => (habit ? evaluateHabit(habit, checkIns, today) : null),
    [habit, checkIns, today],
  );

  if (!habit || !evaluation) {
    return (
      <div className="w-full">
        <button type="button" onClick={onBack} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("detail.back")}
        </button>
      </div>
    );
  }

  const archived = habit.status === "archived";
  const upcoming = !archived && habit.startDate > today;
  const canArchive = !archived && habit.startDate <= today;
  const current = evaluation.currentPeriod;
  const daysLeft = current ? Math.max(0, diffDays(today, current.period.endDate) + 1) : 0;
  const todayCanCheckIn = Boolean(
    !archived &&
      current &&
      !current.complete &&
      !evaluation.doneToday &&
      today >= current.period.startDate &&
      today <= current.period.endDate,
  );

  const selectedPeriod =
    selectedPeriodIndex === null
      ? null
      : (evaluation.periods.find((entry) => entry.period.index === selectedPeriodIndex)?.period ?? null);

  const statItems = [
    { key: "current", label: t("detail.stats.currentStreak"), value: evaluation.currentStreak },
    { key: "best", label: t("detail.stats.bestStreak"), value: evaluation.bestStreak },
    { key: "cycles", label: t("detail.stats.cyclesCompleted"), value: evaluation.cyclesCompleted },
  ];
  const strength = calculateHabitStrength(habit, checkIns, today);
  const completion = calculateCompletionRate(habit, checkIns, today);

  const handleCheckInToday = () => {
    if (!todayCanCheckIn) return;
    if (checkIn(habit.id, today)) onAnnounce(t("announce.checkedIn", { name: habit.name }));
  };

  const weeklyTextKey = current?.period.isShortFirstWeek ? "detail.period.firstWeek" : "detail.period.weekly";

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("detail.back")}
        </button>

        <div className="flex items-center gap-2">
          {!archived && (
            <button type="button" onClick={() => onEdit(habit)} className="btn-secondary">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t("detail.edit")}
            </button>
          )}
          {!archived ? (
            <div ref={menuRef} className="relative">
              <button
                ref={menuButtonRef}
                type="button"
                aria-label={t("detail.more")}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className="icon-button"
              >
                <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-20 w-44 rounded-2xl border border-line bg-surface p-1.5 shadow-modal"
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canArchive}
                    onClick={() => {
                      if (!canArchive) return;
                      setMenuOpen(false);
                      setConfirmArchive(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-sm text-ink transition hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    {t("detail.archive")}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDelete(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-sm text-ink transition hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {t("detail.delete")}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="btn-secondary">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("detail.delete")}
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 flex items-start gap-4">
        <HabitIcon icon={habit.icon} color={habit.color} size="lg" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="break-words font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
              {habit.name}
            </h1>
            {archived && (
              <span className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-muted">
                {t("detail.archivedBadge")}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-muted">{formatSchedule(habit.schedule, t)}</p>
          {archived && habit.archivedOn && (
            <p className="mt-1 text-xs text-muted">
              {t("detail.archivedOn", { date: formatFullDate(habit.archivedOn, language) })}
            </p>
          )}
        </div>
      </div>

      {habit.notes && (
        <div className="mt-4 max-w-2xl rounded-2xl border border-line bg-surface px-4 py-3">
          <p className="text-xs font-medium text-muted">{t("detail.notesTitle")}</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink">{habit.notes}</p>
        </div>
      )}

      <div className="mt-6 grid grid-cols-3 gap-3">
        {statItems.map((item) => (
          <div key={item.key} className="surface-card px-2 py-4 text-center sm:px-4">
            <p className="text-xs font-medium leading-tight text-muted">{item.label}</p>
            <p className="mt-2 font-serif text-3xl font-semibold leading-none tabular-nums text-ink">
              {item.value}
            </p>
            <p className="mt-1.5 text-xs text-muted">
              {streakUnitLabel(habit.schedule.type, item.value, t)}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-4" aria-labelledby="habit-metrics-title">
        <h2 id="habit-metrics-title" className="eyebrow">
          {t("detail.metricsTitle")}
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="surface-card p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted">{t("detail.stats.strength")}</p>
              <p className="font-serif text-2xl font-semibold leading-none tabular-nums text-ink">
                {strength}
                <span className="text-xs font-medium text-muted">/100</span>
              </p>
            </div>
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-label={t("detail.stats.strength")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={strength}
            >
              <div className="h-full rounded-full bg-accent" style={{ width: `${strength}%` }} />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">{t("detail.strengthHelp")}</p>
          </div>

          <div className="surface-card p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted">{t("detail.stats.completionRate")}</p>
              <p className="font-serif text-2xl font-semibold leading-none tabular-nums text-ink">
                {completion.percent === null ? "—" : `${completion.percent}%`}
              </p>
            </div>
            <div
              className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-label={t("detail.stats.completionRate")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={completion.percent ?? 0}
            >
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${completion.percent ?? 0}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {t("detail.completionHelp", { completed: completion.completed, judged: completion.judged })}
            </p>
          </div>
        </div>
      </section>

      {upcoming && (
        <section className="surface-card mt-6 p-5" aria-labelledby="upcoming-start-title">
          <p id="upcoming-start-title" className="eyebrow">
            {t("detail.startsOn", { date: formatFullDate(habit.startDate, language) })}
          </p>
        </section>
      )}

      {!archived && current && (
        <section className="surface-card mt-6 p-5" aria-labelledby="current-period-title">
          <p id="current-period-title" className="eyebrow">
            {t("detail.currentPeriod")}
          </p>
          <div className="mt-3 space-y-3">
            {habit.schedule.type === "daily" && (
              <p className="text-base font-medium text-ink">
                {t("detail.period.daily", {
                  status: current.complete ? t("detail.period.dailyDone") : t("detail.period.dailyNotDone"),
                })}
              </p>
            )}

            {habit.schedule.type === "weekly" && (
              <>
                <p className="font-serif text-2xl font-semibold tabular-nums text-ink">
                  {formatShortRange(current.period.startDate, current.period.endDate, language)}
                </p>
                <div
                  className="flex gap-1.5"
                  role="img"
                  aria-label={t(weeklyTextKey, {
                    done: current.count,
                    target: current.period.target,
                    daysLeft: formatDaysLeft(daysLeft, t),
                  })}
                >
                  {Array.from({ length: current.period.target }).map((_, index) => (
                    <span
                      key={index}
                      className={[
                        "h-2.5 flex-1 rounded-full",
                        index < current.count ? "bg-accent" : "bg-line",
                      ].join(" ")}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-sm text-muted">
                  {t(weeklyTextKey, {
                    done: current.count,
                    target: current.period.target,
                    daysLeft: formatDaysLeft(daysLeft, t),
                  })}
                </p>
              </>
            )}

            {habit.schedule.type === "interval" && (
              <p className="font-serif text-xl font-semibold tabular-nums text-ink sm:text-2xl">
                {t("detail.period.interval", {
                  range: formatShortRange(current.period.startDate, current.period.endDate, language),
                  daysLeft: formatDaysLeft(daysLeft, t),
                })}
              </p>
            )}
          </div>

          {todayCanCheckIn && (
            <button
              type="button"
              onClick={handleCheckInToday}
              aria-label={t("detail.checkInTodayAria", { name: habit.name })}
              className="btn-primary mt-5"
            >
              {t("detail.checkInToday")}
            </button>
          )}
        </section>
      )}

      <StampWall
        evaluation={evaluation}
        editable={!archived}
        onSelectPeriod={(period) => setSelectedPeriodIndex(period.index)}
      />

      {selectedPeriod && (
        <PeriodPopover
          habit={habit}
          period={selectedPeriod}
          today={today}
          onClose={() => setSelectedPeriodIndex(null)}
          onAnnounce={onAnnounce}
        />
      )}

      <ConfirmDialog
        open={confirmArchive}
        title={t("detail.archiveTitle")}
        message={t("detail.archiveMessage", { name: habit.name })}
        confirmLabel={t("detail.archive")}
        onCancel={() => setConfirmArchive(false)}
        onConfirm={() => {
          dispatch({ type: "ARCHIVE_HABIT", payload: { id: habit.id, today } });
          setConfirmArchive(false);
          onAnnounce(t("announce.habitArchived", { name: habit.name }));
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        variant="warning"
        title={t(archived ? "detail.deleteArchivedTitle" : "detail.deleteTitle")}
        message={t(archived ? "detail.deleteArchivedMessage" : "detail.deleteMessage", { name: habit.name })}
        highlight={t(archived ? "detail.deleteArchivedHighlight" : "detail.deleteHighlight")}
        confirmLabel={t("detail.deleteConfirm")}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          dispatch({ type: "DELETE_HABIT", payload: { id: habit.id } });
          setConfirmDelete(false);
          onAnnounce(t("announce.habitDeleted", { name: habit.name }));
          onDeleted();
        }}
      />
    </div>
  );
}
