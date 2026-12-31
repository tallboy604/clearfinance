import { TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import {
  formatCompactAxis,
  getTimelineLabelStep,
  type HorizonChoice,
  niceCeiling,
} from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import {
  TIMELINE_CHART_GEOMETRY,
  TimelineBarSlot,
  TimelineChartHeader,
  TimelineChartSection,
  TimelineChartSvgFrame,
  TimelineLegendFooter,
  useHorizonOptions,
} from "./TimelineChartCard";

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

  const { resolvedFullHorizon, horizonOptions } =
    useHorizonOptions(fullHorizonYears);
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

  const { pad, plotW, plotH, baseY } = TIMELINE_CHART_GEOMETRY;
  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(18, Math.max(3, slotW * 0.54));
  const barRadius = barW < 6 ? 1 : 2;
  const labelStep = getTimelineLabelStep(points.length);

  const activeYear = hoveredYear ?? pinnedYear ?? stats?.peak.year ?? null;
  const activePoint =
    activeYear !== null
      ? (points.find((pt) => pt.year === activeYear) ?? null)
      : null;

  return (
    <TimelineChartSection>
      <TimelineChartHeader
        icon={
          <TrendingUp className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        }
        title="Annual Investment Growth Over Time"
        subtitle={`Projected annual portfolio growth over your planning horizon (today's ${currency}).`}
        horizonAriaLabel="Investment growth chart time horizon"
        horizonOptions={horizonOptions}
        horizonChoice={horizonChoice}
        resolvedFullHorizon={resolvedFullHorizon}
        onSelectHorizon={(opt) => {
          setHorizonChoice(opt);
          setPinnedYear(null);
        }}
      />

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

          <TimelineChartSvgFrame
            pointsCount={points.length}
            maxVal={maxVal}
            currency={currency}
            ariaLabel={`Projected annual investment growth over ${horizonYears} years`}
            onMouseLeave={() => setHoveredYear(null)}
          >
            {points.map((pt, idx) => {
              const cx = pad.left + slotW * idx + slotW / 2;
              const x = cx - barW / 2;
              const invH = maxVal > 0 ? (pt.growth / maxVal) * plotH : 0;
              const invY = baseY - invH;

              return (
                <TimelineBarSlot
                  key={pt.year}
                  year={pt.year}
                  idx={idx}
                  totalCount={points.length}
                  slotW={slotW}
                  labelStep={labelStep}
                  isActive={activePoint?.year === pt.year}
                  isDimmed={hoveredYear !== null && hoveredYear !== pt.year}
                  ariaLabel={`Year ${pt.year}: ${fmt(pt.growth)}`}
                  onHover={setHoveredYear}
                  onActivate={(yr) =>
                    setPinnedYear((prev) => (prev === yr ? null : yr))
                  }
                >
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
                </TimelineBarSlot>
              );
            })}
          </TimelineChartSvgFrame>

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

          <TimelineLegendFooter
            items={[
              {
                color: COLOR_INVESTMENT_GROWTH,
                label: "Investment growth",
              },
            ]}
            rightText={`Age ${currentAge} to ${currentAge + horizonYears - 1}`}
          />
        </div>
      )}
    </TimelineChartSection>
  );
}
