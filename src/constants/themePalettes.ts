import type { TranslationKey } from "../i18n/translations";
import type { ThemePalette } from "../types";

export interface ThemePalettePreview {
  lightPaper: string;
  lightAccent: string;
  darkPaper: string;
  darkAccent: string;
}

export interface ThemePaletteOption {
  id: ThemePalette;
  labelKey: TranslationKey;
  preview: ThemePalettePreview;
}

export const THEME_PALETTES: readonly ThemePaletteOption[] = [
  {
    id: "seal",
    labelKey: "palette.seal",
    preview: { lightPaper: "#f6f1e8", lightAccent: "#b84525", darkPaper: "#171512", darkAccent: "#f19a76" },
  },
  {
    id: "indigo",
    labelKey: "palette.indigo",
    preview: { lightPaper: "#eef1f6", lightAccent: "#3d5f8a", darkPaper: "#11161f", darkAccent: "#8fb6e8" },
  },
  {
    id: "pine",
    labelKey: "palette.pine",
    preview: { lightPaper: "#eef3ee", lightAccent: "#2f6b5a", darkPaper: "#111a16", darkAccent: "#7db8a3" },
  },
  {
    id: "plum",
    labelKey: "palette.plum",
    preview: { lightPaper: "#f4eef2", lightAccent: "#7a4a76", darkPaper: "#181216", darkAccent: "#d0a0cc" },
  },
  {
    id: "ochre",
    labelKey: "palette.ochre",
    preview: { lightPaper: "#f7f1e2", lightAccent: "#9a6b1f", darkPaper: "#1b1710", darkAccent: "#d9b26a" },
  },
  {
    id: "slate",
    labelKey: "palette.slate",
    preview: { lightPaper: "#f0f2f5", lightAccent: "#40597a", darkPaper: "#11161c", darkAccent: "#9bb4d4" },
  },
  {
    id: "rose",
    labelKey: "palette.rose",
    preview: { lightPaper: "#f7eef0", lightAccent: "#b04a62", darkPaper: "#1b1316", darkAccent: "#e39baf" },
  },
];

export const DEFAULT_THEME_PALETTE: ThemePalette = "seal";

export function isThemePalette(value: unknown): value is ThemePalette {
  return typeof value === "string" && THEME_PALETTES.some((palette) => palette.id === value);
}
