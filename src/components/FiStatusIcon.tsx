import { Coffee, PartyPopper, ThumbsUp } from "lucide-react";

interface FiStatusIconProps {
  achieved: boolean;
  yearsUntilFi: number | null;
  isEmptyPlan?: boolean;
  className?: string;
}

/**
 * Subtle Lucide-style status indicator for FI Year KPI cards:
 * - Achieved: PartyPopper (emerald)
 * - Close (1–3 yrs): ThumbsUp (amber)
 * - Within 4–5 yrs: Coffee (sky)
 */
export function FiStatusIcon({
  achieved,
  yearsUntilFi,
  isEmptyPlan = false,
  className = "w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0",
}: FiStatusIconProps) {
  if (isEmptyPlan) return null;

  if (achieved || yearsUntilFi === 0) {
    return (
      <span
        className="inline-flex items-center text-emerald-600 dark:text-emerald-400 shrink-0"
        title="FI achieved"
      >
        <PartyPopper className={className} aria-label="FI achieved" />
      </span>
    );
  }

  if (yearsUntilFi !== null && yearsUntilFi <= 3) {
    return (
      <span
        className="inline-flex items-center text-amber-600 dark:text-amber-400 shrink-0"
        title={`Close — in ${yearsUntilFi} ${yearsUntilFi === 1 ? "year" : "years"}`}
      >
        <ThumbsUp
          className={className}
          aria-label="Close to FI (within 3 years)"
        />
      </span>
    );
  }

  if (yearsUntilFi !== null && yearsUntilFi <= 5) {
    return (
      <span
        className="inline-flex items-center text-sky-600 dark:text-sky-400 shrink-0"
        title={`Within 5 years (${yearsUntilFi} years)`}
      >
        <Coffee className={className} aria-label="Within 5 years of FI" />
      </span>
    );
  }

  return null;
}
