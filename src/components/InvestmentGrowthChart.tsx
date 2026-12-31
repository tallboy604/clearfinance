import { TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCompactAxis, niceCeiling } from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";

const PRESET_HORIZONS = [10, 15, 20, 30] as const;
type HorizonChoice = "full" | (typeof PRESET_HORIZONS)[number];

const COLOR_INVESTMENT_GROWTH = "#0EA5E9"; // sky-500

interface InvestmentGrowthChartProps {
  investmentGrowthByYear: Record<number, number>;
  currentAge: number;
  fullHorizonYears: number;
  currency: string;
}

interface InvestmentGrowthPoint {
  year: number;
  primaryAge: number;
  growth: number;
}

function getInvestmentLabelStep(pointCount: number): number {
  if (pointCount > 45) return 5;
  if (pointCount > 25) return 4;
  if (pointCount > 16) return 3;
  if (pointCount > 10) return 2;
  return 1;
}

function InvestmentGrowthSummaryStrip({
  stats,
  horizonYears,
  currency,
  fmt,
}: {
  stats: {
    starting: InvestmentGrowthPoint;
    peak: InvestmentGrowthPoint;
    lowest: InvestmentGrowthPoint;
    average: number;
  };
  horizonYears: number;
  currency: string;
  fmt: (val: number) => string;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
      <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          Starting Year
        </p>
        <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5 truncate">
          {fmt(stats.starting.growth)}
          <span className="hidden sm:inline text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
            ({stats.starting.year})
          </span>
        </p>
        <p className="sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
          {stats.starting.year}
        </p>
      </div>

      <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          Peak Year
        </p>
        <p className="font-mono tabular-nums text-xs sm:text-sm font-bold text-sky-700 dark:text-sky-400 mt-0.5 truncate">
          {fmt(stats.peak.growth)}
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
            min {fmt(stats.lowest.growth)} ({stats.lowest.year})
          </span>
        </p>
        <p className="sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 truncate">
          min {formatCompactAxis(stats.lowest.growth, currency)}
        </p>
      </div>
    </div>
  );
}

export function InvestmentGrowthChart({
  investmentGrowthByYear,
  currentAge,
  fullHorizonYears,
  currency,
}: InvestmentGrowthChartProps) {
  const [horizonChoice, setHorizonChoice] = useState<HorizonChoice>("full");
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [pinnedYear, setPinnedYear] = useState<number | null>(null);

  const resolvedFullHorizon = Math.max(1, Math.round(fullHorizonYears));
  const horizonOptions = useMemo<HorizonChoice[]>(
    () => [...PRESET_HORIZONS.filter((yr) => yr < resolvedFullHorizon), "full"],
    [resolvedFullHorizon],
  );
  const horizonYears =
    horizonChoice === "full"
      ? resolvedFullHorizon
      : Math.min(horizonChoice, resolvedFullHorizon);

  const startYear = useMemo(() => new Date().getFullYear(), []);

  const points = useMemo<InvestmentGrowthPoint[]>(() => {
    const out: InvestmentGrowthPoint[] = [];
    for (let i = 0; i < horizonYears; i++) {
      const year = startYear + i;
      out.push({
        year,
        primaryAge: currentAge + i,
        growth: Math.max(0, investmentGrowthByYear[year] ?? 0),
      });
    }
    return out;
  }, [currentAge, horizonYears, investmentGrowthByYear, startYear]);

  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    let peak = points[0];
    let lowest = points[0];
    let sum = 0;

    for (const pt of points) {
      sum += pt.growth;
      if (pt.growth > peak.growth) peak = pt;
      if (pt.growth < lowest.growth) lowest = pt;
    }

    return {
      starting: points[0],
      peak,
      lowest,
      average: sum / points.length,
    };
  }, [points]);

  const maxVal = useMemo(() => {
    const rawMax = Math.max(...points.map((pt) => pt.growth), 0);
    return niceCeiling(rawMax * 1.12);
  }, [points]);

  const hasData = maxVal > 0 && points.some((pt) => pt.growth > 0);

  // SVG Geometry matching IncomeTimelineChart
  const width = 920;
  const height = 276;
  const pad = { top: 20, right: 16, bottom: 38, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const yOf = (val: number) =>
    pad.top + plotH - (maxVal > 0 ? (val / maxVal) * plotH : 0);
  const baseY = pad.top + plotH;

  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(18, Math.max(3, slotW * 0.54));
  const barRadius = barW < 6 ? 1 : 2;
  const labelStep = getInvestmentLabelStep(points.length);

  const activeYear = hoveredYear ?? pinnedYear ?? stats?.peak.year ?? null;
  const activePoint =
    activeYear !== null
      ? (points.find((pt) => pt.year === activeYear) ?? null)
      : null;

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <TrendingUp className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Annual Investment Growth Over Time
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Projected annual portfolio growth over your planning horizon
              (today&apos;s {currency}).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <fieldset
            aria-label="Investment growth chart time horizon"
            className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 m-0"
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
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {opt === "full"
                  ? `Full (${resolvedFullHorizon} yr)`
                  : `${opt} yr`}
              </button>
            ))}
          </fieldset>
        </div>
      </div>

      {!hasData || !stats ? (
        <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Add portfolio assets or set an expected portfolio return rate to
          visualize projected investment growth.
        </div>
      ) : (
        <div className="p-4 space-y-3">
          <InvestmentGrowthSummaryStrip
            stats={stats}
            horizonYears={horizonYears}
            currency={currency}
            fmt={fmt}
          />

          {/* Bar Chart */}
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={`w-full h-auto select-none ${points.length > 30 ? "min-w-[600px]" : "min-w-[540px]"}`}
              role="img"
              aria-label={`Projected annual investment growth over ${horizonYears} years`}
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
                      strokeDasharray={t === 0 ? undefined : "3 3"}
                      className={
                        t === 0
                          ? "text-slate-300 dark:text-slate-700"
                          : "text-slate-200 dark:text-slate-800"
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
                const isDimmed =
                  hoveredYear !== null && hoveredYear !== pt.year;

                const invH = maxVal > 0 ? (pt.growth / maxVal) * plotH : 0;
                const invY = baseY - invH;

                const isLast = idx === points.length - 1;
                const distFromLastTick = idx % labelStep;
                const showLabel =
                  distFromLastTick === 0 ||
                  (isLast && distFromLastTick >= Math.ceil(labelStep / 2));

                return (
                  <g
                    key={pt.year}
                    role="menuitem"
                    tabIndex={0}
                    aria-label={`Year ${pt.year}: ${fmt(pt.growth)}`}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setHoveredYear(pt.year)}
                    onClick={() =>
                      setPinnedYear((prev) =>
                        prev === pt.year ? null : pt.year,
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setPinnedYear((prev) =>
                          prev === pt.year ? null : pt.year,
                        );
                      }
                    }}
                    style={{
                      opacity: isDimmed ? 0.55 : 1,
                      transition: "opacity 120ms ease",
                    }}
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

                    {/* Investment Growth Bar */}
                    {invH > 0 && (
                      <rect
                        x={x}
                        y={invY}
                        width={barW}
                        height={invH}
                        rx={barRadius}
                        fill={COLOR_INVESTMENT_GROWTH}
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
                            ? "fill-slate-900 dark:fill-slate-50 font-bold"
                            : "fill-slate-500 dark:fill-slate-400"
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
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/55 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                  {activePoint.year}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Age {activePoint.primaryAge}
                </span>
                {activePoint.year === stats.peak.year &&
                  stats.peak.growth > 0 && (
                    <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                      Peak year
                    </span>
                  )}
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Real annual portfolio investment growth
                </span>
              </div>

              <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">
                  {fmt(activePoint.growth)}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  projected growth
                </p>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: COLOR_INVESTMENT_GROWTH }}
                />
                Investment growth
              </span>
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
