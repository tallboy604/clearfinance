import { BarChart3 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { FireAssumptions, FireExpenseWorksheet } from "../types/fire";
import { formatCompactAxis, niceCeiling } from "../utils/chartHelpers";
import { formatCurrency } from "../utils/defaults";
import {
  buildAnnualExpenseTimeline,
  summarizeExpenseWorksheet,
} from "../utils/fireExpenseWorksheet";
import { computeAnnualTax } from "../utils/fireTax";

const PRESET_HORIZONS = [10, 15, 20, 30] as const;
type HorizonChoice = "full" | (typeof PRESET_HORIZONS)[number];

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

function getLabelStep(length: number): number {
  if (length > 45) return 5;
  if (length > 25) return 4;
  if (length > 16) return 3;
  if (length > 10) return 2;
  return 1;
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
  padTop,
  padLeft,
  padBottom,
  plotH,
  baseY,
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
  padTop: number;
  padLeft: number;
  padBottom: number;
  plotH: number;
  baseY: number;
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
  const cx = padLeft + slotW * idx + slotW / 2;
  const x = cx - barW / 2;

  const regH = maxVal > 0 ? (pt.regularTotal / maxVal) * plotH : 0;
  const infH = maxVal > 0 ? (pt.infrequentTotal / maxVal) * plotH : 0;
  const taxH = showTax && maxVal > 0 ? (pt.taxTotal / maxVal) * plotH : 0;

  const regY = baseY - regH;
  const infY = regY - infH;
  const taxY = infY - taxH;

  const isLast = idx === pointsCount - 1;
  const distFromLastTick = idx % labelStep;
  const showLabel =
    distFromLastTick === 0 ||
    (isLast && distFromLastTick >= Math.ceil(labelStep / 2));

  return (
    <g
      role="menuitem"
      tabIndex={0}
      aria-label={`${pt.year} projected expenses: ${fmt(pt.totalWithTax)}`}
      className="cursor-pointer focus:outline-none"
      onMouseEnter={() => onHover(pt.year)}
      onClick={() => onActivate(pt.year)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onActivate(pt.year);
        }
      }}
      style={{
        opacity: isDimmed ? 0.55 : 1,
        transition: "opacity 120ms ease",
      }}
    >
      {isActive && (
        <rect
          x={padLeft + slotW * idx + 1}
          y={padTop}
          width={Math.max(0, slotW - 2)}
          height={plotH}
          rx={4}
          className="fill-slate-100/80 dark:fill-slate-800/45"
        />
      )}

      <rect
        x={padLeft + slotW * idx}
        y={padTop}
        width={slotW}
        height={plotH + padBottom}
        fill="transparent"
      />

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

function ExpenseTimelineHeader({
  currency,
  hasConfiguredTax,
  includeTax,
  effectiveBaselineRatePct,
  horizonOptions,
  horizonChoice,
  resolvedFullHorizon,
  onToggleTax,
  onSelectHorizon,
}: {
  currency: string;
  hasConfiguredTax: boolean;
  includeTax: boolean;
  effectiveBaselineRatePct: number;
  horizonOptions: HorizonChoice[];
  horizonChoice: HorizonChoice;
  resolvedFullHorizon: number;
  onToggleTax: () => void;
  onSelectHorizon: (opt: HorizonChoice) => void;
}) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
      <div className="flex items-start gap-2.5 min-w-0">
        <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Annual Expenses Over Time
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Actual non-amortized infrequent expenses shown in the years they
            occur (today&apos;s {currency}).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {hasConfiguredTax && (
          <button
            type="button"
            onClick={onToggleTax}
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
        )}

        <fieldset
          aria-label="Chart time horizon"
          className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/80 dark:border-slate-800 m-0"
        >
          {horizonOptions.map((opt) => (
            <button
              key={opt}
              type="button"
              aria-pressed={horizonChoice === opt}
              onClick={() => onSelectHorizon(opt)}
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
  );
}

function ExpenseTimelineLegend({
  showTax,
  hasInfrequentInHorizon,
  amortizedBaseline,
  spikeYears,
  horizonYears,
  fmt,
}: {
  showTax: boolean;
  hasInfrequentInHorizon: boolean;
  amortizedBaseline: number;
  spikeYears: number;
  horizonYears: number;
  fmt: (val: number) => string;
}) {
  return (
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
          {spikeYears} of {horizonYears} yr{horizonYears === 1 ? "" : "s"} with
          infrequent outlays
        </span>
      )}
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

  const resolvedFullHorizon = Math.max(1, Math.round(fullHorizonYears));
  const horizonOptions = useMemo<HorizonChoice[]>(
    () => [...PRESET_HORIZONS.filter((yr) => yr < resolvedFullHorizon), "full"],
    [resolvedFullHorizon],
  );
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
  const labelStep = getLabelStep(points.length);

  const activeYear = hoveredYear ?? pinnedYear ?? stats?.peak.year ?? null;
  const activePoint =
    activeYear !== null
      ? (points.find((pt) => pt.year === activeYear) ?? null)
      : null;

  const baselineY = yOf(amortizedBaseline);
  const hasInfrequentInHorizon = points.some((pt) => pt.infrequentTotal > 0);

  const handleActivateYear = (yr: number) => {
    if (onSelectYear) {
      onSelectYear(yr);
    } else {
      setPinnedYear((prev) => (prev === yr ? null : yr));
    }
  };

  return (
    <section className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      <ExpenseTimelineHeader
        currency={currency}
        hasConfiguredTax={hasConfiguredTax}
        includeTax={includeTax}
        effectiveBaselineRatePct={effectiveBaselineRatePct}
        horizonOptions={horizonOptions}
        horizonChoice={horizonChoice}
        resolvedFullHorizon={resolvedFullHorizon}
        onToggleTax={() => setIncludeTax((prev) => !prev)}
        onSelectHorizon={(opt) => {
          setHorizonChoice(opt);
          setPinnedYear(null);
        }}
      />

      {!hasData || !stats ? (
        <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          Add active regular or infrequent expenses to visualize annual outlays
          over time.
        </div>
      ) : (
        <div className="p-4 space-y-3">
          <ExpenseTimelineSummaryStrip
            stats={stats}
            horizonYears={horizonYears}
            amortizedBaseline={amortizedBaseline}
            fmt={fmt}
            onSelectYear={onSelectYear}
          />

          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={`w-full h-auto select-none ${points.length > 30 ? "min-w-[600px]" : "min-w-[540px]"}`}
              role="img"
              aria-label={`Projected annual expenses over ${horizonYears} years with non-amortized infrequent expenses`}
              onMouseLeave={() => setHoveredYear(null)}
            >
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

              {points.map((pt, idx) => (
                <ExpenseTimelineBarGroup
                  key={pt.year}
                  pt={pt}
                  idx={idx}
                  pointsCount={points.length}
                  labelStep={labelStep}
                  padTop={pad.top}
                  padLeft={pad.left}
                  padBottom={pad.bottom}
                  plotH={plotH}
                  baseY={baseY}
                  slotW={slotW}
                  barW={barW}
                  barRadius={barRadius}
                  maxVal={maxVal}
                  showTax={showTax}
                  isActive={activePoint?.year === pt.year}
                  isDimmed={hoveredYear !== null && hoveredYear !== pt.year}
                  fmt={fmt}
                  onHover={setHoveredYear}
                  onActivate={handleActivateYear}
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
            </svg>
          </div>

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

          <ExpenseTimelineLegend
            showTax={showTax}
            hasInfrequentInHorizon={hasInfrequentInHorizon}
            amortizedBaseline={amortizedBaseline}
            spikeYears={stats.spikeYears}
            horizonYears={horizonYears}
            fmt={fmt}
          />
        </div>
      )}
    </section>
  );
}
