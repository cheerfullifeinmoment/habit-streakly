import {
  Archive,
  Check,
  ChevronRight,
  Download,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { THEME_PALETTES } from "../constants/themePalettes";
import { useHabits } from "../hooks/useHabits";
import { useStaticWebAuthUser } from "../hooks/useStaticWebAuth";
import { useTheme } from "../hooks/useTheme";
import type { TranslationKey } from "../i18n/translations";
import { translate } from "../i18n/translations";
import { useI18n } from "../i18n/useI18n";
import { parseImport } from "../store/storage";
import type { CloudSyncStatus as CloudSyncStatusValue } from "../store/cloudSync";
import type { Language, PersistedState, Theme } from "../types";
import { downloadBackup } from "../utils/backupFile";
import { formatFullDate } from "../utils/dateFormat";
import { formatSchedule } from "../utils/scheduleText";
import { ConfirmDialog } from "./ConfirmDialog";
import { HabitIcon } from "./HabitIcon";
import { Sheet } from "./Sheet";

interface SettingsProps {
  initialView?: "main" | "archived";
  onClose: () => void;
  onOpenArchivedHabit: (habitId: string) => void;
  onImported?: () => void;
  onAnnounce: (message: string) => void;
}

const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const THEME_OPTIONS: readonly { id: Theme; labelKey: TranslationKey }[] = [
  { id: "light", labelKey: "settings.theme.light" },
  { id: "dark", labelKey: "settings.theme.dark" },
  { id: "system", labelKey: "settings.theme.system" },
];

const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

const SYNC_LONG_KEYS: Record<CloudSyncStatusValue, TranslationKey> = {
  checking: "sync.long.checking",
  saving: "sync.long.saving",
  synced: "sync.long.synced",
  localOnly: "sync.long.localOnly",
  offline: "sync.long.offline",
  conflict: "sync.long.conflict",
  error: "sync.long.error",
};

function summarizeDocument(doc: PersistedState, language: Language): string {
  const habitKey: TranslationKey = doc.habits.length === 1 ? "unit.habit.one" : "unit.habit.other";
  const checkInKey: TranslationKey =
    doc.checkIns.length === 1 ? "unit.checkIn.one" : "unit.checkIn.other";
  const habitsText = translate(language, habitKey, { count: doc.habits.length });
  const checkInsText = translate(language, checkInKey, { count: doc.checkIns.length });
  return language === "zh" ? `${habitsText}、${checkInsText}` : `${habitsText}, ${checkInsText}`;
}

export function Settings({
  initialView = "main",
  onClose,
  onOpenArchivedHabit,
  onImported,
  onAnnounce,
}: SettingsProps) {
  const { habits, today, dispatch, state, cloudSync } = useHabits();
  const { t, language, setLanguage } = useI18n();
  const { theme, palette, setTheme, setPalette } = useTheme();
  const user = useStaticWebAuthUser();

  const [view, setView] = useState<"main" | "archived">(initialView);
  const [pendingImport, setPendingImport] = useState<PersistedState | null>(null);
  const [notice, setNotice] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const archivedHabits = habits.filter((habit) => habit.status === "archived");
  const archivedCount = archivedHabits.length;

  const handleExport = () => {
    try {
      downloadBackup(state, today);
      setNotice({ kind: "info", text: t("settings.exportDone") });
      onAnnounce(t("announce.exported"));
    } catch {
      setNotice({ kind: "error", text: t("settings.exportError") });
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setNotice(null);
    setPendingImport(null);

    if (typeof file.size === "number" && file.size > MAX_BACKUP_BYTES) {
      setNotice({ kind: "error", text: t("settings.importTooLarge") });
      return;
    }

    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      setNotice({ kind: "error", text: t("settings.importInvalid") });
      return;
    }

    const result = parseImport(raw);
    if (result.ok) {
      setPendingImport(result.state);
      return;
    }
    if (result.reason === "version") {
      const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
      const version = record && "version" in record ? String(record.version) : "?";
      setNotice({ kind: "error", text: t("settings.importVersion", { version }) });
    } else {
      setNotice({ kind: "error", text: t("settings.importInvalid") });
    }
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    const nextLanguage = pendingImport.settings.language;
    const summary = summarizeDocument(pendingImport, nextLanguage);
    dispatch({ type: "IMPORT_STATE", payload: pendingImport });
    setPendingImport(null);
    onAnnounce(translate(nextLanguage, "settings.importDone", { summary }));
    onImported?.();
    // Let React commit the imported document, then run the same ETag/conflict flow.
    window.setTimeout(() => cloudSync.syncNow(), 50);
  };

  if (view === "archived") {
    return (
      <Sheet labelledBy="settings-archived-title" onClose={onClose} widthClassName="sm:max-w-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <button type="button" onClick={() => setView("main")} className="btn-secondary mb-4 px-3 py-1.5 text-xs">
              {t("settings.archivedBack")}
            </button>
            <h2 id="settings-archived-title" className="font-serif text-2xl font-semibold text-ink">
              {t("settings.archivedTitle", { count: archivedCount })}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="icon-button -mr-1 -mt-1"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {archivedCount === 0 ? (
          <p className="mt-5 rounded-2xl border border-line bg-paper px-4 py-4 text-sm text-muted">
            {t("settings.archivedNone")}
          </p>
        ) : (
          <div className="mt-5 space-y-2.5">
            {archivedHabits.map((habit) => (
              <button
                key={habit.id}
                type="button"
                onClick={() => onOpenArchivedHabit(habit.id)}
                aria-label={t("settings.archivedAria", { name: habit.name })}
                className="surface-card flex min-h-[56px] w-full items-center gap-3 p-3 text-left transition hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                <HabitIcon icon={habit.icon} color={habit.color} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{habit.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {formatSchedule(habit.schedule, t)}
                    {habit.archivedOn
                      ? ` · ${t("detail.archivedOn", { date: formatFullDate(habit.archivedOn, language) })}`
                      : ""}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </Sheet>
    );
  }

  return (
    <>
      <Sheet labelledBy="settings-title" onClose={onClose} widthClassName="sm:max-w-xl">
        <div className="flex items-start justify-between gap-3">
          <h2 id="settings-title" className="font-serif text-2xl font-semibold text-ink">
            {t("settings.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("settings.close")}
            className="icon-button -mr-1 -mt-1"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {notice && (
          <div
            role={notice.kind === "error" ? "alert" : "status"}
            className={[
              "mt-4 rounded-2xl border px-4 py-3 text-sm leading-relaxed",
              notice.kind === "error"
                ? "border-accent/45 bg-accent-soft/60 text-ink"
                : "border-line bg-paper text-muted",
            ].join(" ")}
          >
            {notice.text}
          </div>
        )}

        <section className="mt-5" aria-labelledby="settings-appearance">
          <h3 id="settings-appearance" className="text-sm font-semibold text-ink">
            {t("settings.appearanceTitle")}
          </h3>
          <p className="mt-1 text-xs text-muted">{t("settings.appearanceHelp")}</p>
          <div
            role="group"
            aria-labelledby="settings-appearance"
            className="mt-2 grid grid-cols-3 gap-1 rounded-2xl border border-line bg-paper p-1"
          >
            {THEME_OPTIONS.map((option) => {
              const Icon = THEME_ICONS[option.id];
              const selected = theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setTheme(option.id)}
                  className={[
                    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    selected ? "bg-surface text-ink shadow-paper" : "text-muted hover:text-ink",
                  ].join(" ")}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>

          <p id="settings-palette" className="mt-4 text-xs font-semibold text-ink">
            {t("settings.paletteTitle")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t("settings.paletteHelp")}</p>
          <div
            role="group"
            aria-labelledby="settings-palette"
            className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3"
          >
            {THEME_PALETTES.map((option) => {
              const selected = palette === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPalette(option.id)}
                  className={[
                    "rounded-xl border p-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                    selected
                      ? "border-accent bg-accent-soft/60"
                      : "border-line bg-paper/40 hover:border-ink/25 hover:bg-paper",
                  ].join(" ")}
                >
                  <span className="flex h-7 overflow-hidden rounded-lg border border-line/80" aria-hidden="true">
                    <span
                      className="flex flex-1 items-center justify-center"
                      style={{ backgroundColor: option.preview.lightPaper }}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: option.preview.lightAccent }}
                      />
                    </span>
                    <span
                      className="flex flex-1 items-center justify-center"
                      style={{ backgroundColor: option.preview.darkPaper }}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: option.preview.darkAccent }}
                      />
                    </span>
                  </span>
                  <span className="mt-1.5 flex items-center justify-between gap-1 text-xs font-semibold text-ink">
                    {t(option.labelKey)}
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-5" aria-labelledby="settings-language">
          <h3 id="settings-language" className="text-sm font-semibold text-ink">
            {t("settings.languageTitle")}
          </h3>
          <p className="mt-1 text-xs text-muted">{t("settings.languageHelp")}</p>
          <div
            role="group"
            aria-labelledby="settings-language"
            className="mt-2 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-paper p-1"
          >
            {(
              [
                { id: "zh", labelKey: "language.zh" },
                { id: "en", labelKey: "language.en" },
              ] as const
            ).map((option) => {
              const selected = language === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setLanguage(option.id)}
                  className={[
                    "min-h-[44px] rounded-xl px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    selected ? "bg-surface text-ink shadow-paper" : "text-muted hover:text-ink",
                  ].join(" ")}
                >
                  {t(option.labelKey)}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-5" aria-labelledby="settings-data">
          <h3 id="settings-data" className="text-sm font-semibold text-ink">
            {t("settings.dataTitle")}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t("settings.dataHelp")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={handleExport} className="btn-secondary">
              <Download className="h-4 w-4" aria-hidden="true" />
              {t("settings.export")}
            </button>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-secondary">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t("settings.import")}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
              data-testid="import-file-input"
              aria-label={t("settings.import")}
            />
          </div>
        </section>

        <section className="mt-5" aria-labelledby="settings-archived">
          <h3 id="settings-archived" className="text-sm font-semibold text-ink">
            {t("settings.archivedTitle", { count: archivedCount })}
          </h3>
          <button
            type="button"
            onClick={() => setView("archived")}
            className="surface-card mt-2 flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm font-medium text-ink transition hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <span className="flex items-center gap-2">
              <Archive className="h-4 w-4 text-muted" aria-hidden="true" />
              {t("settings.archivedOpen", { count: archivedCount })}
            </span>
            <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
          </button>
        </section>

        <section className="mt-5" aria-labelledby="settings-sync">
          <h3 id="settings-sync" className="text-sm font-semibold text-ink">
            {t("settings.syncTitle")}
          </h3>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{t(SYNC_LONG_KEYS[cloudSync.status])}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{t("settings.syncHelp")}</p>
            </div>
            <button type="button" onClick={cloudSync.syncNow} className="btn-secondary px-3 py-1.5 text-xs">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {t("settings.syncNow")}
            </button>
          </div>
        </section>

        {import.meta.env.PROD && (
          <section className="mt-5" aria-labelledby="settings-account">
            <h3 id="settings-account" className="text-sm font-semibold text-ink">
              {t("settings.accountTitle")}
            </h3>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3">
              {user?.userDetails && (
                <p className="min-w-0 truncate text-sm text-ink">
                  {t("settings.signedInAs", { name: user.userDetails })}
                </p>
              )}
              <a
                href="/.auth/logout?post_logout_redirect_uri=/auth/login.html"
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {t("settings.logout")}
              </a>
            </div>
          </section>
        )}

        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary">
            {t("settings.done")}
          </button>
        </div>
      </Sheet>

      <ConfirmDialog
        open={pendingImport !== null}
        title={t("settings.importTitle")}
        message={
          pendingImport
            ? t("settings.importSummary", { summary: summarizeDocument(pendingImport, language) })
            : ""
        }
        confirmLabel={t("settings.importConfirm")}
        onCancel={() => setPendingImport(null)}
        onConfirm={confirmImport}
      />
    </>
  );
}
