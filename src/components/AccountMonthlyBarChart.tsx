import { useMemo, useState } from 'react';
import { AccountType } from '../types/finance';
import { formatCompactAxis, niceCeiling } from '../utils/chartHelpers';
import { MonthSlot } from '../utils/dateRange';
import {
  formatCurrency,
  FULL_MONTH_NAMES,
  getAccountTypeLabel,
  MONTH_NAMES,
} from '../utils/defaults';
import { AccountTypeIcon } from './AccountTypeIcon';

export interface AccountBarChartRow {
  account: string;
  monthCredits: number[];
  monthDebits: number[];
  monthCounts: number[];
  yearTotal: number;
  txCount: number;
  inflows: number;
  outflows: number;
}

interface AccountMonthlyBarChartProps {
  year: number;
  periodLabel?: string;
  monthSlots?: MonthSlot[];
  rows: AccountBarChartRow[];
  closedAccounts: string[];
  accountTypes: Record<string, AccountType>;
  currency: string;
  onSelectAccountMonth: (account: string, monthIdx: number | null) => void;
}



const Y_TICKS = [1, 0];

interface SingleAccountChartCardProps {
  periodLabel: string;
  slots: MonthSlot[];
  row: AccountBarChartRow;
  isClosed: boolean;
  accountType?: AccountType;
  currency: string;
  onSelectAccountMonth: (account: string, monthIdx: number | null) => void;
}

function SingleAccountChartCard({
  periodLabel,
  slots,
  row,
  isClosed,
  accountType,
  currency,
  onSelectAccountMonth,
}: SingleAccountChartCardProps) {
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [hoveredSeries, setHoveredSeries] = useState<'credit' | 'debit' | null>(null);

  const maxScale = useMemo(() => {
    let rawMax = 0;
    for (let i = 0; i < slots.length; i += 1) {
      if ((row.monthCredits[i] ?? 0) > rawMax) rawMax = row.monthCredits[i] ?? 0;
      if ((row.monthDebits[i] ?? 0) > rawMax) rawMax = row.monthDebits[i] ?? 0;
    }
    return niceCeiling(rawMax);
  }, [row.monthCredits, row.monthDebits, slots.length]);

  const fmt = (val: number, showPlus = false) =>
    formatCurrency(val, currency, { wholeDollars: true, showPlus });

  const typeLabel = getAccountTypeLabel(accountType);
  const inspectCredit = hoveredMonth !== null ? row.monthCredits[hoveredMonth] ?? 0 : row.inflows;
  const inspectDebit = hoveredMonth !== null ? row.monthDebits[hoveredMonth] ?? 0 : row.outflows;
  const inspectNet = hoveredMonth !== null ? inspectCredit - inspectDebit : row.yearTotal;
  const inspectCount = hoveredMonth !== null ? row.monthCounts[hoveredMonth] ?? 0 : row.txCount;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-3.5 space-y-2.5 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectAccountMonth(row.account, null)}
          className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
        >
          <AccountTypeIcon type={accountType} />
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
            <span className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
              {row.account}
            </span>
            {typeLabel && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                {typeLabel}
              </span>
            )}
            {isClosed && (
              <span className="text-[10px] font-medium font-sans px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
                Closed
              </span>
            )}
          </div>
        </button>

        <div className="text-[11px] font-mono tabular-nums text-right shrink-0 pt-0.5">
          {hoveredMonth !== null ? (
            <span className="font-sans font-semibold text-slate-700 dark:text-slate-300">
              {slots[hoveredMonth]?.fullLabel}
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              {row.txCount.toLocaleString()} tx
            </span>
          )}
        </div>
      </div>

      {/* Side-by-side Bar Chart + Legend */}
      {row.txCount === 0 ? (
        <div className="h-16 flex items-center justify-center text-xs text-slate-400">
          No transactions in {periodLabel}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch flex-1">
          {/* Grouped Credit vs Debit Vertical Bar Chart (Jan–Dec) */}
          <div className="sm:col-span-8 flex gap-1.5 min-h-[108px] pt-0.5">
            {/* Y-Axis Labels */}
            <div className="w-8 sm:w-9 flex flex-col justify-between items-end pr-0.5 text-[9px] sm:text-[10px] tracking-tight sm:tracking-normal font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 select-none pb-5">
              {Y_TICKS.map((ratio) => (
                <span key={ratio} className="leading-none whitespace-nowrap">
                  {formatCompactAxis(maxScale * ratio, currency)}
                </span>
              ))}
            </div>

            {/* Plot Area */}
            <div className="flex-1 min-w-0 relative min-h-[108px]">
              {/* Horizontal Gridlines */}
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
                {Y_TICKS.map((ratio) => (
                  <div
                    key={ratio}
                    className={`w-full border-t ${
                      ratio === 0
                        ? 'border-slate-300 dark:border-slate-700'
                        : 'border-dashed border-slate-200/80 dark:border-slate-800'
                    }`}
                  />
                ))}
              </div>

              {/* Month Groups (Credit & Debit Side-by-Side) */}
              <div className="absolute inset-x-0 top-0 bottom-5 z-10 flex items-end gap-0.5 sm:gap-1">
                {slots.map((slot, mIdx) => {
                  const cr = row.monthCredits[mIdx] ?? 0;
                  const dr = row.monthDebits[mIdx] ?? 0;
                  const count = row.monthCounts[mIdx] ?? 0;
                  const crPct =
                    maxScale > 0 && cr > 0.004
                      ? Math.max(2, Math.min(100, (cr / maxScale) * 100))
                      : 0;
                  const drPct =
                    maxScale > 0 && dr > 0.004
                      ? Math.max(2, Math.min(100, (dr / maxScale) * 100))
                      : 0;
                  const isHovered = hoveredMonth === mIdx;

                  return (
                    <button
                      key={slot.ym}
                      type="button"
                      disabled={count === 0}
                      onMouseEnter={() => setHoveredMonth(mIdx)}
                      onMouseLeave={() => setHoveredMonth(null)}
                      onClick={() => count > 0 && onSelectAccountMonth(row.account, mIdx)}
                      title={`${slot.fullLabel} · ${row.account} — Credit: ${fmt(cr)}, Debit: ${fmt(dr)}`}
                      className={`flex-1 h-full flex flex-col items-center justify-end min-w-0 relative group ${
                        count > 0 ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {/* Column hover backdrop */}
                      {isHovered && (
                        <div className="pointer-events-none absolute inset-x-[-2px] inset-y-0 rounded-t-md bg-slate-100/80 dark:bg-slate-800/50 -z-10" />
                      )}

                      {/* Paired Bars: Credit (left) & Debit (right) */}
                      <div className="w-full h-full flex items-end justify-center gap-[1px] sm:gap-[2px] px-[1px]">
                        <div
                          style={{ height: `${crPct}%` }}
                          className={`flex-1 max-w-[12px] rounded-t-xs bg-emerald-600 dark:bg-emerald-500 transition-all duration-150 ${
                            isHovered ? 'brightness-110' : ''
                          } ${hoveredSeries === 'debit' ? 'opacity-25' : 'opacity-100'}`}
                        />
                        <div
                          style={{ height: `${drPct}%` }}
                          className={`flex-1 max-w-[12px] rounded-t-xs bg-rose-600 dark:bg-rose-500 transition-all duration-150 ${
                            isHovered ? 'brightness-110' : ''
                          } ${hoveredSeries === 'credit' ? 'opacity-25' : 'opacity-100'}`}
                        />
                      </div>

                      {/* Month Label */}
                      <span
                        className={`h-5 flex items-center text-[9px] sm:text-[10px] font-medium shrink-0 leading-none translate-y-5 absolute bottom-0 whitespace-nowrap ${
                          isHovered
                            ? 'text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span className="sm:hidden">{slot.compactLabel}</span>
                        <span className="hidden sm:inline">{MONTH_NAMES[slot.monthIdx]}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right-Side Interactive Legend */}
          <div className="sm:col-span-4 flex flex-col justify-center bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 rounded-lg p-2 space-y-1">
            <div className="flex items-center justify-between gap-1 px-1 pb-0.5 text-[10px] text-slate-400 dark:text-slate-500">
              <span className="font-medium truncate">
                {hoveredMonth !== null ? slots[hoveredMonth]?.fullLabel : `${periodLabel} Total`}
              </span>
              <span className="font-mono tabular-nums shrink-0">
                {inspectCount.toLocaleString()} tx
              </span>
            </div>

            <button
              type="button"
              onMouseEnter={() => setHoveredSeries('credit')}
              onMouseLeave={() => setHoveredSeries(null)}
              onClick={() => onSelectAccountMonth(row.account, null)}
              className={`w-full flex items-center justify-between gap-1.5 text-[11px] px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                hoveredSeries === 'credit'
                  ? 'bg-slate-200/80 dark:bg-slate-800 font-semibold'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 min-w-0">
                <span className="w-2 h-2 rounded-xs bg-emerald-600 dark:bg-emerald-500 shrink-0" />
                <span>Credit</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                {fmt(inspectCredit)}
              </span>
            </button>

            <button
              type="button"
              onMouseEnter={() => setHoveredSeries('debit')}
              onMouseLeave={() => setHoveredSeries(null)}
              onClick={() => onSelectAccountMonth(row.account, null)}
              className={`w-full flex items-center justify-between gap-1.5 text-[11px] px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                hoveredSeries === 'debit'
                  ? 'bg-slate-200/80 dark:bg-slate-800 font-semibold'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 min-w-0">
                <span className="w-2 h-2 rounded-xs bg-rose-600 dark:bg-rose-500 shrink-0" />
                <span>Debit</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400 shrink-0">
                {fmt(inspectDebit)}
              </span>
            </button>

            <div className="border-t border-slate-200/80 dark:border-slate-800 pt-1 px-1.5 flex items-center justify-between gap-1.5 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Net</span>
              <span
                className={`font-mono tabular-nums font-semibold shrink-0 ${
                  inspectNet > 0.004
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : inspectNet < -0.004
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {fmt(inspectNet, true)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountMonthlyBarChart({
  year,
  periodLabel,
  monthSlots,
  rows,
  closedAccounts,
  accountTypes,
  currency,
  onSelectAccountMonth,
}: AccountMonthlyBarChartProps) {
  const effectivePeriodLabel = periodLabel ?? String(year);
  const slots = useMemo<MonthSlot[]>(() => {
    if (monthSlots && monthSlots.length > 0) return monthSlots;
    return MONTH_NAMES.map((name, idx) => ({
      ym: `${year}-${String(idx + 1).padStart(2, '0')}`,
      year,
      monthIdx: idx,
      shortLabel: name,
      compactLabel: name[0],
      fullLabel: `${FULL_MONTH_NAMES[idx]} ${year}`,
    }));
  }, [monthSlots, year]);

  if (rows.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Credits vs Debits by Account ({effectivePeriodLabel})
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Monthly credit and debit bars for each account · Click any month or account header to inspect transactions
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {rows.map((row) => (
          <SingleAccountChartCard
            key={row.account}
            periodLabel={effectivePeriodLabel}
            slots={slots}
            row={row}
            isClosed={closedAccounts.includes(row.account)}
            accountType={accountTypes[row.account]}
            currency={currency}
            onSelectAccountMonth={onSelectAccountMonth}
          />
        ))}
      </div>
    </section>
  );
}
