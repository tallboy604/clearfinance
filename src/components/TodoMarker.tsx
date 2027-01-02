interface TodoBadgeProps {
  label?: string;
  title?: string;
  compactOnMobile?: boolean;
}

export function TodoBadge({
  label = "Todo",
  title = "Needs data input",
  compactOnMobile = false,
}: TodoBadgeProps) {
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70 leading-none shrink-0"
    >
      <span
        className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
        aria-hidden="true"
      />
      <span className={compactOnMobile ? "hidden sm:inline" : undefined}>
        {label}
      </span>
    </span>
  );
}

export type MarkerTone = "amber" | "rose";

interface TodoDotProps {
  tone?: MarkerTone;
  ring?: boolean;
  title?: string;
  className?: string;
}

export function TodoDot({
  tone = "amber",
  ring = true,
  title,
  className = "",
}: TodoDotProps) {
  const colorClass = tone === "rose" ? "bg-rose-500" : "bg-amber-500";
  const ringClass = ring ? "ring-2 ring-white dark:ring-[#13191D]" : "";
  return (
    <span
      title={title}
      aria-hidden={title ? undefined : true}
      className={`w-2 h-2 rounded-full shrink-0 ${colorClass} ${ringClass} ${className}`}
    />
  );
}
