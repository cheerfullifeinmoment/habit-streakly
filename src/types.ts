export type Language = "en" | "zh";

export type Theme = "light" | "dark" | "system";

export type ThemePalette = "seal" | "indigo" | "pine" | "plum" | "ochre" | "slate" | "rose";

export type HabitColor =
  | "persimmon"
  | "ochre"
  | "moss"
  | "teal"
  | "indigo"
  | "plum"
  | "rose"
  | "amber"
  | "pine"
  | "sky"
  | "violet"
  | "slate";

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
  | "bike"
  | "apple"
  | "bath"
  | "bed"
  | "brain"
  | "brush"
  | "camera"
  | "feather"
  | "flame"
  | "glass-water"
  | "guitar"
  | "languages"
  | "leaf"
  | "medal"
  | "notebook"
  | "palette"
  | "pill"
  | "plane"
  | "smile"
  | "sparkles"
  | "timer"
  | "trophy"
  | "wallet"
  | "activity"
  | "book-heart";

export type Schedule =
  | { type: "daily" }
  | { type: "weekly"; timesPerWeek: number }
  | { type: "interval"; everyDays: number };

export type ScheduleType = Schedule["type"];

export type HabitStatus = "active" | "archived";

export interface Habit {
  id: string;
  name: string;
  /** Optional personal notes. */
  notes?: string;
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
  /** Optional for backwards compatibility with documents created before palettes existed. */
  palette?: ThemePalette;
}

export interface PersistedState {
  version: 1;
  habits: Habit[];
  checkIns: CheckIn[];
  settings: Settings;
}

export interface HabitDraft {
  name: string;
  notes?: string;
  icon: HabitIcon;
  color: HabitColor;
  schedule: Schedule;
  /** Optional start date (today or later) chosen while creating a habit. */
  startDate?: string;
}

export interface HabitPatch {
  name?: string;
  /** Empty string clears the notes. */
  notes?: string;
  startDate?: string;
  icon?: HabitIcon;
  color?: HabitColor;
  schedule?: Schedule;
}
