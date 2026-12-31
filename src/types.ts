export type Language = "en" | "zh";

export type Theme = "light" | "dark" | "system";

export type HabitColor = "persimmon" | "ochre" | "moss" | "teal" | "indigo" | "plum";

export type HabitIcon =
  | "book-open"
  | "dumbbell"
  | "droplet"
  | "moon"
  | "pencil"
  | "heart"
  | "footprints"
  | "salad"
  | "sun"
  | "coffee"
  | "music"
  | "code"
  | "bike";

export type Schedule =
  | { type: "daily" }
  | { type: "weekly"; timesPerWeek: number }
  | { type: "interval"; everyDays: number };

export type ScheduleType = Schedule["type"];

export type HabitStatus = "active" | "archived";

export interface Habit {
  id: string;
  name: string;
  icon: HabitIcon;
  color: HabitColor;
  schedule: Schedule;
  /** Local calendar day YYYY-MM-DD on which the habit was created. Never user-editable. */
  startDate: string;
  status: HabitStatus;
  /** Present only when status is "archived". */
  archivedOn?: string;
  createdAt: string;
}

export interface CheckIn {
  id: string;
  habitId: string;
  /** Local calendar day YYYY-MM-DD. At most one check-in per habit per date. */
  date: string;
  createdAt: string;
}

export interface Settings {
  language: Language;
  theme: Theme;
}

export interface PersistedState {
  version: 1;
  habits: Habit[];
  checkIns: CheckIn[];
  settings: Settings;
}

export interface HabitDraft {
  name: string;
  icon: HabitIcon;
  color: HabitColor;
  schedule: Schedule;
  /** Optional start date (today or later) chosen while creating a habit. */
  startDate?: string;
}

export interface HabitPatch {
  name?: string;
  icon?: HabitIcon;
  color?: HabitColor;
  schedule?: Schedule;
}
