import { Plus } from "lucide-react";
import emptyStamp from "../assets/empty-stamp.svg";
import { useI18n } from "../i18n/useI18n";

interface EmptyStateProps {
  onNewHabit: () => void;
}

/** Empty Today state: local SVG seal illustration, one line, one primary action. */
export function EmptyState({ onNewHabit }: EmptyStateProps) {
  const { t } = useI18n();
  return (
    <div className="surface-card mt-6 flex flex-col items-center justify-center px-6 py-12 text-center">
      <img src={emptyStamp} alt="" className="h-auto w-full max-w-[16rem]" aria-hidden="true" />
      <p className="mt-4 font-serif text-xl font-semibold text-ink">{t("today.empty.text")}</p>
      <button type="button" onClick={onNewHabit} className="btn-primary mt-6">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t("today.empty.cta")}
      </button>
    </div>
  );
}
