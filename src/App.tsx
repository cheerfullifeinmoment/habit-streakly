import { useEffect, useState } from "react";
import { CloudSyncDialog } from "./components/CloudSyncDialog";
import { HabitDetail } from "./components/HabitDetail";
import { HabitDialog } from "./components/HabitDialog";
import { Settings } from "./components/Settings";
import { StorageWarning } from "./components/StorageWarning";
import { TodayView } from "./components/TodayView";
import { ToastProvider } from "./components/ToastProvider";
import { useHabits } from "./hooks/useHabits";
import { useI18n } from "./i18n/useI18n";
import { HabitsProvider } from "./store/HabitsContext";
import type { Habit, HabitDraft } from "./types";

type View = { kind: "today" } | { kind: "detail"; habitId: string };
type DetailOrigin = "today" | "archived";

function AppShell() {
  const { habits, checkIns, today, dispatch } = useHabits();
  const { language, t } = useI18n();
  const [view, setView] = useState<View>({ kind: "today" });
  const [detailOrigin, setDetailOrigin] = useState<DetailOrigin>("today");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialView, setSettingsInitialView] = useState<"main" | "archived">("main");
  const [dialog, setDialog] = useState<{ habitId: string | null } | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    document.title = t("brand.title");
  }, [language, t]);

  const selectedHabit = view.kind === "detail" ? (habits.find((habit) => habit.id === view.habitId) ?? null) : null;

  // If a habit disappears (deleted/imported), fall back to Today.
  useEffect(() => {
    if (view.kind === "detail" && !habits.some((habit) => habit.id === view.habitId)) {
      setView({ kind: "today" });
    }
  }, [view, habits]);

  const openHabit = (habitId: string, origin: DetailOrigin) => {
    setDetailOrigin(origin);
    setSettingsOpen(false);
    setView({ kind: "detail", habitId });
  };

  const openSettingsFromToday = () => {
    setSettingsInitialView("main");
    setSettingsOpen(true);
  };

  const backToArchivedList = () => {
    setView({ kind: "today" });
    setSettingsInitialView("archived");
    setSettingsOpen(true);
  };

  const handleDeleted = () => {
    if (detailOrigin === "archived") backToArchivedList();
    else setView({ kind: "today" });
  };

  const openNewHabit = () => setDialog({ habitId: null });
  const openEditHabit = (habit: Habit) => setDialog({ habitId: habit.id });
  const closeDialog = () => setDialog(null);

  const submitHabit = (draft: HabitDraft) => {
    if (dialog?.habitId) {
      const habit = habits.find((entry) => entry.id === dialog.habitId);
      if (!habit) {
        setDialog(null);
        return;
      }
      dispatch({
        type: "UPDATE_HABIT",
        payload: {
          id: habit.id,
          patch: {
            name: draft.name,
            notes: draft.notes ?? "",
            startDate: draft.startDate,
            icon: draft.icon,
            color: draft.color,
            schedule: draft.schedule,
          },
        },
      });
      setAnnouncement(t("announce.habitUpdated", { name: draft.name }));
      setDialog(null);
    } else {
      dispatch({ type: "ADD_HABIT", payload: { ...draft, today } });
      setAnnouncement(t("announce.habitCreated", { name: draft.name }));
      setDialog(null);
      // Saving a new habit returns to Today, where it lands at the end of the pending group.
      setView({ kind: "today" });
    }
  };

  const editingHabit = dialog?.habitId ? (habits.find((habit) => habit.id === dialog.habitId) ?? null) : null;
  const editingHasCheckIns = editingHabit
    ? checkIns.some((checkIn) => checkIn.habitId === editingHabit.id)
    : false;
  const editingEarliestCheckIn = editingHabit
    ? checkIns
        .filter((checkIn) => checkIn.habitId === editingHabit.id)
        .reduce<string | null>(
          (earliest, checkIn) => (earliest === null || checkIn.date < earliest ? checkIn.date : earliest),
          null,
        )
    : null;

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-paper text-ink transition-colors">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-paper" aria-hidden="true">
        <div className="absolute inset-0 bg-grain opacity-[0.03] mix-blend-multiply dark:opacity-[0.05]" />
      </div>

      <div
        className={[
          "relative mx-auto w-full px-4 py-5 sm:px-6 sm:py-6",
          view.kind === "detail" ? "max-w-[880px]" : "max-w-[720px]",
        ].join(" ")}
      >
        {view.kind === "detail" && selectedHabit ? (
          <HabitDetail
            key={selectedHabit.id}
            habitId={selectedHabit.id}
            onBack={() => {
              if (detailOrigin === "archived") backToArchivedList();
              else setView({ kind: "today" });
            }}
            onEdit={openEditHabit}
            onDeleted={handleDeleted}
            onAnnounce={setAnnouncement}
          />
        ) : (
          <TodayView
            onOpenHabit={(habitId) => openHabit(habitId, "today")}
            onNewHabit={openNewHabit}
            onOpenSettings={openSettingsFromToday}
          />
        )}
      </div>

      {dialog && (
        <HabitDialog
          key={dialog.habitId ?? "new"}
          initialHabit={editingHabit}
          hasCheckIns={editingHasCheckIns}
          earliestCheckInDate={editingEarliestCheckIn}
          today={today}
          onClose={closeDialog}
          onSubmit={submitHabit}
        />
      )}

      {settingsOpen && (
        <Settings
          initialView={settingsInitialView}
          onClose={() => setSettingsOpen(false)}
          onOpenArchivedHabit={(habitId) => openHabit(habitId, "archived")}
          onImported={() => {
            setSettingsOpen(false);
            setView({ kind: "today" });
          }}
          onAnnounce={setAnnouncement}
        />
      )}

      <CloudSyncDialog onAnnounce={setAnnouncement} />
      <StorageWarning />

      <div aria-live="polite" role="status" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <HabitsProvider>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </HabitsProvider>
  );
}
