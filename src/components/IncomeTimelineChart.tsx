import React, { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { FireIncomeWorksheet } from '../types/fire';
import { formatCompactAxis, niceCeiling } from '../utils/chartHelpers';
import { formatCurrency } from '../utils/defaults';
import { buildAnnualIncomeTimeline } from '../utils/fireIncomeWorksheet';

const PRESET_HORIZONS = [10, 15, 20, 30] as const;
type HorizonChoice = 'full' | (typeof PRESET_HORIZONS)[number];

const COLOR_EMPLOYMENT = '#2563EB'; // blue-600
const COLOR_CPP = '#10B981'; // emerald-500
const COLOR_OAS = '#14B8A6'; // teal-500
const COLOR_OTHER_PENSION = '#8B5CF6'; // violet-500
const COLOR_WINDFALL = '#F59E0B'; // amber-500

interface IncomeTimelineChartProps {
  worksheet: FireIncomeWorksheet;
  currentAge: number;
  retirementAge?: number;
  inflationRatePct: number;
  fullHorizonYears: number;
  currency: string;
  onSelectYear?: (year: number) => void;
}

export function IncomeTimelineChart({
  worksheet,
  currentAge,
  retirementAge,
  inflationRatePct,
  fullHorizonYears,
  currency,
  onSelectYear,
}: IncomeTimelineChartProps) {
  const [horizonChoice, setHorizonChoice] = useState<HorizonChoice>('full');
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

  const startYear = useMemo(() => new Date().getFullYear(), []);

  const points = useMemo(
    () =>
      buildAnnualIncomeTimeline(worksheet, startYear, horizonYears, {
        currentAge,
        retirementAge,
        inflationRatePct: 0,
      }),
    [currentAge, horizonYears, retirementAge, startYear, worksheet]
  );

  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    let peak = points[0];
    let lowest = points[0];
    let sum = 0;
    let hasEmployment = false;
    let hasCpp = false;
    let hasOas = false;
    let hasOtherPension = false;
    let hasWindfalls = false;

    for (const pt of points) {
      sum += pt.totalIncome;
      if (pt.totalIncome > peak.totalIncome) peak = pt;
      if (pt.totalIncome < lowest.totalIncome) lowest = pt;
      if (pt.employmentTotal > 0) hasEmployment = true;
      if (pt.cppTotal > 0) hasCpp = true;
      if (pt.oasTotal > 0) hasOas = true;
      if (pt.otherPensionTotal > 0) hasOtherPension = true;
      if (pt.windfallTotal > 0) hasWindfalls = true;
    }

    return {
      starting: points[0],
      peak,
      lowest,
      average: sum / points.length,
      hasEmployment,
      hasCpp,
      hasOas,
      hasOtherPension,
      hasWindfalls,
    };
  }, [points]);

  const maxVal = useMemo(() => {
    const rawMax = Math.max(...points.map((pt) => pt.totalIncome), 0);
    return niceCeiling(rawMax * 1.12);
  }, [points]);

  const hasData = maxVal > 0 && points.some((pt) => pt.totalIncome > 0);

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

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Annual Income Over Time
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Employment, CPP, OAS, other pensions, and windfalls over your planning horizon ({currency}, excluding inflation).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Income chart time horizon"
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
          Add active employment streams, pension benefits, or windfalls to visualize annual income over time.
        </div>
      ) : (
        <div className="p-4 space-y-3">
          {/* Concise Summary Strip */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
            <div
              onClick={() => onSelectYear?.(stats.starting.year)}
              className={`rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0 ${
                onSelectYear ? 'cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 transition-colors' : ''
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Starting Year
              </p>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5 truncate">
                {fmt(stats.starting.totalIncome)}
                <span className="hidden sm:inline text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  ({stats.starting.year})
                </span>
              </p>
              <p className="sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {stats.starting.year}
              </p>
            </div>

            <div
              onClick={() => onSelectYear?.(stats.peak.year)}
              className={`rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0 ${
                onSelectYear ? 'cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 transition-colors' : ''
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                Peak Year
              </p>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                {fmt(stats.peak.totalIncome)}
                <span className="hidden sm:inline text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  ({stats.peak.year})
                </span>
              </p>
              <p className="sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {stats.peak.year}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                {horizonYears}-Yr Average
              </p>
              <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5 truncate">
                {fmt(stats.average)}
                <span className="hidden sm:inline text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                  min {fmt(stats.lowest.totalIncome)} ({stats.lowest.year})
                </span>
              </p>
              <p className="sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 truncate">
                min {formatCompactAxis(stats.lowest.totalIncome, currency)}
              </p>
            </div>
          </div>

          {/* Stacked Bar Chart */}
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={`w-full h-auto select-none ${points.length > 30 ? 'min-w-[600px]' : 'min-w-[540px]'}`}
              role="img"
              aria-label={`Projected annual income over ${horizonYears} years`}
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

                const empH = maxVal > 0 ? (pt.employmentTotal / maxVal) * plotH : 0;
                const cppH = maxVal > 0 ? (pt.cppTotal / maxVal) * plotH : 0;
                const oasH = maxVal > 0 ? (pt.oasTotal / maxVal) * plotH : 0;
                const othH = maxVal > 0 ? (pt.otherPensionTotal / maxVal) * plotH : 0;
                const wfH = maxVal > 0 ? (pt.windfallTotal / maxVal) * plotH : 0;

                const empY = baseY - empH;
                const cppY = empY - cppH;
                const oasY = cppY - oasH;
                const othY = oasY - othH;
                const wfY = othY - wfH;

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

                    {/* Employment segment */}
                    {empH > 0 && (
                      <rect
                        x={x}
                        y={empY}
                        width={barW}
                        height={empH}
                        rx={cppH <= 0 && oasH <= 0 && othH <= 0 && wfH <= 0 ? barRadius : 0}
                        fill={COLOR_EMPLOYMENT}
                      />
                    )}

                    {/* CPP segment */}
                    {cppH > 0 && (
                      <rect
                        x={x}
                        y={cppY}
                        width={barW}
                        height={cppH}
                        rx={oasH <= 0 && othH <= 0 && wfH <= 0 ? barRadius : 0}
                        fill={COLOR_CPP}
                      />
                    )}

                    {/* OAS segment */}
                    {oasH > 0 && (
                      <rect
                        x={x}
                        y={oasY}
                        width={barW}
                        height={oasH}
                        rx={othH <= 0 && wfH <= 0 ? barRadius : 0}
                        fill={COLOR_OAS}
                      />
                    )}

                    {/* Other Pensions segment */}
                    {othH > 0 && (
                      <rect
                        x={x}
                        y={othY}
                        width={barW}
                        height={othH}
                        rx={wfH <= 0 ? barRadius : 0}
                        fill={COLOR_OTHER_PENSION}
                      />
                    )}

                    {/* One-time Windfalls segment */}
                    {wfH > 0 && (
                      <rect
                        x={x}
                        y={wfY}
                        width={barW}
                        height={wfH}
                        rx={barRadius}
                        fill={COLOR_WINDFALL}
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
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Age {activePoint.primaryAge}
                  </span>
                  {activePoint.year === stats.peak.year && stats.peak.totalIncome > 0 && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Peak year
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {[
                      activePoint.employmentTotal > 0
                        ? `Employment ${fmt(activePoint.employmentTotal)}`
                        : null,
                      activePoint.cppTotal > 0 ? `CPP ${fmt(activePoint.cppTotal)}` : null,
                      activePoint.oasTotal > 0 ? `OAS ${fmt(activePoint.oasTotal)}` : null,
                      activePoint.otherPensionTotal > 0
                        ? `Other ${fmt(activePoint.otherPensionTotal)}`
                        : null,
                      activePoint.windfallTotal > 0
                        ? `Windfalls ${fmt(activePoint.windfallTotal)}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>

                {activePoint.items.length > 0 ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      Active in {activePoint.year}:
                    </span>{' '}
                    {activePoint.items
                      .map((item) => `${item.name} (${fmt(item.amount)})`)
                      .join(' · ')}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    No active income in {activePoint.year}. Hover or click any bar to inspect.
                  </p>
                )}
              </div>

              <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">
                  {fmt(activePoint.totalIncome)}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {activePoint.items.length} active stream{activePoint.items.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {stats.hasEmployment && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COLOR_EMPLOYMENT }}
                  />
                  Employment
                </span>
              )}
              {stats.hasCpp && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COLOR_CPP }}
                  />
                  CPP
                </span>
              )}
              {stats.hasOas && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COLOR_OAS }}
                  />
                  OAS
                </span>
              )}
              {stats.hasOtherPension && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COLOR_OTHER_PENSION }}
                  />
                  Other pensions
                </span>
              )}
              {stats.hasWindfalls && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: COLOR_WINDFALL }}
                  />
                  Windfalls
                </span>
              )}
            </div>

            <span className="font-mono tabular-nums text-[10px]">
              Age {currentAge} to {currentAge + horizonYears - 1}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
