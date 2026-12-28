import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { FireAssumptions, FireExpenseWorksheet } from '../types/fire';
import { formatCompactAxis, niceCeiling } from '../utils/chartHelpers';
import { formatCurrency } from '../utils/defaults';
import {
  buildAnnualExpenseTimeline,
  summarizeExpenseWorksheet,
} from '../utils/fireExpenseWorksheet';
import { computeAnnualTax } from '../utils/fireTax';

const PRESET_HORIZONS = [10, 15, 20, 30] as const;
type HorizonChoice = 'full' | (typeof PRESET_HORIZONS)[number];

const COLOR_REGULAR = '#3B82F6'; // blue-500
const COLOR_INFREQUENT = '#F59E0B'; // amber-500
const COLOR_TAX = '#E11D48'; // rose-600

interface ExpenseTimelineChartProps {
  worksheet: FireExpenseWorksheet;
  taxRatePct: number;
  assumptions?: FireAssumptions;
  annualIncome?: number;
  currency: string;
  fullHorizonYears?: number;
  onSelectYear?: (year: number) => void;
}

export function ExpenseTimelineChart({
  worksheet,
  taxRatePct,
  assumptions,
  annualIncome = 0,
  currency,
  fullHorizonYears = 40,
  onSelectYear,
}: ExpenseTimelineChartProps) {
  const [horizonChoice, setHorizonChoice] = useState<HorizonChoice>('full');
  const [includeTax, setIncludeTax] = useState<boolean>(true);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [pinnedYear, setPinnedYear] = useState<number | null>(null);

  const resolvedFullHorizon = Math.max(1, Math.round(fullHorizonYears));
  const horizonOptions = useMemo<HorizonChoice[]>(
    () => [...PRESET_HORIZONS.filter((yr) => yr < resolvedFullHorizon), 'full'],
    [resolvedFullHorizon]
  );
  const horizonYears =
    horizonChoice === 'full'
      ? resolvedFullHorizon
      : Math.min(horizonChoice, resolvedFullHorizon);

  const safeTaxRatePct = Math.min(75, Math.max(0, Number.isFinite(taxRatePct) ? taxRatePct : 0));
  const startYear = useMemo(() => new Date().getFullYear(), []);

  const summary = useMemo(
    () =>
      summarizeExpenseWorksheet(worksheet, {
        currentYear: startYear,
        lifespanYears: resolvedFullHorizon,
      }),
    [resolvedFullHorizon, startYear, worksheet]
  );

  const points = useMemo(
    () =>
      buildAnnualExpenseTimeline(
        worksheet,
        startYear,
        horizonYears,
        safeTaxRatePct,
        assumptions ? { assumptions, annualIncome } : undefined
      ),
    [annualIncome, assumptions, horizonYears, safeTaxRatePct, startYear, worksheet]
  );

  const baselineTaxCalc = useMemo(
    () =>
      assumptions
        ? computeAnnualTax(assumptions, annualIncome, summary.combinedAnnualExpenses, 1)
        : null,
    [annualIncome, assumptions, summary.combinedAnnualExpenses]
  );
  const effectiveBaselineRatePct = baselineTaxCalc ? baselineTaxCalc.effectiveRatePct : safeTaxRatePct;
  const hasConfiguredTax =
    effectiveBaselineRatePct > 0 || points.some((pt) => pt.taxTotal > 0);
  const showTax = includeTax && hasConfiguredTax;

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const amortizedTaxAmount = useMemo(() => {
    if (!showTax) return 0;
    if (baselineTaxCalc) return baselineTaxCalc.taxReal;
    return summary.combinedAnnualExpenses * (safeTaxRatePct / 100);
  }, [baselineTaxCalc, safeTaxRatePct, showTax, summary.combinedAnnualExpenses]);

  const amortizedBaseline = summary.combinedAnnualExpenses + amortizedTaxAmount;

  const getPointTotal = (pt: (typeof points)[number]) =>
    showTax ? pt.totalWithTax : pt.preTaxTotal;

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    let peak = points[0];
    let lowest = points[0];
    let sum = 0;
    let spikeYears = 0;
    for (const pt of points) {
      const total = getPointTotal(pt);
      sum += total;
      if (total > getPointTotal(peak)) peak = pt;
      if (total < getPointTotal(lowest)) lowest = pt;
      if (pt.infrequentTotal > 0) spikeYears += 1;
    }
    return {
      peak,
      peakTotal: getPointTotal(peak),
      lowest,
      lowestTotal: getPointTotal(lowest),
      average: sum / points.length,
      spikeYears,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, showTax]);

  const maxVal = useMemo(() => {
    const rawMax = Math.max(
      amortizedBaseline,
      ...points.map((pt) => getPointTotal(pt)),
      0
    );
    return niceCeiling(rawMax * 1.12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amortizedBaseline, points, showTax]);

  const hasData = maxVal > 0 && points.some((pt) => getPointTotal(pt) > 0);

  // SVG Geometry
  const width = 920;
  const height = 276;
  const pad = { top: 20, right: 16, bottom: 38, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const yOf = (val: number) => pad.top + plotH - (maxVal > 0 ? (val / maxVal) * plotH : 0);
  const baseY = pad.top + plotH;

  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(18, Math.max(3, slotW * 0.54));
  const barRadius = barW < 6 ? 1 : 2;
  const labelStep =
    points.length > 45
      ? 5
      : points.length > 25
      ? 4
      : points.length > 16
      ? 3
      : points.length > 10
      ? 2
      : 1;

  const activeYear = hoveredYear ?? pinnedYear ?? stats?.peak.year ?? null;
  const activePoint =
    activeYear !== null ? points.find((pt) => pt.year === activeYear) ?? null : null;

  const baselineY = yOf(amortizedBaseline);
  const hasInfrequentInHorizon = points.some((pt) => pt.infrequentTotal > 0);

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Annual Expenses Over Time
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Actual non-amortized infrequent expenses shown in the years they occur (today&apos;s {currency}).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasConfiguredTax && (
            <button
              type="button"
              onClick={() => setIncludeTax((prev) => !prev)}
              aria-pressed={includeTax}
              className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                includeTax
                  ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {includeTax ? `Incl. Tax (${effectiveBaselineRatePct.toFixed(1)}%)` : 'Excl. Tax'}
            </button>
          )}

          <div
            role="group"
            aria-label="Chart time horizon"
            className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800"
          >
            {horizonOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setHorizonChoice(opt);
                  setPinnedYear(null);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  horizonChoice === opt
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {opt === 'full' ? `Full (${resolvedFullHorizon} yr)` : `${opt} yr`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!hasData || !stats ? (
        <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Add active regular or infrequent expenses to visualize annual outlays over time.
        </div>
      ) : (
        <div className="p-4 space-y-3">
          {/* Concise Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div
              onClick={() => onSelectYear?.(stats.lowest.year)}
              className={`rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-3 py-2 ${
                onSelectYear ? 'cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 transition-colors' : ''
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Lowest Year
              </p>
              <p className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                {fmt(stats.lowestTotal)}
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  ({stats.lowest.year})
                </span>
              </p>
            </div>

            <div
              onClick={() => onSelectYear?.(stats.peak.year)}
              className={`rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-3 py-2 ${
                onSelectYear ? 'cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 transition-colors' : ''
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Peak Year
              </p>
              <p className="font-mono tabular-nums text-sm font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                {fmt(stats.peakTotal)}
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  ({stats.peak.year})
                </span>
              </p>
            </div>

            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {horizonYears}-Yr Actual Avg
              </p>
              <p className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                {fmt(stats.average)}
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  vs {fmt(amortizedBaseline)} amort.
                </span>
              </p>
            </div>
          </div>

          {/* Stacked Bar Chart */}
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={`w-full h-auto select-none ${points.length > 30 ? 'min-w-[600px]' : 'min-w-[540px]'}`}
              role="img"
              aria-label={`Projected annual expenses over ${horizonYears} years with non-amortized infrequent expenses`}
              onMouseLeave={() => setHoveredYear(null)}
            >
              {/* Grid lines + Y-axis labels */}
              {yTicks.map((t) => {
                const val = maxVal * t;
                const y = yOf(val);
                return (
                  <g key={t}>
                    <line
                      x1={pad.left}
                      x2={width - pad.right}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      strokeWidth={t === 0 ? 0.75 : 0.6}
                      strokeDasharray={t === 0 ? undefined : '3 3'}
                      className={
                        t === 0
                          ? 'text-slate-300 dark:text-slate-700'
                          : 'text-slate-200 dark:text-slate-800'
                      }
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
                    >
                      {formatCompactAxis(val, currency)}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {points.map((pt, idx) => {
                const cx = pad.left + slotW * idx + slotW / 2;
                const x = cx - barW / 2;
                const isActive = activePoint?.year === pt.year;
                const isDimmed = hoveredYear !== null && hoveredYear !== pt.year;

                const regH = maxVal > 0 ? (pt.regularTotal / maxVal) * plotH : 0;
                const infH = maxVal > 0 ? (pt.infrequentTotal / maxVal) * plotH : 0;
                const taxH = showTax && maxVal > 0 ? (pt.taxTotal / maxVal) * plotH : 0;

                const regY = baseY - regH;
                const infY = regY - infH;
                const taxY = infY - taxH;

                const isLast = idx === points.length - 1;
                const distFromLastTick = idx % labelStep;
                const showLabel =
                  distFromLastTick === 0 || (isLast && distFromLastTick >= Math.ceil(labelStep / 2));

                return (
                  <g
                    key={pt.year}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredYear(pt.year)}
                    onClick={() => {
                      if (onSelectYear) {
                        onSelectYear(pt.year);
                      } else {
                        setPinnedYear((prev) => (prev === pt.year ? null : pt.year));
                      }
                    }}
                    style={{ opacity: isDimmed ? 0.55 : 1, transition: 'opacity 120ms ease' }}
                  >
                    {/* Hover column highlight */}
                    {isActive && (
                      <rect
                        x={pad.left + slotW * idx + 1}
                        y={pad.top}
                        width={Math.max(0, slotW - 2)}
                        height={plotH}
                        rx={4}
                        className="fill-slate-100/80 dark:fill-slate-800/45"
                      />
                    )}

                    {/* Invisible full-column hit target */}
                    <rect
                      x={pad.left + slotW * idx}
                      y={pad.top}
                      width={slotW}
                      height={plotH + pad.bottom}
                      fill="transparent"
                    />

                    {/* Regular annual segment */}
                    {regH > 0 && (
                      <rect
                        x={x}
                        y={regY}
                        width={barW}
                        height={regH}
                        rx={infH <= 0 && taxH <= 0 ? barRadius : 0}
                        fill={COLOR_REGULAR}
                      />
                    )}

                    {/* Non-amortized infrequent segment */}
                    {infH > 0 && (
                      <rect
                        x={x}
                        y={infY}
                        width={barW}
                        height={infH}
                        rx={taxH <= 0 ? barRadius : 0}
                        fill={COLOR_INFREQUENT}
                      />
                    )}

                    {/* Tax segment */}
                    {taxH > 0 && (
                      <rect
                        x={x}
                        y={taxY}
                        width={barW}
                        height={taxH}
                        rx={barRadius}
                        fill={COLOR_TAX}
                      />
                    )}

                    {/* Year X-axis label */}
                    {showLabel && (
                      <text
                        x={cx}
                        y={baseY + 15}
                        textAnchor="middle"
                        className={`text-[9px] font-mono ${
                          isActive
                            ? 'fill-slate-900 dark:fill-slate-50 font-bold'
                            : 'fill-slate-500 dark:fill-slate-400'
                        }`}
                      >
                        {pt.year}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Amortized annual baseline dashed line */}
              {hasInfrequentInHorizon && amortizedBaseline > 0 && (
                <g pointerEvents="none">
                  <line
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={baselineY}
                    y2={baselineY}
                    stroke="currentColor"
                    strokeWidth={1}
                    strokeDasharray="4 3"
                    className="text-slate-600 dark:text-slate-300"
                  />
                </g>
              )}
            </svg>
          </div>

          {/* Active Year Detail Readout */}
          {activePoint && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/55 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 text-xs">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                    {activePoint.year}
                  </span>
                  {activePoint.year === stats.peak.year && stats.peak.infrequentTotal > 0 && (
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      Peak year
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Regular {fmt(activePoint.regularTotal)}
                    {activePoint.infrequentTotal > 0 && (
                      <>
                        {' · '}
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Infrequent {fmt(activePoint.infrequentTotal)}
                        </span>
                      </>
                    )}
                    {showTax && <> · Tax {fmt(activePoint.taxTotal)}</>}
                  </span>
                </div>

                {activePoint.infrequentItems.length > 0 ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      Due in {activePoint.year}:
                    </span>{' '}
                    {activePoint.infrequentItems
                      .map((item) => `${item.name} (${fmt(item.amount)})`)
                      .join(' · ')}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    No infrequent expenses scheduled in {activePoint.year}. Hover or click any spike bar to inspect.
                  </p>
                )}
              </div>

              <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">
                  {fmt(getPointTotal(activePoint))}
                </p>
                {hasInfrequentInHorizon && (
                  <p
                    className={`text-[10px] font-medium ${
                      getPointTotal(activePoint) > amortizedBaseline + 0.5
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {getPointTotal(activePoint) >= amortizedBaseline ? '+' : '-'}
                    {fmt(Math.abs(getPointTotal(activePoint) - amortizedBaseline))} vs amort.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: COLOR_REGULAR }}
                />
                Regular annual
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: COLOR_INFREQUENT }}
                />
                Infrequent (actual)
              </span>
              {showTax && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COLOR_TAX }}
                  />
                  Income tax
                </span>
              )}
              {hasInfrequentInHorizon && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-0 border-t-2 border-dashed border-slate-600 dark:border-slate-300 shrink-0" />
                  Amortized avg ({fmt(amortizedBaseline)})
                </span>
              )}
            </div>

            {hasInfrequentInHorizon && (
              <span className="font-mono tabular-nums text-[10px]">
                {stats.spikeYears} of {horizonYears} yr{horizonYears === 1 ? '' : 's'} with infrequent outlays
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
