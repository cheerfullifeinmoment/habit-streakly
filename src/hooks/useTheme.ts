import { useEffect, useState } from "react";
import { DEFAULT_THEME_PALETTE, isThemePalette } from "../constants/themePalettes";
import type { Theme } from "../types";
import type { ThemePalette } from "../types";
import { useHabits } from "./useHabits";

function getSystemTheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme() {
  const { settings, dispatch } = useHabits();
  const theme = settings.theme;
  const palette: ThemePalette = isThemePalette(settings.palette) ? settings.palette : DEFAULT_THEME_PALETTE;
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">(getSystemTheme);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  const resolvedTheme: "light" | "dark" = theme === "system" ? systemTheme : theme;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
  }, [palette]);

  const setTheme = (next: Theme) => dispatch({ type: "SET_THEME", payload: { theme: next } });
  const setPalette = (next: ThemePalette) => dispatch({ type: "SET_PALETTE", payload: { palette: next } });

  return { theme, resolvedTheme, palette, setTheme, setPalette };
}
