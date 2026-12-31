import type { Language } from "../types";

export const DEFAULT_LANGUAGE: Language = "en";

/** Chinese for zh / zh-CN / zh-TW… browser locales; English otherwise. */
export function detectLanguage(): Language {
  try {
    if (typeof navigator !== "undefined") {
      const candidate = navigator.languages?.[0] ?? navigator.language;
      if (typeof candidate === "string" && candidate.toLowerCase().startsWith("zh")) return "zh";
    }
  } catch {
    // Fall through to the default when the browser blocks locale access.
  }
  return DEFAULT_LANGUAGE;
}
