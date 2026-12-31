import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { useCloudSync } from "../hooks/useCloudSync";
import { useToday } from "../hooks/useToday";
import { HabitsContext, type HabitsContextValue } from "./context";
import { reducer } from "./reducer";
import { loadState, saveState } from "./storage";

export function HabitsProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadState());
  const today = useToday();
  const [storageError, setStorageError] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const { status: cloudStatus, conflict: cloudConflict, resolveConflict, syncNow } = useCloudSync(state, dispatch);

  useEffect(() => {
    // Every mutation is written to localStorage immediately; only cloud pushes debounce.
    setStorageError(!saveState(state));
  }, [state]);

  useEffect(() => {
    // Flush the latest snapshot before the tab is hidden or closed.
    const flush = () => {
      saveState(stateRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const value = useMemo<HabitsContextValue>(
    () => ({
      habits: state.habits,
      checkIns: state.checkIns,
      settings: state.settings,
      today,
      storageError,
      cloudSync: { status: cloudStatus, conflict: cloudConflict, resolveConflict, syncNow },
      dispatch,
      state,
    }),
    [state, today, storageError, cloudStatus, cloudConflict, resolveConflict, syncNow],
  );

  return <HabitsContext.Provider value={value}>{children}</HabitsContext.Provider>;
}
