import { BarChart3 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { FireAssumptions, FireExpenseWorksheet } from "../types/fire";
import {
  getTimelineLabelStep,
  type HorizonChoice,
  niceCeiling,
} from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import {
  buildAnnualExpenseTimeline,
  summarizeExpenseWorksheet,
} from "../utils/fireExpenseWorksheet";
import { computeAnnualTax } from "../utils/fireTax";
import {
  TIMELINE_CHART_GEOMETRY,
  TimelineBarSlot,
  TimelineChartHeader,
  TimelineChartSection,
  TimelineChartSvgFrame,
  TimelineLegendFooter,
  useHorizonOptions,
} from "./TimelineChartCard";

const COLOR_REGULAR = "#3B82F6"; // blue-500
const COLOR_INFREQUENT = "#F59E0B"; // amber-500
const COLOR_TAX = "#E11D48"; // rose-600

interface ExpenseTimelineChartProps {
  worksheet: FireExpenseWorksheet;
  taxRatePct: number;
  assumptions?: FireAssumptions;
  annualIncome?: number;
  currency: string;
  fullHorizonYears?: number;
  onSelectYear?: (year: number) => void;
}

type TimelinePoint = ReturnType<typeof buildAnnualExpenseTimeline>[number];

interface TimelineStats {
  peak: TimelinePoint;
  peakTotal: number;
  lowest: TimelinePoint;
  lowestTotal: number;
  average: number;
  spikeYears: number;
}

function computeTimelineStats(
  points: TimelinePoint[],
  getPointTotal: (pt: TimelinePoint) => number,
): TimelineStats | null {
  if (points.length === 0) return null;
  let peak = points[0];
  let lowest = points[0];
  let peakTotal = getPointTotal(peak);
  let lowestTotal = getPointTotal(lowest);
  let sum = 0;
  let spikeYears = 0;
  for (const pt of points) {
    const total = getPointTotal(pt);
    sum += total;
    if (total > peakTotal) {
      peak = pt;
      peakTotal = total;
    }
    if (total < lowestTotal) {
      lowest = pt;
      lowestTotal = total;
    }
    if (pt.infrequentTotal > 0) spikeYears += 1;
  }
  return {
    peak,
    peakTotal,
    lowest,
    lowestTotal,
    average: sum / points.length,
    spikeYears,
  };
}

function ExpenseTimelineBarGroup({
  pt,
  idx,
  pointsCount,
  labelStep,
  slotW,
  barW,
  barRadius,
  maxVal,
  showTax,
  isActive,
  isDimmed,
  fmt,
  onHover,
  onActivate,
}: {
  pt: TimelinePoint;
  idx: number;
  pointsCount: number;
  labelStep: number;
  slotW: number;
  barW: number;
  barRadius: number;
  maxVal: number;
  showTax: boolean;
  isActive: boolean;
  isDimmed: boolean;
  fmt: (val: number) => string;
  onHover: (year: number) => void;
  onActivate: (year: number) => void;
}) {
  const { pad, plotH, baseY } = TIMELINE_CHART_GEOMETRY;
  const cx = pad.left + slotW * idx + slotW / 2;
  const x = cx - barW / 2;

  const regH = maxVal > 0 ? (pt.regularTotal / maxVal) * plotH : 0;
  const infH = maxVal > 0 ? (pt.infrequentTotal / maxVal) * plotH : 0;
  const taxH = showTax && maxVal > 0 ? (pt.taxTotal / maxVal) * plotH : 0;

  const regY = baseY - regH;
  const infY = regY - infH;
  const taxY = infY - taxH;

  return (
    <TimelineBarSlot
      year={pt.year}
      idx={idx}
      totalCount={pointsCount}
      slotW={slotW}
      labelStep={labelStep}
      isActive={isActive}
      isDimmed={isDimmed}
      ariaLabel={`${pt.year} projected expenses: ${fmt(pt.totalWithTax)}`}
      onHover={onHover}
      onActivate={onActivate}
    >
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
    </TimelineBarSlot>
  );
}

function ExpenseTimelineSummaryStrip({
  stats,
  horizonYears,
  amortizedBaseline,
  fmt,
  onSelectYear,
}: {
  stats: TimelineStats;
  horizonYears: number;
  amortizedBaseline: number;
  fmt: (val: number) => string;
  onSelectYear?: (year: number) => void;
}) {
  const interactiveCls = onSelectYear
    ? "cursor-pointer hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
    : "cursor-default";

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <button
        type="button"
        disabled={!onSelectYear}
        onClick={() => onSelectYear?.(stats.lowest.year)}
        className={`text-left rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-3 py-2 ${interactiveCls}`}
      >
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Lowest Year
        </span>
        <span className="block font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
          {fmt(stats.lowestTotal)}
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
            ({stats.lowest.year})
          </span>
        </span>
      </button>

      <button
        type="button"
        disabled={!onSelectYear}
        onClick={() => onSelectYear?.(stats.peak.year)}
        className={`text-left rounded-lg bg-slate-50/80 dark:bg-slate-900/45 border border-slate-200/70 dark:border-slate-800 px-3 py-2 ${interactiveCls}`}
      >
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Peak Year
        </span>
        <span className="block font-mono tabular-nums text-sm font-bold text-amber-700 dark:text-amber-400 mt-0.5">
          {fmt(stats.peakTotal)}
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-1.5">
            ({stats.peak.year})
          </span>
        </span>
      </button>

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
  );
}

function ExpenseTimelineActiveReadout({
  activePoint,
  peakYear,
  peakHasInfrequent,
  showTax,
  hasInfrequentInHorizon,
  amortizedBaseline,
  pointTotal,
  fmt,
}: {
  activePoint: TimelinePoint;
  peakYear: number;
  peakHasInfrequent: boolean;
  showTax: boolean;
  hasInfrequentInHorizon: boolean;
  amortizedBaseline: number;
  pointTotal: number;
  fmt: (val: number) => string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/55 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 text-xs">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
            {activePoint.year}
          </span>
          {activePoint.year === peakYear && peakHasInfrequent && (
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              Peak year
            </span>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Regular {fmt(activePoint.regularTotal)}
            {activePoint.infrequentTotal > 0 && (
              <>
                {" · "}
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
            </span>{" "}
            {activePoint.infrequentItems
              .map((item) => `${item.name} (${fmt(item.amount)})`)
              .join(" · ")}
          </p>
        ) : (
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            No infrequent expenses scheduled in {activePoint.year}. Hover or
            click any spike bar to inspect.
          </p>
        )}
      </div>

      <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
        <p className="font-bold text-sm text-slate-900 dark:text-slate-50">
          {fmt(pointTotal)}
        </p>
        {hasInfrequentInHorizon && (
          <p
            className={`text-[10px] font-medium ${
              pointTotal > amortizedBaseline + 0.5
                ? "text-amber-700 dark:text-amber-400"
                : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {pointTotal >= amortizedBaseline ? "+" : "-"}
            {fmt(Math.abs(pointTotal - amortizedBaseline))} vs amort.
          </p>
        )}
      </div>
    </div>
  );
}

function TaxToggleButton({
  hasConfiguredTax,
  includeTax,
  effectiveBaselineRatePct,
  onToggle,
}: {
  hasConfiguredTax: boolean;
  includeTax: boolean;
  effectiveBaselineRatePct: number;
  onToggle: () => void;
}) {
  if (!hasConfiguredTax) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={includeTax}
      className={`min-h-[28px] px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
        includeTax
          ? "border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300"
          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2329] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
      }`}
    >
      {includeTax
        ? `Incl. Tax (${effectiveBaselineRatePct.toFixed(1)}%)`
        : "Excl. Tax"}
    </button>
  );
}

function ExpenseTimelineBody({
  points,
  stats,
  horizonYears,
  amortizedBaseline,
  maxVal,
  currency,
  showTax,
  hoveredYear,
  activePoint,
  hasInfrequentInHorizon,
  legendItems,
  fmt,
  getPointTotal,
  onHoverYear,
  onActivateYear,
  onSelectYear,
}: {
  points: TimelinePoint[];
  stats: TimelineStats;
  horizonYears: number;
  amortizedBaseline: number;
  maxVal: number;
  currency: string;
  showTax: boolean;
  hoveredYear: number | null;
  activePoint: TimelinePoint | null;
  hasInfrequentInHorizon: boolean;
  legendItems: { color: string; label: string }[];
  fmt: (val: number) => string;
  getPointTotal: (pt: TimelinePoint) => number;
  onHoverYear: (yr: number | null) => void;
  onActivateYear: (yr: number) => void;
  onSelectYear?: (yr: number) => void;
}) {
  const { width, pad, plotW, plotH } = TIMELINE_CHART_GEOMETRY;
  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(18, Math.max(3, slotW * 0.54));
  const barRadius = barW < 6 ? 1 : 2;
  const labelStep = getTimelineLabelStep(points.length);
  const baselineY =
    pad.top + plotH - (maxVal > 0 ? (amortizedBaseline / maxVal) * plotH : 0);

  return (
    <div className="p-4 space-y-3">
      <ExpenseTimelineSummaryStrip
        stats={stats}
        horizonYears={horizonYears}
        amortizedBaseline={amortizedBaseline}
        fmt={fmt}
        onSelectYear={onSelectYear}
      />

      <TimelineChartSvgFrame
        pointsCount={points.length}
        maxVal={maxVal}
        currency={currency}
        ariaLabel={`Projected annual expenses over ${horizonYears} years with non-amortized infrequent expenses`}
        onMouseLeave={() => onHoverYear(null)}
      >
        {points.map((pt, idx) => (
          <ExpenseTimelineBarGroup
            key={pt.year}
            pt={pt}
            idx={idx}
            pointsCount={points.length}
            labelStep={labelStep}
            slotW={slotW}
            barW={barW}
            barRadius={barRadius}
            maxVal={maxVal}
            showTax={showTax}
            isActive={activePoint?.year === pt.year}
            isDimmed={hoveredYear !== null && hoveredYear !== pt.year}
            fmt={fmt}
            onHover={onHoverYear}
            onActivate={onActivateYear}
          />
        ))}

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
      </TimelineChartSvgFrame>

      {activePoint && (
        <ExpenseTimelineActiveReadout
          activePoint={activePoint}
          peakYear={stats.peak.year}
          peakHasInfrequent={stats.peak.infrequentTotal > 0}
          showTax={showTax}
          hasInfrequentInHorizon={hasInfrequentInHorizon}
          amortizedBaseline={amortizedBaseline}
          pointTotal={getPointTotal(activePoint)}
          fmt={fmt}
        />
      )}

      <TimelineLegendFooter
        items={legendItems}
        extraLegend={
          hasInfrequentInHorizon ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0 border-t-2 border-dashed border-slate-600 dark:border-slate-300 shrink-0" />
              Amortized avg ({fmt(amortizedBaseline)})
            </span>
          ) : undefined
        }
        rightText={
          hasInfrequentInHorizon
            ? `${stats.spikeYears} of ${horizonYears} yr${horizonYears === 1 ? "" : "s"} with infrequent outlays`
            : undefined
        }
      />
    </div>
  );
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
  const [horizonChoice, setHorizonChoice] = useState<HorizonChoice>("full");
  const [includeTax, setIncludeTax] = useState<boolean>(true);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);
  const [pinnedYear, setPinnedYear] = useState<number | null>(null);

  const { resolvedFullHorizon, horizonOptions } =
    useHorizonOptions(fullHorizonYears);
  const horizonYears =
    horizonChoice === "full"
      ? resolvedFullHorizon
      : Math.min(horizonChoice, resolvedFullHorizon);

  const safeTaxRatePct = Math.min(
    75,
    Math.max(0, Number.isFinite(taxRatePct) ? taxRatePct : 0),
  );
  const startYear = useMemo(() => new Date().getFullYear(), []);

  const summary = useMemo(
    () =>
      summarizeExpenseWorksheet(worksheet, {
        currentYear: startYear,
        lifespanYears: resolvedFullHorizon,
      }),
    [resolvedFullHorizon, startYear, worksheet],
  );

  const points = useMemo(
    () =>
      buildAnnualExpenseTimeline(
        worksheet,
        startYear,
        horizonYears,
        safeTaxRatePct,
        assumptions ? { assumptions, annualIncome } : undefined,
      ),
    [
      annualIncome,
      assumptions,
      horizonYears,
      safeTaxRatePct,
      startYear,
      worksheet,
    ],
  );

  const baselineTaxCalc = useMemo(
    () =>
      assumptions
        ? computeAnnualTax(
            assumptions,
            annualIncome,
            summary.combinedAnnualExpenses,
            1,
          )
        : null,
    [annualIncome, assumptions, summary.combinedAnnualExpenses],
  );
  const effectiveBaselineRatePct = baselineTaxCalc
    ? baselineTaxCalc.effectiveRatePct
    : safeTaxRatePct;
  const hasConfiguredTax =
    effectiveBaselineRatePct > 0 || points.some((pt) => pt.taxTotal > 0);
  const showTax = includeTax && hasConfiguredTax;

  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });

  const amortizedTaxAmount = useMemo(() => {
    if (!showTax) return 0;
    if (baselineTaxCalc) return baselineTaxCalc.taxReal;
    return summary.combinedAnnualExpenses * (safeTaxRatePct / 100);
  }, [
    baselineTaxCalc,
    safeTaxRatePct,
    showTax,
    summary.combinedAnnualExpenses,
  ]);

  const amortizedBaseline = summary.combinedAnnualExpenses + amortizedTaxAmount;

  const getPointTotal = useCallback(
    (pt: TimelinePoint) => (showTax ? pt.totalWithTax : pt.preTaxTotal),
    [showTax],
  );

  const stats = useMemo(
    () => computeTimelineStats(points, getPointTotal),
    [points, getPointTotal],
  );

  const maxVal = useMemo(() => {
    const rawMax = Math.max(
      amortizedBaseline,
      ...points.map((pt) => getPointTotal(pt)),
      0,
    );
    return niceCeiling(rawMax * 1.12);
  }, [amortizedBaseline, points, getPointTotal]);

  const hasData = maxVal > 0 && points.some((pt) => getPointTotal(pt) > 0);
  const activeYear = hoveredYear ?? pinnedYear ?? stats?.peak.year ?? null;
  const activePoint =
    activeYear !== null
      ? (points.find((pt) => pt.year === activeYear) ?? null)
      : null;
  const hasInfrequentInHorizon = points.some((pt) => pt.infrequentTotal > 0);

  const handleActivateYear = (yr: number) => {
    if (onSelectYear) {
      onSelectYear(yr);
    } else {
      setPinnedYear((prev) => (prev === yr ? null : yr));
    }
  };

  const legendItems = [
    { color: COLOR_REGULAR, label: "Regular annual" },
    { color: COLOR_INFREQUENT, label: "Infrequent (actual)" },
    ...(showTax ? [{ color: COLOR_TAX, label: "Income tax" }] : []),
  ];

  return (
    <TimelineChartSection>
      <TimelineChartHeader
        icon={
          <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        }
        title="Annual Expenses Over Time"
        subtitle={`Actual non-amortized infrequent expenses shown in the years they occur (today's ${currency}).`}
        horizonAriaLabel="Chart time horizon"
        horizonOptions={horizonOptions}
        horizonChoice={horizonChoice}
        resolvedFullHorizon={resolvedFullHorizon}
        onSelectHorizon={(opt) => {
          setHorizonChoice(opt);
          setPinnedYear(null);
        }}
        rightControls={
          <TaxToggleButton
            hasConfiguredTax={hasConfiguredTax}
            includeTax={includeTax}
            effectiveBaselineRatePct={effectiveBaselineRatePct}
            onToggle={() => setIncludeTax((prev) => !prev)}
          />
        }
      />

      {!hasData || !stats ? (
        <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Add active regular or infrequent expenses to visualize annual outlays
          over time.
        </div>
      ) : (
        <ExpenseTimelineBody
          points={points}
          stats={stats}
          horizonYears={horizonYears}
          amortizedBaseline={amortizedBaseline}
          maxVal={maxVal}
          currency={currency}
          showTax={showTax}
          hoveredYear={hoveredYear}
          activePoint={activePoint}
          hasInfrequentInHorizon={hasInfrequentInHorizon}
          legendItems={legendItems}
          fmt={fmt}
          getPointTotal={getPointTotal}
          onHoverYear={setHoveredYear}
          onActivateYear={handleActivateYear}
          onSelectYear={onSelectYear}
        />
      )}
    </TimelineChartSection>
  );
}
