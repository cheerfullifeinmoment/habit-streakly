import { useEffect, useState } from "react";
import { msUntilNextLocalMidnight, todayLocal } from "../domain/dates";

/**
 * The local calendar day, kept fresh while the page stays open: a timer fires
 * right after local midnight, and visibility/focus changes re-read the clock
 * immediately (e.g. after returning from background or changing timezone).
 */
export function useToday(): string {
  const [today, setToday] = useState<string>(() => todayLocal());

  useEffect(() => {
    let midnightTimer: number | null = null;

    const refresh = () => {
      const next = todayLocal();
      setToday((previous) => (previous === next ? previous : next));
    };

    const scheduleMidnight = () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      midnightTimer = window.setTimeout(() => {
        refresh();
        scheduleMidnight();
      }, msUntilNextLocalMidnight() + 250);
    };

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      refresh();
      scheduleMidnight();
    };
    const handleFocus = () => refresh();

    scheduleMidnight();
    // A low-frequency fallback also catches clock/timezone changes while visible.
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      if (midnightTimer !== null) window.clearTimeout(midnightTimer);
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return today;
}
