import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "Segoe UI",
          "-apple-system",
          "PingFang SC",
          "Microsoft YaHei",
          "system-ui",
          "sans-serif",
        ],
        serif: [
          "Iowan Old Style",
          "Palatino",
          "Palatino Linotype",
          "Georgia",
          "Noto Serif SC",
          "Songti SC",
          "STSong",
          "SimSun",
          "serif",
        ],
      },
      colors: {
        paper: "rgb(var(--paper) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        "accent-strong": "rgb(var(--accent-strong) / <alpha-value>)",
        "accent-soft": "rgb(var(--accent-soft) / <alpha-value>)",
        "accent-ink": "rgb(var(--accent-ink) / <alpha-value>)",
      },
      boxShadow: {
        paper: "0 18px 40px -30px rgba(38, 34, 29, 0.35), 0 1px 2px rgba(38, 34, 29, 0.05)",
        "paper-lg": "0 34px 70px -40px rgba(38, 34, 29, 0.45), 0 3px 8px rgba(38, 34, 29, 0.06)",
        modal: "0 30px 80px -36px rgba(20, 16, 12, 0.55)",
      },
    },
  },
  plugins: [],
} satisfies Config;
