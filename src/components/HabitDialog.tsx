import { Check, Minus, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { isValidDateString } from "../domain/dates";
import { getPeriodForDate } from "../domain/periods";
import {
  INTERVAL_MAX,
  INTERVAL_MIN,
  WEEKLY_MAX,
  WEEKLY_MIN,
  validateHabitName,
  validateHabitNotes,
} from "../domain/rules";
import { useI18n } from "../i18n/useI18n";
import type { Habit, HabitColor, HabitDraft, HabitIcon, Schedule, ScheduleType } from "../types";
import { formatFullDate, formatShortDate, formatShortRange } from "../utils/dateFormat";
import {
  DEFAULT_HABIT_COLOR,
  DEFAULT_HABIT_ICON,
  HABIT_COLORS,
  HABIT_ICONS,
} from "../utils/habitRegistry";
import { Sheet } from "./Sheet";

interface HabitDialogProps {
  initialHabit?: Habit | null;
  hasCheckIns: boolean;
  /** Earliest check-in date for the edited habit, if any. */
  earliestCheckInDate?: string | null;
  today: string;
  onClose: () => void;
  onSubmit: (draft: HabitDraft) => void;
}

interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  display: ReactNode;
  onChange: (next: number) => void;
}

function Stepper({ label, value, min, max, disabled, display, onChange }: StepperProps) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={t("stepper.decrease", { label })}
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className="icon-button"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="min-w-[7.5rem] text-center text-sm font-semibold tabular-nums text-ink">{display}</span>
      <button
        type="button"
        aria-label={t("stepper.increase", { label })}
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="icon-button"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

const FREQUENCY_OPTIONS: { id: ScheduleType; labelKey: "habitDialog.frequency.daily" | "habitDialog.frequency.weekly" | "habitDialog.frequency.interval" }[] = [
  { id: "daily", labelKey: "habitDialog.frequency.daily" },
  { id: "weekly", labelKey: "habitDialog.frequency.weekly" },
  { id: "interval", labelKey: "habitDialog.frequency.interval" },
];

export function HabitDialog({
  initialHabit,
  hasCheckIns,
  earliestCheckInDate = null,
  today,
  onClose,
  onSubmit,
}: HabitDialogProps) {
  const { t, language } = useI18n();
  const editing = Boolean(initialHabit);
  const scheduleLocked = editing && hasCheckIns;

  const [name, setName] = useState(initialHabit?.name ?? "");
  const [notes, setNotes] = useState(initialHabit?.notes ?? "");
  const [icon, setIcon] = useState<HabitIcon>(initialHabit?.icon ?? DEFAULT_HABIT_ICON);
  const [color, setColor] = useState<HabitColor>(initialHabit?.color ?? DEFAULT_HABIT_COLOR);
  const [scheduleType, setScheduleType] = useState<ScheduleType>(initialHabit?.schedule.type ?? "daily");
  const [weeklyCount, setWeeklyCount] = useState(
    initialHabit?.schedule.type === "weekly" ? initialHabit.schedule.timesPerWeek : 3,
  );
  const [intervalDays, setIntervalDays] = useState(
    initialHabit?.schedule.type === "interval" ? initialHabit.schedule.everyDays : 3,
  );
  const [startDate, setStartDate] = useState(initialHabit?.startDate ?? today);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    // If the dialog stays open across local midnight, keep a "today" choice valid.
    if (!editing && startDate < today) setStartDate(today);
  }, [editing, startDate, today]);

  const schedule: Schedule = useMemo(() => {
    if (scheduleType === "daily") return { type: "daily" };
    if (scheduleType === "weekly") {
      return { type: "weekly", timesPerWeek: Math.min(WEEKLY_MAX, Math.max(WEEKLY_MIN, weeklyCount)) };
    }
    return { type: "interval", everyDays: Math.min(INTERVAL_MAX, Math.max(INTERVAL_MIN, intervalDays)) };
  }, [scheduleType, weeklyCount, intervalDays]);

  const nameError = validateHabitName(name);
  const notesError = validateHabitNotes(notes);
  const showNameError = touched && nameError !== null;
  const showNotesError = notesError !== null;
  const startDateAfterCheckIns = Boolean(
    editing && earliestCheckInDate && startDate > earliestCheckInDate,
  );
  const startDateInvalid =
    !isValidDateString(startDate) || (!editing && startDate < today) || startDateAfterCheckIns;
  const previewStartDate = startDateInvalid ? today : startDate;
  const submitDisabled = nameError !== null || notesError !== null || startDateInvalid;

  const previewText = useMemo(() => {
    if (schedule.type === "daily") {
      return previewStartDate === today
        ? t("habitDialog.preview.daily")
        : t("habitDialog.preview.dailyFuture", {
            date: formatShortDate(previewStartDate, language),
          });
    }
    const previewHabit: Habit = {
      id: "preview",
      name: "",
      icon,
      color,
      schedule,
      startDate: previewStartDate,
      status: "active",
      createdAt: "",
    };
    const first = getPeriodForDate(previewHabit, previewStartDate);
    if (schedule.type === "weekly") {
      if (first?.isShortFirstWeek) {
        return t("habitDialog.preview.weeklyShort", {
          count: schedule.timesPerWeek,
          available: first.firstWeekAvailableDays ?? 0,
          target: first.target,
        });
      }
      return t("habitDialog.preview.weekly", { count: schedule.timesPerWeek });
    }
    if (!first) return "";
    return t("habitDialog.preview.interval", {
      count: schedule.everyDays,
      range: formatShortRange(first.startDate, first.endDate, language),
    });
  }, [schedule, icon, color, previewStartDate, today, t, language]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (nameError !== null || notesError !== null || startDateInvalid) {
      setTouched(true);
      return;
    }
    onSubmit({
      name: name.trim(),
      notes: notes.trim() || undefined,
      icon,
      color,
      schedule,
      startDate,
    });
  };

  return (
    <Sheet labelledBy="habit-dialog-title" onClose={onClose} widthClassName="sm:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <h2 id="habit-dialog-title" className="font-serif text-2xl font-semibold text-ink">
          {t(editing ? "habitDialog.editTitle" : "habitDialog.newTitle")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.closeDialog")}
          className="icon-button -mr-1 -mt-1"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
        <div>
          <label htmlFor="habit-name" className="block text-sm font-medium text-ink">
            {t("habitDialog.nameLabel")}
          </label>
          <input
            id="habit-name"
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setTouched(true)}
            placeholder={t("habitDialog.namePlaceholder")}
            aria-invalid={showNameError}
            aria-describedby={showNameError ? "habit-name-error" : undefined}
            className="mt-2 min-h-[44px] w-full rounded-2xl border border-line bg-paper px-4 py-2.5 text-sm text-ink outline-none placeholder:text-muted/70 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          {showNameError && (
            <p id="habit-name-error" role="alert" className="mt-1.5 text-xs font-medium text-accent">
              {t(nameError === "required" ? "habitDialog.nameRequired" : "habitDialog.nameTooLong")}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="habit-notes" className="block text-sm font-medium text-ink">
            {t("habitDialog.notesLabel")}
          </label>
          <textarea
            id="habit-notes"
            value={notes}
            rows={3}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={() => setTouched(true)}
            placeholder={t("habitDialog.notesPlaceholder")}
            aria-invalid={showNotesError}
            aria-describedby={showNotesError ? "habit-notes-error" : undefined}
            className="mt-2 w-full resize-y rounded-2xl border border-line bg-paper px-4 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-muted/70 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          {showNotesError && (
            <p id="habit-notes-error" role="alert" className="mt-1.5 text-xs font-medium text-accent">
              {t("habitDialog.notesTooLong")}
            </p>
          )}
        </div>

        <div>
          <p className="text-sm font-medium text-ink">{t("habitDialog.iconLabel")}</p>
          <div role="group" aria-label={t("habitDialog.iconLabel")} className="mt-2 flex flex-wrap gap-2">
            {HABIT_ICONS.map((option) => {
              const selected = icon === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-label={t(option.labelKey)}
                  aria-pressed={selected}
                  title={t(option.labelKey)}
                  onClick={() => setIcon(option.id)}
                  className={[
                    "inline-flex h-11 w-11 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                    selected
                      ? "border-accent bg-accent-soft text-accent-strong"
                      : "border-line bg-paper text-muted hover:border-ink/25 hover:text-ink",
                  ].join(" ")}
                >
                  <option.Icon className="h-5 w-5" aria-hidden="true" strokeWidth={1.8} />
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-sm font-medium text-ink">{t("habitDialog.colorLabel")}</p>
          <div role="group" aria-label={t("habitDialog.colorLabel")} className="mt-2 flex flex-wrap gap-2.5">
            {HABIT_COLORS.map((option) => {
              const selected = color === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-label={t(option.labelKey)}
                  aria-pressed={selected}
                  title={t(option.labelKey)}
                  onClick={() => setColor(option.id)}
                  style={{ backgroundColor: `var(--habit-color-${option.id})` }}
                  className={[
                    "inline-flex h-11 w-11 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                    selected ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : "opacity-85 hover:opacity-100",
                  ].join(" ")}
                >
                  {selected && (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-surface text-accent shadow">
                      <Check className="h-3 w-3" aria-hidden="true" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p id="frequency-label" className="text-sm font-medium text-ink">
            {t("habitDialog.frequencyLabel")}
          </p>
          <div
            role="group"
            aria-labelledby="frequency-label"
            className="mt-2 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-paper p-1"
          >
            {FREQUENCY_OPTIONS.map((option) => {
              const selected = scheduleType === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={scheduleLocked}
                  onClick={() => setScheduleType(option.id)}
                  className={[
                    "min-h-[44px] rounded-xl px-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60",
                    selected ? "bg-surface text-ink shadow-paper" : "text-muted hover:text-ink",
                  ].join(" ")}
                >
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>

          {scheduleType !== "daily" && (
            <div className="mt-3 rounded-2xl border border-line bg-paper/60 p-3">
              {scheduleType === "weekly" && (
              <>
                <Stepper
                  label={t("habitDialog.weeklyLabel")}
                  value={weeklyCount}
                  min={WEEKLY_MIN}
                  max={WEEKLY_MAX}
                  disabled={scheduleLocked}
                  display={t("habitDialog.weeklyUnit", { count: weeklyCount })}
                  onChange={setWeeklyCount}
                />
                <p className="mt-2 text-xs leading-relaxed text-muted">{t("habitDialog.weeklyHelp")}</p>
              </>
              )}
              {scheduleType === "interval" && (
                <>
                <Stepper
                  label={t("habitDialog.intervalLabel")}
                  value={intervalDays}
                  min={INTERVAL_MIN}
                  max={INTERVAL_MAX}
                  disabled={scheduleLocked}
                  display={t("habitDialog.intervalSentence", { count: intervalDays })}
                  onChange={setIntervalDays}
                />
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {t("habitDialog.intervalHelp", { count: intervalDays })}
                </p>
                </>
              )}
            </div>
          )}

          {scheduleLocked && (
            <p className="mt-3 rounded-2xl border border-line bg-paper px-4 py-3 text-xs leading-relaxed text-muted">
              {t("habitDialog.scheduleLocked")}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-accent/25 bg-accent-soft/40 px-4 py-3">
          <p className="text-xs font-medium text-muted">{t("habitDialog.previewLabel")}</p>
          <p className="mt-1 text-sm font-medium leading-relaxed text-ink">{previewText}</p>
        </div>

        <div className="rounded-2xl border border-line bg-paper px-4 py-3 text-sm">
          <label htmlFor="habit-start-date" className="block text-xs font-medium text-muted">
            {t("habitDialog.startLabel")}
          </label>
          <input
            id="habit-start-date"
            type="date"
            min={editing ? undefined : today}
            max={editing && earliestCheckInDate ? earliestCheckInDate : undefined}
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            aria-invalid={startDateInvalid}
            aria-describedby="habit-start-help"
            className="mt-2 min-h-[44px] w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          <p id="habit-start-help" className="mt-1.5 text-xs leading-relaxed text-muted">
            {t(
              editing
                ? earliestCheckInDate
                  ? "habitDialog.startHelpEdit"
                  : "habitDialog.startHelpEditFree"
                : "habitDialog.startHelp",
            )}
          </p>
          {startDateInvalid && (
            <p role="alert" className="mt-1 text-xs font-medium text-accent">
              {startDateAfterCheckIns && earliestCheckInDate
                ? t("habitDialog.startAfterCheckIn", {
                    date: formatFullDate(earliestCheckInDate, language),
                  })
                : t("habitDialog.startInvalid")}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-1">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={submitDisabled} className="btn-primary">
            {t(editing ? "habitDialog.submitEdit" : "habitDialog.submitAdd")}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
