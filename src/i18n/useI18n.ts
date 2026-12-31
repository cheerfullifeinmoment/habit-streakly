import { useContext } from "react";
import { HabitsContext } from "../store/context";
import type { Language } from "../types";
import { detectLanguage } from "./detectLanguage";
import { translate, type TranslationKey } from "./translations";

export type CountUnit = "habit" | "checkIn";

export function useI18n() {
  const context = useContext(HabitsContext);
  const language: Language = context?.settings.language ?? detectLanguage();

  const t = (key: TranslationKey, params?: Record<string, string | number>) => translate(language, key, params);

  const formatCount = (unit: CountUnit, value: number) => {
    const singular = unit === "habit" ? "unit.habit.one" : "unit.checkIn.one";
    const plural = unit === "habit" ? "unit.habit.other" : "unit.checkIn.other";
    return translate(language, value === 1 ? singular : plural, { count: value });
  };

  const setLanguage = (next: Language) => {
    context?.dispatch({ type: "SET_LANGUAGE", payload: { language: next } });
  };

  return { language, t, formatCount, setLanguage };
}
