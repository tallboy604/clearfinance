import type React from "react";
import { formatCompactAxis } from "../utils/chartHelpers";
import type { MonthSlot } from "../utils/dateRange";
import { FULL_MONTH_NAMES, MONTH_NAMES } from "../utils/defaults";

const Y_TICKS = [1, 0];

export function resolveYearMonthSlots(
  year: number,
  monthSlots?: MonthSlot[],
): MonthSlot[] {
  if (monthSlots && monthSlots.length > 0) return monthSlots;
  return MONTH_NAMES.map((name, idx) => ({
    ym: `${year}-${String(idx + 1).padStart(2, "0")}`,
    year,
    monthIdx: idx,
    shortLabel: name,
    compactLabel: name[0],
    fullLabel: `${FULL_MONTH_NAMES[idx]} ${year}`,
  }));
}

export function MonthlyBarPlot({
  colSpanClassName,
  maxScale,
  currency,
  children,
}: {
  colSpanClassName: string;
  maxScale: number;
  currency: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`${colSpanClassName} flex gap-1.5 min-h-[108px] pt-0.5`}>
      <div className="w-8 sm:w-9 flex flex-col justify-between items-end pr-0.5 text-[9px] sm:text-[10px] tracking-tight sm:tracking-normal font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 select-none pb-5">
        {Y_TICKS.map((ratio) => (
          <span key={ratio} className="leading-none whitespace-nowrap">
            {formatCompactAxis(maxScale * ratio, currency)}
          </span>
        ))}
      </div>

      <div className="flex-1 min-w-0 relative min-h-[108px]">
        <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
          {Y_TICKS.map((ratio) => (
            <div
              key={ratio}
              className={`w-full border-t ${
                ratio === 0
                  ? "border-slate-300 dark:border-slate-700"
                  : "border-dashed border-slate-200/80 dark:border-slate-800"
              }`}
            />
          ))}
        </div>

        <div className="absolute inset-x-0 top-0 bottom-5 z-10 flex items-end gap-0.5 sm:gap-1">
          {children}
        </div>
      </div>
    </div>
  );
}
