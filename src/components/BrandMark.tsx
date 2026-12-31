import brandSeal from "../assets/brand-seal.svg";
import { useI18n } from "../i18n/useI18n";

interface BrandMarkProps {
  className?: string;
}

/** Serif wordmark with the local seal mark. */
export function BrandMark({ className = "" }: BrandMarkProps) {
  const { t } = useI18n();
  return (
    <span
      className={[
        "inline-flex items-center gap-2 font-serif text-lg font-semibold leading-none tracking-tight text-ink",
        className,
      ].join(" ")}
    >
      <img src={brandSeal} alt="" className="h-6 w-6 shrink-0" aria-hidden="true" />
      <span>{t("brand.name")}</span>
    </span>
  );
}
