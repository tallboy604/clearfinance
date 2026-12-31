import {
  formatYearMonthShort,
  getPeriodEndYm,
  getPresetPeriod,
  getSelectableYears,
  matchReportPreset,
  parseYearMonth,
  type ReportPeriod,
  type ReportPeriodPreset,
  toYearMonth,
} from "../utils/dateRange";
import { MONTH_NAMES } from "../utils/defaults";

interface ReportPeriodSelectorProps {
  period: ReportPeriod;
  availableYears: number[];
  onChangePeriod: (next: ReportPeriod) => void;
  ariaLabel?: string;
}

const PRESET_OPTIONS: Array<{
  id: ReportPeriodPreset;
  label: string;
  shortLabel: string;
}> = [
  { id: "last-12", label: "Last 12 months", shortLabel: "Last 12m" },
  { id: "ytd", label: "Year to date", shortLabel: "YTD" },
  {
    id: "last-calendar-year",
    label: "Last calendar year",
    shortLabel: "Last year",
  },
];

export function ReportPeriodSelector({
  period,
  availableYears,
  onChangePeriod,
  ariaLabel = "Select report date range",
}: ReportPeriodSelectorProps) {
  const parsed = parseYearMonth(period.startYm) ?? {
    year: new Date().getFullYear(),
    monthIdx: 0,
  };
  const endYm = getPeriodEndYm(period);
  const activePreset = matchReportPreset(period);
  const yearOptions = getSelectableYears(availableYears, [parsed.year]);

  const handleStartMonthChange = (monthIdx: number) => {
    onChangePeriod({
      startYm: toYearMonth(parsed.year, monthIdx),
      monthCount: period.monthCount,
    });
  };

  const handleStartYearChange = (year: number) => {
    onChangePeriod({
      startYm: toYearMonth(year, parsed.monthIdx),
      monthCount: period.monthCount,
    });
  };

  const handleMonthCountChange = (monthCount: number) => {
    onChangePeriod({
      startYm: period.startYm,
      monthCount,
    });
  };

  return (
    <fieldset
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-2 border-0 p-0 m-0 min-w-0"
    >
      {/* Preset Shortcuts */}
      <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg">
        {PRESET_OPTIONS.map((preset) => {
          const isActive = activePreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangePeriod(getPresetPeriod(preset.id))}
              aria-pressed={isActive}
              className={`min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? "bg-white dark:bg-[#1B2329] text-slate-900 dark:text-slate-100 shadow-xs font-semibold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <span className="sm:hidden">{preset.shortLabel}</span>
              <span className="hidden sm:inline">{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Start Month + Start Year + Month Count */}
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <div className="inline-flex items-center bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden shadow-2xs">
          <span className="pl-2 pr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            From
          </span>
          <select
            aria-label="Start month"
            value={parsed.monthIdx}
            onChange={(e) => handleStartMonthChange(Number(e.target.value))}
            className="min-h-[32px] bg-transparent pl-0.5 pr-1 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-50 dark:focus:bg-slate-800/60 cursor-pointer"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option
                key={name}
                value={idx}
                className="bg-white dark:bg-[#161D22]"
              >
                {name}
              </option>
            ))}
          </select>
          <span
            className="w-px h-4 bg-slate-200 dark:bg-slate-700"
            aria-hidden="true"
          />
          <select
            aria-label="Start year"
            value={parsed.year}
            onChange={(e) => handleStartYearChange(Number(e.target.value))}
            className="min-h-[32px] bg-transparent pl-1.5 pr-2 py-1 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-50 dark:focus:bg-slate-800/60 cursor-pointer"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y} className="bg-white dark:bg-[#161D22]">
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex items-center bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden shadow-2xs">
          <span className="pl-2 pr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            For
          </span>
          <select
            aria-label="Number of months"
            value={period.monthCount}
            onChange={(e) => handleMonthCountChange(Number(e.target.value))}
            className="min-h-[32px] bg-transparent pl-0.5 pr-2 py-1 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-50 dark:focus:bg-slate-800/60 cursor-pointer"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n} className="bg-white dark:bg-[#161D22]">
                {n} {n === 1 ? "month" : "months"}
              </option>
            ))}
          </select>
        </div>

        {period.monthCount > 1 && (
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
            → {formatYearMonthShort(endYm)}
          </span>
        )}
      </div>
    </fieldset>
  );
}
