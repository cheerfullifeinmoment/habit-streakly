import type { HabitColor, HabitIcon as HabitIconId } from "../types";
import { getHabitIcon } from "../utils/habitRegistry";

interface HabitIconProps {
  icon: HabitIconId;
  color: HabitColor;
  size?: "md" | "lg";
  className?: string;
}

/** A habit's colored icon chip. Colors only identify habits; they never change the theme. */
export function HabitIcon({ icon, color, size = "md", className = "" }: HabitIconProps) {
  const { Icon } = getHabitIcon(icon);
  const dimension = size === "lg" ? "h-14 w-14 rounded-2xl" : "h-11 w-11 rounded-xl";
  const iconSize = size === "lg" ? "h-7 w-7" : "h-5 w-5";
  return (
    <span
      className={["inline-flex shrink-0 items-center justify-center", dimension, className].join(" ")}
      style={{ color: `var(--habit-color-${color})`, backgroundColor: `var(--habit-soft-${color})` }}
      aria-hidden="true"
    >
      <Icon className={iconSize} strokeWidth={1.8} />
    </span>
  );
}
