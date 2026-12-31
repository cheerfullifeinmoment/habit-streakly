import {
  Activity,
  Apple,
  Bath,
  Bed,
  Bike,
  BookHeart,
  BookOpen,
  Brain,
  Brush,
  Camera,
  Code,
  Coffee,
  Droplet,
  Dumbbell,
  Feather,
  Flame,
  Footprints,
  GlassWater,
  Guitar,
  Heart,
  Languages,
  Leaf,
  Medal,
  Moon,
  Music,
  Notebook,
  Palette,
  Pencil,
  Pill,
  Plane,
  Salad,
  Smile,
  Sparkles,
  Sun,
  Timer,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { TranslationKey } from "../i18n/translations";
import type { HabitColor, HabitIcon } from "../types";

export interface HabitIconOption {
  id: HabitIcon;
  labelKey: TranslationKey;
  Icon: LucideIcon;
}

export const HABIT_ICONS: readonly HabitIconOption[] = [
  { id: "book-open", labelKey: "icon.book-open", Icon: BookOpen },
  { id: "dumbbell", labelKey: "icon.dumbbell", Icon: Dumbbell },
  { id: "droplet", labelKey: "icon.droplet", Icon: Droplet },
  { id: "moon", labelKey: "icon.moon", Icon: Moon },
  { id: "pencil", labelKey: "icon.pencil", Icon: Pencil },
  { id: "heart", labelKey: "icon.heart", Icon: Heart },
  { id: "footprints", labelKey: "icon.footprints", Icon: Footprints },
  { id: "salad", labelKey: "icon.salad", Icon: Salad },
  { id: "sun", labelKey: "icon.sun", Icon: Sun },
  { id: "coffee", labelKey: "icon.coffee", Icon: Coffee },
  { id: "music", labelKey: "icon.music", Icon: Music },
  { id: "code", labelKey: "icon.code", Icon: Code },
  { id: "bike", labelKey: "icon.bike", Icon: Bike },
  { id: "apple", labelKey: "icon.apple", Icon: Apple },
  { id: "bath", labelKey: "icon.bath", Icon: Bath },
  { id: "bed", labelKey: "icon.bed", Icon: Bed },
  { id: "brain", labelKey: "icon.brain", Icon: Brain },
  { id: "brush", labelKey: "icon.brush", Icon: Brush },
  { id: "camera", labelKey: "icon.camera", Icon: Camera },
  { id: "feather", labelKey: "icon.feather", Icon: Feather },
  { id: "flame", labelKey: "icon.flame", Icon: Flame },
  { id: "glass-water", labelKey: "icon.glass-water", Icon: GlassWater },
  { id: "guitar", labelKey: "icon.guitar", Icon: Guitar },
  { id: "languages", labelKey: "icon.languages", Icon: Languages },
  { id: "leaf", labelKey: "icon.leaf", Icon: Leaf },
  { id: "medal", labelKey: "icon.medal", Icon: Medal },
  { id: "notebook", labelKey: "icon.notebook", Icon: Notebook },
  { id: "palette", labelKey: "icon.palette", Icon: Palette },
  { id: "pill", labelKey: "icon.pill", Icon: Pill },
  { id: "plane", labelKey: "icon.plane", Icon: Plane },
  { id: "smile", labelKey: "icon.smile", Icon: Smile },
  { id: "sparkles", labelKey: "icon.sparkles", Icon: Sparkles },
  { id: "timer", labelKey: "icon.timer", Icon: Timer },
  { id: "trophy", labelKey: "icon.trophy", Icon: Trophy },
  { id: "wallet", labelKey: "icon.wallet", Icon: Wallet },
  { id: "activity", labelKey: "icon.activity", Icon: Activity },
  { id: "book-heart", labelKey: "icon.book-heart", Icon: BookHeart },
];

export const DEFAULT_HABIT_ICON: HabitIcon = "book-open";

const ICON_IDS = new Set<string>(HABIT_ICONS.map((option) => option.id));

export function isHabitIcon(value: unknown): value is HabitIcon {
  return typeof value === "string" && ICON_IDS.has(value);
}

export function getHabitIcon(id: HabitIcon): HabitIconOption {
  return HABIT_ICONS.find((option) => option.id === id) ?? HABIT_ICONS[0];
}

export interface HabitColorOption {
  id: HabitColor;
  labelKey: TranslationKey;
  hex: string;
  softHex: string;
  darkHex: string;
  darkSoftHex: string;
}

export const HABIT_COLORS: readonly HabitColorOption[] = [
  {
    id: "persimmon",
    labelKey: "color.persimmon",
    hex: "#B84525",
    softHex: "rgba(184, 69, 37, 0.12)",
    darkHex: "#F19A76",
    darkSoftHex: "rgba(241, 154, 118, 0.16)",
  },
  {
    id: "ochre",
    labelKey: "color.ochre",
    hex: "#9A6B1F",
    softHex: "rgba(154, 107, 31, 0.13)",
    darkHex: "#D9B26A",
    darkSoftHex: "rgba(217, 178, 106, 0.16)",
  },
  {
    id: "moss",
    labelKey: "color.moss",
    hex: "#5B7A4B",
    softHex: "rgba(91, 122, 75, 0.14)",
    darkHex: "#A7C395",
    darkSoftHex: "rgba(167, 195, 149, 0.16)",
  },
  {
    id: "teal",
    labelKey: "color.teal",
    hex: "#2F7D78",
    softHex: "rgba(47, 125, 120, 0.13)",
    darkHex: "#7FC7C1",
    darkSoftHex: "rgba(127, 199, 193, 0.16)",
  },
  {
    id: "indigo",
    labelKey: "color.indigo",
    hex: "#4B5F91",
    softHex: "rgba(75, 95, 145, 0.13)",
    darkHex: "#A3B4DF",
    darkSoftHex: "rgba(163, 180, 223, 0.16)",
  },
  {
    id: "plum",
    labelKey: "color.plum",
    hex: "#7A4A76",
    softHex: "rgba(122, 74, 118, 0.13)",
    darkHex: "#C99BC5",
    darkSoftHex: "rgba(201, 155, 197, 0.16)",
  },
  {
    id: "rose",
    labelKey: "color.rose",
    hex: "#B65A6A",
    softHex: "rgba(182, 90, 106, 0.13)",
    darkHex: "#E59AA8",
    darkSoftHex: "rgba(229, 154, 168, 0.16)",
  },
  {
    id: "amber",
    labelKey: "color.amber",
    hex: "#B7791F",
    softHex: "rgba(183, 121, 31, 0.13)",
    darkHex: "#E0B15E",
    darkSoftHex: "rgba(224, 177, 94, 0.16)",
  },
  {
    id: "pine",
    labelKey: "color.pine",
    hex: "#2F6B5A",
    softHex: "rgba(47, 107, 90, 0.13)",
    darkHex: "#7DB8A3",
    darkSoftHex: "rgba(125, 184, 163, 0.16)",
  },
  {
    id: "sky",
    labelKey: "color.sky",
    hex: "#3E7EA6",
    softHex: "rgba(62, 126, 166, 0.13)",
    darkHex: "#84BDE0",
    darkSoftHex: "rgba(132, 189, 224, 0.16)",
  },
  {
    id: "violet",
    labelKey: "color.violet",
    hex: "#6D54A6",
    softHex: "rgba(109, 84, 166, 0.13)",
    darkHex: "#B8A5E3",
    darkSoftHex: "rgba(184, 165, 227, 0.16)",
  },
  {
    id: "slate",
    labelKey: "color.slate",
    hex: "#5D6672",
    softHex: "rgba(93, 102, 114, 0.13)",
    darkHex: "#A9B3C1",
    darkSoftHex: "rgba(169, 179, 193, 0.16)",
  },
];

export const DEFAULT_HABIT_COLOR: HabitColor = "persimmon";

const COLOR_IDS = new Set<string>(HABIT_COLORS.map((option) => option.id));

export function isHabitColor(value: unknown): value is HabitColor {
  return typeof value === "string" && COLOR_IDS.has(value);
}

export function getHabitColor(id: HabitColor): HabitColorOption {
  return HABIT_COLORS.find((option) => option.id === id) ?? HABIT_COLORS[0];
}

/** Inline style for a habit's icon chip. Colors only identify habits; they never change the theme. */
export function habitColorStyle(id: HabitColor): { color: string; backgroundColor: string } {
  const option = getHabitColor(id);
  return { color: `var(--habit-color-${option.id})`, backgroundColor: `var(--habit-soft-${option.id})` };
}
