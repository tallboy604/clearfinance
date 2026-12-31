import { BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import type { FireIncomeWorksheet } from "../types/fire";
import {
  formatCompactAxis,
  getTimelineLabelStep,
  type HorizonChoice,
  niceCeiling,
} from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import {
  type AnnualIncomeTimelinePoint as AnnualIncomePoint,
  buildAnnualIncomeTimeline,
} from "../utils/fireIncomeWorksheet";
import {
  TIMELINE_CHART_GEOMETRY,
  TimelineBarSlot,
  TimelineChartHeader,
  TimelineChartSection,
  TimelineChartSvgFrame,
  TimelineLegendFooter,
  useHorizonOptions,
} from "./TimelineChartCard";

const COLOR_EMPLOYMENT = "#2563EB"; // blue-600
const COLOR_CPP = "#10B981"; // emerald-500
const COLOR_OAS = "#14B8A6"; // teal-500
const COLOR_OTHER_PENSION = "#8B5CF6"; // violet-500
const COLOR_WINDFALL = "#F59E0B"; // amber-500

interface IncomeTimelineStats {
  starting: AnnualIncomePoint;
  peak: AnnualIncomePoint;
  lowest: AnnualIncomePoint;
  average: number;
  hasEmployment: boolean;
  hasCpp: boolean;
  hasOas: boolean;
  hasOtherPension: boolean;
  hasWindfalls: boolean;
}

function computeIncomeStats(
  points: AnnualIncomePoint[],
): IncomeTimelineStats | null {
  if (points.length === 0) return null;
  let peak = points[0];
  let lowest = points[0];
  let sum = 0;

  for (const pt of points) {
    sum += pt.totalIncome;
    if (pt.totalIncome > peak.totalIncome) peak = pt;
    if (pt.totalIncome < lowest.totalIncome) lowest = pt;
  }

  return {
    starting: points[0],
    peak,
    lowest,
    average: sum / points.length,
    hasEmployment: points.some((pt) => pt.employmentTotal > 0),
    hasCpp: points.some((pt) => pt.cppTotal > 0),
    hasOas: points.some((pt) => pt.oasTotal > 0),
    hasOtherPension: points.some((pt) => pt.otherPensionTotal > 0),
    hasWindfalls: points.some((pt) => pt.windfallTotal > 0),
  };
}

interface IncomeSummaryStripProps {
  stats: IncomeTimelineStats;
  horizonYears: number;
  currency: string;
  fmt: (val: number) => string;
  onSelectYear?: (year: number) => void;
}

function IncomeSummaryStrip({
  stats,
  horizonYears,
  currency,
  fmt,
  onSelectYear,
}: IncomeSummaryStripProps) {
  const interactiveBtnClass = onSelectYear
    ? "cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
    : "cursor-default";

  return (
    <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
      <button
        type="button"
        disabled={!onSelectYear}
        onClick={() => onSelectYear?.(stats.starting.year)}
        className={`text-left rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0 ${interactiveBtnClass}`}
      >
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          Starting Year
        </span>
        <span className="block font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5 truncate">
          {fmt(stats.starting.totalIncome)}
          <span className="hidden sm:inline text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
            ({stats.starting.year})
          </span>
        </span>
        <span className="block sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
          {stats.starting.year}
        </span>
      </button>

      <button
        type="button"
        disabled={!onSelectYear}
        onClick={() => onSelectYear?.(stats.peak.year)}
        className={`text-left rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-2 sm:px-3 py-2 min-w-0 ${interactiveBtnClass}`}
      >
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
          Peak Year
        </span>
        <span className="block font-mono tabular-nums text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
          {fmt(stats.peak.totalIncome)}
          <span className="hidden sm:inline text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
            ({stats.peak.year})
          </span>
        </span>
        <span className="block sm:hidden text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
          {stats.peak.year}
        </span>
      </button>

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
  );
}

function IncomeBarGroup({
  pt,
  idx,
  totalCount,
  maxVal,
  slotW,
  barW,
  barRadius,
  labelStep,
  isActive,
  isDimmed,
  formattedTotal,
  onHover,
  onActivate,
}: {
  pt: AnnualIncomePoint;
  idx: number;
  totalCount: number;
  maxVal: number;
  slotW: number;
  barW: number;
  barRadius: number;
  labelStep: number;
  isActive: boolean;
  isDimmed: boolean;
  formattedTotal: string;
  onHover: (year: number) => void;
  onActivate: (year: number) => void;
}) {
  const { pad, plotH, baseY } = TIMELINE_CHART_GEOMETRY;
  const cx = pad.left + slotW * idx + slotW / 2;
  const x = cx - barW / 2;
  const scale = maxVal > 0 ? plotH / maxVal : 0;

  const segments = [
    { key: "emp", h: pt.employmentTotal * scale, fill: COLOR_EMPLOYMENT },
    { key: "cpp", h: pt.cppTotal * scale, fill: COLOR_CPP },
    { key: "oas", h: pt.oasTotal * scale, fill: COLOR_OAS },
    { key: "oth", h: pt.otherPensionTotal * scale, fill: COLOR_OTHER_PENSION },
    { key: "wf", h: pt.windfallTotal * scale, fill: COLOR_WINDFALL },
  ].filter((seg) => seg.h > 0);

  let cursorY = baseY;
  const placedSegments = segments.map((seg, segIdx) => {
    const y = cursorY - seg.h;
    cursorY = y;
    return {
      ...seg,
      y,
      rx: segIdx === segments.length - 1 ? barRadius : 0,
    };
  });

  return (
    <TimelineBarSlot
      year={pt.year}
      idx={idx}
      totalCount={totalCount}
      slotW={slotW}
      labelStep={labelStep}
      isActive={isActive}
      isDimmed={isDimmed}
      ariaLabel={`${pt.year} projected income: ${formattedTotal}`}
      onHover={onHover}
      onActivate={onActivate}
    >
      {placedSegments.map((seg) => (
        <rect
          key={seg.key}
          x={x}
          y={seg.y}
          width={barW}
          height={seg.h}
          rx={seg.rx}
          fill={seg.fill}
        />
      ))}
    </TimelineBarSlot>
  );
}

function IncomeActiveReadout({
  activePoint,
  peakYear,
  peakTotalIncome,
  fmt,
}: {
  activePoint: AnnualIncomePoint;
  peakYear: number;
  peakTotalIncome: number;
  fmt: (val: number) => string;
}) {
  const breakdownParts = [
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
  ].filter(Boolean);

  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/55 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 text-xs">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
            {activePoint.year}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Age {activePoint.primaryAge}
          </span>
          {activePoint.year === peakYear && peakTotalIncome > 0 && (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Peak year
            </span>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {breakdownParts.join(" · ")}
          </span>
        </div>

        {activePoint.items.length > 0 ? (
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Active in {activePoint.year}:
            </span>{" "}
            {activePoint.items
              .map((item) => `${item.name} (${fmt(item.amount)})`)
              .join(" · ")}
          </p>
        ) : (
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            No active income in {activePoint.year}. Hover or click any bar to
            inspect.
          </p>
        )}
      </div>

      <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
        <p className="font-bold text-sm text-slate-900 dark:text-slate-50">
          {fmt(activePoint.totalIncome)}
        </p>
        <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {activePoint.items.length} active stream
          {activePoint.items.length === 1 ? "" : "s"}
        </p>
      </div>
    </div>
  );
}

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
  inflationRatePct: _inflationRatePct,
  fullHorizonYears,
  currency,
  onSelectYear,
}: IncomeTimelineChartProps) {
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

  const points = useMemo(
    () =>
      buildAnnualIncomeTimeline(worksheet, startYear, horizonYears, {
        currentAge,
        retirementAge,
        inflationRatePct: 0,
      }),
    [currentAge, horizonYears, retirementAge, startYear, worksheet],
  );

  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });

  const stats = useMemo(() => computeIncomeStats(points), [points]);

  const maxVal = useMemo(() => {
    const rawMax = Math.max(...points.map((pt) => pt.totalIncome), 0);
    return niceCeiling(rawMax * 1.12);
  }, [points]);

  const hasData = maxVal > 0 && points.some((pt) => pt.totalIncome > 0);

  const { plotW } = TIMELINE_CHART_GEOMETRY;
  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(18, Math.max(3, slotW * 0.54));
  const barRadius = barW < 6 ? 1 : 2;
  const labelStep = getTimelineLabelStep(points.length);

  const activeYear = hoveredYear ?? pinnedYear ?? stats?.peak.year ?? null;
  const activePoint =
    activeYear !== null
      ? (points.find((pt) => pt.year === activeYear) ?? null)
      : null;

  const handleActivateYear = (year: number) => {
    if (onSelectYear) {
      onSelectYear(year);
    } else {
      setPinnedYear((prev) => (prev === year ? null : year));
    }
  };

  const legendItems = stats
    ? [
        {
          show: stats.hasEmployment,
          color: COLOR_EMPLOYMENT,
          label: "Employment",
        },
        { show: stats.hasCpp, color: COLOR_CPP, label: "CPP" },
        { show: stats.hasOas, color: COLOR_OAS, label: "OAS" },
        {
          show: stats.hasOtherPension,
          color: COLOR_OTHER_PENSION,
          label: "Other pensions",
        },
        { show: stats.hasWindfalls, color: COLOR_WINDFALL, label: "Windfalls" },
      ].filter((entry) => entry.show)
    : [];

  return (
    <TimelineChartSection>
      <TimelineChartHeader
        icon={
          <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        }
        title="Annual Income Over Time"
        subtitle={`Employment, CPP, OAS, other pensions, and windfalls over your planning horizon (${currency}, excluding inflation).`}
        horizonAriaLabel="Income chart time horizon"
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
          Add active employment streams, pension benefits, or windfalls to
          visualize annual income over time.
        </div>
      ) : (
        <div className="p-4 space-y-3">
          <IncomeSummaryStrip
            stats={stats}
            horizonYears={horizonYears}
            currency={currency}
            fmt={fmt}
            onSelectYear={onSelectYear}
          />

          <TimelineChartSvgFrame
            pointsCount={points.length}
            maxVal={maxVal}
            currency={currency}
            ariaLabel={`Projected annual income over ${horizonYears} years`}
            onMouseLeave={() => setHoveredYear(null)}
          >
            {points.map((pt, idx) => (
              <IncomeBarGroup
                key={pt.year}
                pt={pt}
                idx={idx}
                totalCount={points.length}
                maxVal={maxVal}
                slotW={slotW}
                barW={barW}
                barRadius={barRadius}
                labelStep={labelStep}
                isActive={activePoint?.year === pt.year}
                isDimmed={hoveredYear !== null && hoveredYear !== pt.year}
                formattedTotal={fmt(pt.totalIncome)}
                onHover={setHoveredYear}
                onActivate={handleActivateYear}
              />
            ))}
          </TimelineChartSvgFrame>

          {activePoint && (
            <IncomeActiveReadout
              activePoint={activePoint}
              peakYear={stats.peak.year}
              peakTotalIncome={stats.peak.totalIncome}
              fmt={fmt}
            />
          )}

          <TimelineLegendFooter
            items={legendItems}
            rightText={`Age ${currentAge} to ${currentAge + horizonYears - 1}`}
          />
        </div>
      )}
    </TimelineChartSection>
  );
}
