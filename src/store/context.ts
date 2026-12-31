import { createContext, type Dispatch } from "react";
import type { CheckIn, Habit, PersistedState, Settings } from "../types";
import type { CloudSyncState } from "./cloudSync";
import type { HabitAction } from "./reducer";

export interface HabitsContextValue {
  habits: Habit[];
  checkIns: CheckIn[];
  settings: Settings;
  /** Local calendar day YYYY-MM-DD, refreshed at midnight and when the page becomes visible. */
  today: string;
  /** True when the last attempt to persist state to localStorage failed. */
  storageError: boolean;
  cloudSync: CloudSyncState;
  dispatch: Dispatch<HabitAction>;
  /** Full document, handy for export. */
  state: PersistedState;
}

export const HabitsContext = createContext<HabitsContextValue | null>(null);
