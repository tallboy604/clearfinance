import type { ReactNode } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { ReportPeriod } from '../utils/dateRange';
import { ReportPeriodSelector } from './ReportPeriodSelector';

interface ReportActionsBarProps {
  year?: number;
  availableYears: number[];
  onSelectYear?: (year: number) => void;
  yearAriaLabel?: string;
  period?: ReportPeriod;
  onChangePeriod?: (period: ReportPeriod) => void;
  hideScopeSelector?: boolean;
  transactionCount: number;
  uncategorizedCount: number;
  onGoToUncategorized?: () => void;
  summary?: ReactNode;
  copiedTsv: boolean;
  onCopyTsv: () => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
}

export function ReportActionsBar({
  year,
  availableYears,
  onSelectYear,
  yearAriaLabel = 'Select report year',
  period,
  onChangePeriod,
  hideScopeSelector = false,
  transactionCount,
  uncategorizedCount,
  onGoToUncategorized,
  summary,
  copiedTsv,
  onCopyTsv,
  onExportCsv,
  onExportPdf,
}: ReportActionsBarProps) {
  const isPeriodMode = !hideScopeSelector && Boolean(period && onChangePeriod);
  const showYearSelect = !hideScopeSelector && !isPeriodMode && Boolean(onSelectYear);

  return (
    <div className="space-y-2">
      <div
        className={`flex flex-col lg:flex-row lg:items-center gap-2 ${
          hideScopeSelector ? 'lg:justify-end' : 'lg:justify-between'
        }`}
      >
        {/* Report Scope: Period Selector or Year Selector + Counts */}
        {!hideScopeSelector && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 min-w-0 flex-1">
            {isPeriodMode && period && onChangePeriod ? (
              <ReportPeriodSelector
                period={period}
                availableYears={availableYears}
                onChangePeriod={onChangePeriod}
                ariaLabel={yearAriaLabel}
              />
            ) : showYearSelect ? (
              <select
                aria-label={yearAriaLabel}
                value={year}
                onChange={(e) => onSelectYear?.(Number(e.target.value))}
                className="shrink-0 min-h-[34px] bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            ) : null}

            {!isPeriodMode && (
              <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
                  {transactionCount.toLocaleString()} transaction
                  {transactionCount === 1 ? '' : 's'}
                </span>
                {uncategorizedCount > 0 && onGoToUncategorized ? (
                  <button
                    type="button"
                    onClick={onGoToUncategorized}
                    className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer whitespace-nowrap"
                    title="Review uncategorized transactions"
                  >
                    ({uncategorizedCount.toLocaleString()} uncategorized)
                  </button>
                ) : (
                  <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    ({uncategorizedCount.toLocaleString()} uncategorized)
                  </span>
                )}
                {summary && (
                  <span className="inline-flex items-baseline gap-1.5 text-slate-500 dark:text-slate-400">
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span>{summary}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Visually Separated Report Actions Toolbar */}
        <div
          role="group"
          aria-label="Report actions"
          className="inline-flex items-center gap-0.5 self-start sm:self-auto bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-800 rounded-lg p-1 shrink-0"
        >
          <span className="hidden md:inline-block px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none">
            Actions
          </span>
          <span
            aria-hidden="true"
            className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5"
          />

          <button
            type="button"
            onClick={onCopyTsv}
            aria-label={copiedTsv ? 'Copied for Sheets' : 'Copy for Sheets'}
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            {copiedTsv ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="sm:hidden text-emerald-700 dark:text-emerald-400">Copied</span>
                <span className="hidden sm:inline text-emerald-700 dark:text-emerald-400">
                  Copied for Sheets
                </span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span className="sm:hidden">Copy</span>
                <span className="hidden sm:inline">Copy for Sheets</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            aria-label="Export CSV"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="sm:hidden">CSV</span>
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            aria-label="Export PDF"
            className="min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-50 hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">Export PDF</span>
          </button>
        </div>
      </div>

      {isPeriodMode && (
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
            {transactionCount.toLocaleString()} transaction
            {transactionCount === 1 ? '' : 's'}
          </span>
          {uncategorizedCount > 0 && onGoToUncategorized ? (
            <button
              type="button"
              onClick={onGoToUncategorized}
              className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer whitespace-nowrap"
              title="Review uncategorized transactions"
            >
              ({uncategorizedCount.toLocaleString()} uncategorized)
            </button>
          ) : (
            <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
              ({uncategorizedCount.toLocaleString()} uncategorized)
            </span>
          )}
          {summary && (
            <span className="inline-flex items-baseline gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span>{summary}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
