import { canAddCheckIn, canRemoveCheckIn } from "../domain/rules";
import { useToasts } from "../components/toastContext";
import { useI18n } from "../i18n/useI18n";
import { formatShortDate } from "../utils/dateFormat";
import { createId } from "../utils/ids";
import { useHabits } from "./useHabits";

/**
 * Adds or removes a check-in immediately (local-first) and shows a 5-second
 * Undo toast. Undo restores the exact record, including its id and createdAt.
 */
export function useCheckInActions() {
  const { habits, checkIns, today, dispatch } = useHabits();
  const { t, language } = useI18n();
  const { pushUndo } = useToasts();

  const checkIn = (habitId: string, date: string): boolean => {
    const habit = habits.find((entry) => entry.id === habitId);
    const check = canAddCheckIn(habit, checkIns, date, today);
    if (!check.ok) return false;
    const id = createId();
    dispatch({
      type: "ADD_CHECK_IN",
      payload: { habitId, date, today, id, createdAt: new Date().toISOString() },
    });
    pushUndo(t("toast.checkedIn"), () => {
      dispatch({ type: "REMOVE_CHECK_IN", payload: { id } });
    });
    return true;
  };

  const removeCheckIn = (checkInId: string): boolean => {
    const check = canRemoveCheckIn(habits, checkIns, checkInId);
    if (!check.ok) return false;
    const checkIn = checkIns.find((entry) => entry.id === checkInId);
    if (!checkIn) return false;
    dispatch({ type: "REMOVE_CHECK_IN", payload: { id: checkInId } });
    pushUndo(t("toast.removed", { date: formatShortDate(checkIn.date, language) }), () => {
      dispatch({
        type: "ADD_CHECK_IN",
        payload: {
          habitId: checkIn.habitId,
          date: checkIn.date,
          today,
          id: checkIn.id,
          createdAt: checkIn.createdAt,
        },
      });
    });
    return true;
  };

  return { checkIn, removeCheckIn };
}
