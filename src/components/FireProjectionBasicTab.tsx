import { ArrowDown, ArrowUp, Edit3, Flame } from "lucide-react";
import type {
  FireAssumptions,
  FireDocument,
  FireIncomeWorksheet,
  FirePerson,
} from "../types/fire";
import { formatCompactAxis } from "../utils/chartHelpers";
import type {
  FireProjectionSummary as FireProjectionResult,
  FireProjectionRow,
  ResolvedProjectionInputs,
} from "../utils/fireProjection";
import {
  type BasicSummaryMetrics,
  type CashflowBarChartData,
  type CashflowBarPoint,
  formatFiMilestoneLegend,
  formatYearOffsetLabel,
  getWithdrawalRateMeta,
  type TrajectoryChartData,
} from "../utils/fireProjectionViewHelpers";
import type { FireIncomeSubTab } from "../utils/urlRouting";
import { EmptyPlanNotice } from "./FireProjectionControls";
import type { ProjectionDrillDownMetric } from "./FireProjectionDrillDownSheet";
import { FireWorldAssumptionsSection } from "./FireWorldAssumptionsSection";
import { FiStatusIcon } from "./FiStatusIcon";
import { PersonBadge, PersonIcon } from "./PersonBadge";

type ProjectionInputSources = ResolvedProjectionInputs["sources"];

interface BasicKpiStripProps {
  isEmptyPlan: boolean;
  isReal: boolean;
  currency: string;
  displayedHorizonAge: number;
  horizonYear: number;
  depletionYear: number | null;
  depletionAge: number | null;
  fiTargetToday: number;
  isFiReachedNow: boolean;
  yearsUntilFi: number | null;
  projectedFiYear: number | null;
  projectedFiAge: number | null;
  effectiveAssumptions: FireAssumptions;
  basicMetrics: BasicSummaryMetrics;
  fmt: (val: number) => string;
  onCelebrate: () => void;
}

function resolveFiYearLabels(
  isEmptyPlan: boolean,
  isFiReachedNow: boolean,
  projectedFiYear: number | null,
  projectedFiAge: number | null,
  yearsUntilFi: number | null,
  displayedHorizonAge: number,
  swrPct: number,
): { fiYearLabel: string; fiSubLabel: string } {
  if (isEmptyPlan) {
    return { fiYearLabel: "-", fiSubLabel: "Add portfolio & expenses" };
  }
  if (isFiReachedNow) {
    return {
      fiYearLabel: "Reached",
      fiSubLabel: `FI reached at ${swrPct}% SWR`,
    };
  }
  const fiYearLabel =
    projectedFiYear !== null ? `${projectedFiYear}` : "Not reached";
  const fiSubLabel =
    yearsUntilFi !== null
      ? `In ${yearsUntilFi} ${yearsUntilFi === 1 ? "yr" : "yrs"} (Age ${projectedFiAge})`
      : `Not reached by Age ${displayedHorizonAge}`;
  return { fiYearLabel, fiSubLabel };
}

function BasicFundedKpiCard({
  isEmptyPlan,
  displayedHorizonAge,
  horizonYear,
  depletionYear,
  depletionAge,
  basicFundedPct,
  swrPct,
  onCelebrate,
}: {
  isEmptyPlan: boolean;
  displayedHorizonAge: number;
  horizonYear: number;
  depletionYear: number | null;
  depletionAge: number | null;
  basicFundedPct: number;
  swrPct: number;
  onCelebrate: () => void;
}) {
  const isFunded = depletionYear === null;
  const fundedTone = isEmptyPlan
    ? "text-slate-400 dark:text-slate-500"
    : isFunded
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400";
  const shortStatus = isEmptyPlan
    ? "-"
    : isFunded
      ? "funded"
      : `depl. ${depletionAge}`;
  const fullStatus = isEmptyPlan
    ? "-"
    : isFunded
      ? "Funded to horizon"
      : `Depletes Age ${depletionAge}`;

  return (
    <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
      <div className="flex items-center justify-between gap-1 sm:gap-2">
        <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          <span className="sm:hidden">Funded (Age {displayedHorizonAge})</span>
          <span className="hidden sm:inline">
            Funded through Age {displayedHorizonAge} ({horizonYear})
          </span>
        </p>
        <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
          Steady
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
        {!isEmptyPlan && isFunded && (
          <button
            type="button"
            onClick={onCelebrate}
            aria-label="Celebrate Basic projection success"
            title="Celebrate!"
            className="shrink-0 p-0.5 -m-0.5 rounded-md hover:bg-orange-100/70 dark:hover:bg-orange-950/40 hover:scale-110 active:scale-95 transition-transform cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-orange-500 fill-amber-400/40 animate-flame-bounce" />
          </button>
        )}
        <p
          className={`font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight ${fundedTone}`}
        >
          {isEmptyPlan ? "-" : `${basicFundedPct}%`}
        </p>
        <span className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate self-baseline">
          {shortStatus}
        </span>
      </div>
      <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
        {swrPct}% SWR: <span className={fundedTone}>{fullStatus}</span>
      </p>
    </div>
  );
}

function BasicKpiStrip({
  isEmptyPlan,
  isReal,
  currency,
  displayedHorizonAge,
  horizonYear,
  depletionYear,
  depletionAge,
  fiTargetToday,
  isFiReachedNow,
  yearsUntilFi,
  projectedFiYear,
  projectedFiAge,
  effectiveAssumptions,
  basicMetrics,
  fmt,
  onCelebrate,
}: BasicKpiStripProps) {
  const { fiYearLabel, fiSubLabel } = resolveFiYearLabels(
    isEmptyPlan,
    isFiReachedNow,
    projectedFiYear,
    projectedFiAge,
    yearsUntilFi,
    displayedHorizonAge,
    effectiveAssumptions.safeWithdrawalRatePct,
  );
  const showFiAgeBadge =
    !isEmptyPlan && !isFiReachedNow && projectedFiAge !== null;

  return (
    <div className="bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-2 xl:grid-cols-4 gap-px">
      <BasicFundedKpiCard
        isEmptyPlan={isEmptyPlan}
        displayedHorizonAge={displayedHorizonAge}
        horizonYear={horizonYear}
        depletionYear={depletionYear}
        depletionAge={depletionAge}
        basicFundedPct={basicMetrics.basicFundedPct}
        swrPct={effectiveAssumptions.safeWithdrawalRatePct}
        onCelebrate={onCelebrate}
      />

      {/* Card 2: Projected FI Year */}
      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">FI Year</span>
            <span className="hidden sm:inline">Projected FI Year</span>
          </p>
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur shrink-0">
            Target {formatCompactAxis(fiTargetToday, currency)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <FiStatusIcon
            achieved={isFiReachedNow}
            yearsUntilFi={yearsUntilFi}
            isEmptyPlan={isEmptyPlan}
          />
          <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate">
            {fiYearLabel}
          </p>
          {showFiAgeBadge && (
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
              Age {projectedFiAge}
            </span>
          )}
        </div>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
          {fiSubLabel}
        </p>
      </div>

      {/* Card 3: Terminal Balance */}
      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">Terminal</span>
            <span className="hidden sm:inline">
              Terminal Balance ({isReal ? "Today's $" : "Nominal"})
            </span>
          </p>
          <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            Age {displayedHorizonAge}
          </span>
        </div>
        <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
          {isEmptyPlan ? "-" : fmt(basicMetrics.basicHorizonEnding)}
        </p>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
          {isEmptyPlan
            ? "—"
            : `Cons.: ${formatCompactAxis(basicMetrics.basicConservativeEnding, currency)} · Opt.: ${formatCompactAxis(basicMetrics.basicOptimisticEnding, currency)}`}
        </p>
      </div>

      {/* Card 4: Portfolio at Retirement */}
      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">At Retire</span>
            <span className="hidden sm:inline">
              At Retirement ({isReal ? "Today's $" : "Nominal"})
            </span>
          </p>
          <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            Age {effectiveAssumptions.targetRetirementAge}
          </span>
        </div>
        <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
          {isEmptyPlan ? "-" : fmt(basicMetrics.basicPortfolioAtRetirement)}
        </p>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
          {effectiveAssumptions.preRetirementReturnPct.toFixed(1)}% pre ·{" "}
          {effectiveAssumptions.postRetirementReturnPct.toFixed(1)}% post
        </p>
      </div>
    </div>
  );
}

interface TrajectoryChartCardProps {
  chartData: TrajectoryChartData | null;
  projection: FireProjectionResult;
  activeRow: FireProjectionRow | null;
  hoveredIdx: number | null;
  showScenarioBand: boolean;
  isReal: boolean;
  currency: string;
  isFiReachedNow: boolean;
  baselineSwrPct: number;
  fmt: (val: number) => string;
  onToggleScenarioBand: (next: boolean) => void;
  onHoverIdx: (idx: number | null) => void;
  onDrillDown: (year: number, metric: ProjectionDrillDownMetric) => void;
}

function TrajectoryChartCard({
  chartData,
  projection,
  activeRow,
  hoveredIdx,
  showScenarioBand,
  isReal,
  currency,
  isFiReachedNow,
  baselineSwrPct,
  fmt,
  onToggleScenarioBand,
  onHoverIdx,
  onDrillDown,
}: TrajectoryChartCardProps) {
  const subtitleText = activeRow
    ? `${formatYearOffsetLabel(activeRow.yearIndex)} (${activeRow.year}) · Portfolio: ${fmt(
        isReal
          ? activeRow.endingPortfolioReal
          : activeRow.endingPortfolioNominal,
      )} · FI Target: ${fmt(
        isReal ? activeRow.fiTargetReal : activeRow.fiTargetNominal,
      )} (${activeRow.fiProgressPct.toFixed(0)}%) · Click to inspect`
    : "Hover or click any year to inspect portfolio, cashflow, and FI milestone";

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Portfolio Trajectory (
            {isReal ? "Today's Purchasing Power" : "Nominal Dollars"})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {subtitleText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showScenarioBand}
              onChange={(e) => onToggleScenarioBand(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Conservative / Optimistic Band</span>
          </label>
        </div>
      </div>

      {chartData && (
        <div className="w-full overflow-x-auto thin-scrollbar pb-1">
          <svg
            viewBox={`0 0 ${chartData.width} ${chartData.height}`}
            role="img"
            aria-label="Projected portfolio trajectory chart"
            className="w-full min-w-[560px] h-auto block select-none"
            onMouseLeave={() => onHoverIdx(null)}
          >
            <defs>
              <linearGradient id="fireAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {chartData.yTicks.map((tick) => (
              <g key={`${tick.val}-${tick.y}`}>
                <line
                  x1={chartData.padL}
                  x2={chartData.width - chartData.padR}
                  y1={tick.y}
                  y2={tick.y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth="1"
                />
                <text
                  x={chartData.padL - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {formatCompactAxis(tick.val, currency)}
                </text>
              </g>
            ))}

            {showScenarioBand && chartData.bandPath && (
              <path d={chartData.bandPath} fill="#2563eb" fillOpacity="0.08" />
            )}

            <path d={chartData.areaPath} fill="url(#fireAreaFill)" />

            <path
              d={chartData.targetPath}
              fill="none"
              stroke="#d97706"
              strokeWidth="1.25"
              strokeDasharray="5 4"
            />

            {chartData.fiIdx >= 0 && (
              <g>
                <line
                  x1={chartData.xAt(chartData.fiIdx)}
                  x2={chartData.xAt(chartData.fiIdx)}
                  y1={chartData.padT}
                  y2={chartData.padT + chartData.innerH}
                  stroke="#dc2626"
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                />
                <text
                  x={
                    chartData.fiIdx > projection.rows.length * 0.72
                      ? chartData.xAt(chartData.fiIdx) - 5
                      : chartData.xAt(chartData.fiIdx) + 5
                  }
                  y={chartData.padT + 11}
                  textAnchor={
                    chartData.fiIdx > projection.rows.length * 0.72
                      ? "end"
                      : "start"
                  }
                  className="fill-red-600 dark:fill-red-400 text-[10px] font-semibold"
                >
                  {formatFiMilestoneLegend(
                    chartData.fiIdx,
                    isFiReachedNow,
                    projection.rows,
                    projection.projectedFiYear,
                  )}
                </text>
              </g>
            )}

            <path
              d={chartData.mainPath}
              fill="none"
              stroke="#2563eb"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {chartData.fiIdx >= 0 && (
              <circle
                cx={chartData.xAt(chartData.fiIdx)}
                cy={chartData.yAt(chartData.mainValues[chartData.fiIdx])}
                r="3.5"
                fill="#dc2626"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            )}

            {chartData.xTicks.map((i) => {
              const r = projection.rows[i];
              return (
                <g key={r.year}>
                  <text
                    x={chartData.xAt(i)}
                    y={chartData.height - 19}
                    textAnchor="middle"
                    className="fill-slate-600 dark:fill-slate-300 text-[10.5px] font-mono tabular-nums font-medium"
                  >
                    {r.year}
                  </text>
                  <text
                    x={chartData.xAt(i)}
                    y={chartData.height - 6}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 text-[9.5px] font-mono tabular-nums"
                  >
                    {r.yearIndex === 0 ? "Now" : `Yr ${r.yearIndex}`}
                  </text>
                </g>
              );
            })}

            {hoveredIdx !== null &&
              chartData.mainValues[hoveredIdx] !== undefined && (
                <g>
                  <line
                    x1={chartData.xAt(hoveredIdx)}
                    x2={chartData.xAt(hoveredIdx)}
                    y1={chartData.padT}
                    y2={chartData.padT + chartData.innerH}
                    stroke="currentColor"
                    className="text-slate-400 dark:text-slate-500"
                    strokeWidth="1"
                  />
                  <circle
                    cx={chartData.xAt(hoveredIdx)}
                    cy={chartData.yAt(chartData.mainValues[hoveredIdx])}
                    r="3.5"
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </g>
              )}

            {projection.rows.map((r, i) => {
              const colW =
                chartData.innerW / Math.max(1, projection.rows.length);
              const rowIncome = isReal ? r.incomeReal : r.incomeNominal;
              const rowExpenses = isReal ? r.expensesReal : r.expensesNominal;
              const metric: ProjectionDrillDownMetric =
                rowIncome >= rowExpenses ? "income" : "expenses";
              return (
                <rect
                  key={r.year}
                  x={chartData.xAt(i) - colW / 2}
                  y={chartData.padT}
                  width={Math.max(6, colW)}
                  height={chartData.innerH}
                  fill="transparent"
                  role="menuitem"
                  tabIndex={0}
                  aria-label={`Inspect year ${r.year} (${metric})`}
                  className="cursor-pointer focus:outline-none"
                  onMouseEnter={() => onHoverIdx(i)}
                  onFocus={() => onHoverIdx(i)}
                  onClick={() => onDrillDown(r.year, metric)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onDrillDown(r.year, metric);
                    }
                  }}
                />
              );
            })}
          </svg>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-blue-600 inline-block" />
            <span>Projected Portfolio</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
            <span>FI Target ({baselineSwrPct}% SWR)</span>
          </span>
          {chartData && chartData.fiIdx >= 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
              <span>
                {formatFiMilestoneLegend(
                  chartData.fiIdx,
                  isFiReachedNow,
                  projection.rows,
                  projection.projectedFiYear,
                )}
              </span>
            </span>
          )}
          {showScenarioBand && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-2 bg-blue-600/15 inline-block rounded-xs" />
              <span>-1.5% / +1.0% Return Sensitivity</span>
            </span>
          )}
        </div>
        <span className="font-mono tabular-nums">
          X-axis: Year · Years from now
        </span>
      </div>
    </div>
  );
}

interface StackedIncomeRectsProps {
  pt: CashflowBarPoint;
  xIncome: number;
  barChartData: CashflowBarChartData;
}

function StackedIncomeRects({
  pt,
  xIncome,
  barChartData,
}: StackedIncomeRectsProps) {
  if (pt.income <= 0) return null;
  let cursorY = barChartData.baseY;
  const segs = pt.incomeSegments;
  const scale =
    pt.income > barChartData.yMax ? barChartData.yMax / pt.income : 1;

  return (
    <>
      {segs.map((seg, segIdx) => {
        const rawH =
          ((seg.value * scale) / barChartData.yMax) * barChartData.innerH;
        const segH =
          segIdx === 0 && segs.length === 1
            ? barChartData.barHeight(seg.value)
            : Math.max(0.75, rawH);
        cursorY -= segH;
        const clampedY = Math.max(barChartData.padT, cursorY);
        const finalH = Math.max(
          0,
          clampedY === barChartData.padT
            ? cursorY + segH - barChartData.padT
            : segH,
        );
        const isTop = segIdx === segs.length - 1;
        return (
          <rect
            key={seg.key}
            x={xIncome}
            y={clampedY}
            width={barChartData.barW}
            height={finalH}
            fill={seg.color}
            rx={isTop && pt.income <= barChartData.yMax ? 1 : 0}
          />
        );
      })}
    </>
  );
}

interface CashflowBarChartCardProps {
  barChartData: CashflowBarChartData;
  projection: FireProjectionResult;
  xTickIndices: number[];
  activeRow: FireProjectionRow | null;
  hoveredIdx: number | null;
  capBarChartYAxis: boolean;
  isReal: boolean;
  currency: string;
  isFiReachedNow: boolean;
  safeWithdrawalRatePct: number;
  people: FirePerson[];
  fmt: (val: number) => string;
  onToggleCapYAxis: (next: boolean) => void;
  onHoverIdx: (idx: number | null) => void;
  onDrillDown: (year: number, metric: ProjectionDrillDownMetric) => void;
}

function CashflowBarChartCard({
  barChartData,
  projection,
  xTickIndices,
  activeRow,
  hoveredIdx,
  capBarChartYAxis,
  isReal,
  currency,
  isFiReachedNow,
  safeWithdrawalRatePct,
  people,
  fmt,
  onToggleCapYAxis,
  onHoverIdx,
  onDrillDown,
}: CashflowBarChartCardProps) {
  const hoveredPoint =
    activeRow && hoveredIdx !== null ? barChartData.points[hoveredIdx] : null;
  const subtitleText =
    activeRow && hoveredPoint
      ? `${formatYearOffsetLabel(activeRow.yearIndex)} (${activeRow.year}) · Income: ${fmt(
          hoveredPoint.income,
        )}${
          hoveredPoint.incomeSegments.length > 1
            ? ` (${hoveredPoint.incomeSegments
                .map((seg) => `${seg.label} ${fmt(seg.value)}`)
                .join(", ")})`
            : ""
        } · Expenses: ${fmt(hoveredPoint.expenses)} · Max Withdrawal (${safeWithdrawalRatePct}%): ${fmt(hoveredPoint.maxWithdrawal)}`
      : `Hover or click any year to compare income by person, expenses, and ${safeWithdrawalRatePct}% SWR capacity (${
          isReal ? "today's dollars" : "nominal dollars"
        })`;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
            Income, Expenses &amp; Max Withdrawal ({safeWithdrawalRatePct}% SWR)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {subtitleText}
          </p>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={capBarChartYAxis}
            onChange={(e) => onToggleCapYAxis(e.target.checked)}
            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>Cap Y-axis (125%)</span>
        </label>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${barChartData.width} ${barChartData.height}`}
          role="img"
          aria-label="Annual income, expenses, and safe withdrawal capacity bar chart"
          className="w-full min-w-[560px] h-auto select-none"
          onMouseLeave={() => onHoverIdx(null)}
        >
          {barChartData.yTicks.map((tick) => (
            <g key={`${tick.val}-${tick.y}`}>
              <line
                x1={barChartData.padL}
                x2={barChartData.width - barChartData.padR}
                y1={tick.y}
                y2={tick.y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth={tick.val === 0 ? 0.75 : 0.6}
              />
              <text
                x={barChartData.padL - 8}
                y={tick.y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[9px] font-mono tabular-nums"
              >
                {formatCompactAxis(tick.val, currency)}
              </text>
            </g>
          ))}

          {barChartData.fiIdx >= 0 && (
            <g>
              <line
                x1={barChartData.groupCenter(barChartData.fiIdx)}
                x2={barChartData.groupCenter(barChartData.fiIdx)}
                y1={barChartData.padT}
                y2={barChartData.baseY}
                stroke="#dc2626"
                strokeWidth="1"
                strokeDasharray="3.5 2.5"
              />
              <text
                x={barChartData.groupCenter(barChartData.fiIdx) + 5}
                y={barChartData.padT + 10}
                className="fill-red-600 dark:fill-red-400 text-[9px] font-semibold"
              >
                {formatFiMilestoneLegend(
                  barChartData.fiIdx,
                  isFiReachedNow,
                  projection.rows,
                  projection.projectedFiYear,
                )}
              </text>
            </g>
          )}

          {barChartData.points.map((pt, i) => {
            const isHovered = hoveredIdx === i;
            const isDimmed = hoveredIdx !== null && !isHovered;
            const gx = barChartData.groupLeft(i);
            const xExpenses = gx + barChartData.barW + barChartData.barGap;
            const xMaxSwr = gx + (barChartData.barW + barChartData.barGap) * 2;
            return (
              <g
                key={pt.row.year}
                style={{ opacity: isDimmed ? 0.42 : 1 }}
                className="transition-opacity duration-150"
              >
                {isHovered && (
                  <rect
                    x={barChartData.padL + i * barChartData.groupSlotW}
                    y={barChartData.padT}
                    width={barChartData.groupSlotW}
                    height={barChartData.innerH}
                    fill="currentColor"
                    className="text-slate-200/70 dark:text-slate-700/40"
                    rx={2}
                  />
                )}
                <StackedIncomeRects
                  pt={pt}
                  xIncome={gx}
                  barChartData={barChartData}
                />
                {pt.expenses > 0 && (
                  <rect
                    x={xExpenses}
                    y={barChartData.barY(pt.expenses)}
                    width={barChartData.barW}
                    height={barChartData.barHeight(pt.expenses)}
                    fill="#e11d48"
                    rx={1}
                  />
                )}
                {pt.maxWithdrawal > 0 && (
                  <rect
                    x={xMaxSwr}
                    y={barChartData.barY(pt.maxWithdrawal)}
                    width={barChartData.barW}
                    height={barChartData.barHeight(pt.maxWithdrawal)}
                    className="fill-slate-300/90 dark:fill-slate-600/70"
                    rx={pt.maxWithdrawal > barChartData.yMax ? 0 : 1}
                  />
                )}
              </g>
            );
          })}

          {xTickIndices.map((i) => {
            const r = projection.rows[i];
            return (
              <g key={r.year}>
                <text
                  x={barChartData.groupCenter(i)}
                  y={barChartData.height - 21}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[9px] font-mono tabular-nums font-medium"
                >
                  {r.year}
                </text>
                <text
                  x={barChartData.groupCenter(i)}
                  y={barChartData.height - 9}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[8.5px] font-mono tabular-nums"
                >
                  {r.yearIndex === 0 ? "Now" : `Yr ${r.yearIndex}`}
                </text>
              </g>
            );
          })}

          {barChartData.points.map((pt, i) => {
            const metric: ProjectionDrillDownMetric =
              pt.income >= pt.expenses ? "income" : "expenses";
            const segSuffix =
              pt.incomeSegments.length > 1
                ? ` (${pt.incomeSegments.map((seg) => `${seg.label} ${fmt(seg.value)}`).join(", ")})`
                : "";
            return (
              <rect
                key={pt.row.year}
                x={barChartData.padL + i * barChartData.groupSlotW}
                y={barChartData.padT}
                width={Math.max(4, barChartData.groupSlotW)}
                height={barChartData.innerH}
                fill="transparent"
                role="menuitem"
                tabIndex={0}
                aria-label={`Inspect year ${pt.row.year}: Income ${fmt(pt.income)}, Expenses ${fmt(pt.expenses)}`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => onHoverIdx(i)}
                onFocus={() => onHoverIdx(i)}
                onClick={() => onDrillDown(pt.row.year, metric)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onDrillDown(pt.row.year, metric);
                  }
                }}
              >
                <title>
                  {`${formatYearOffsetLabel(pt.row.yearIndex)} (${pt.row.year}): Income ${fmt(pt.income)}${segSuffix}, Expenses ${fmt(pt.expenses)}, Max Withdrawal (${safeWithdrawalRatePct}% SWR) ${fmt(pt.maxWithdrawal)} · Click to inspect`}
                </title>
              </rect>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          {barChartData.incomeSeries.length > 0 ? (
            barChartData.incomeSeries.map((s) =>
              s.key !== "__household__" ? (
                <PersonBadge
                  key={s.key}
                  personId={s.key}
                  people={people}
                  iconClassName="w-3 h-3 shrink-0"
                  className="text-xs font-medium px-1.5 py-0.5 rounded-md"
                  showJointIcon={false}
                >
                  {s.label} Income
                </PersonBadge>
              ) : (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 inline-block rounded-xs"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>{s.label} Income</span>
                </span>
              ),
            )
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" />
              <span>Income</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-rose-600 inline-block rounded-xs" />
            <span>Expenses</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-slate-300 dark:bg-slate-600 inline-block rounded-xs" />
            <span>Max Withdrawal ({safeWithdrawalRatePct}% SWR)</span>
          </span>
          {barChartData.fiIdx >= 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
              <span>
                {formatFiMilestoneLegend(
                  barChartData.fiIdx,
                  isFiReachedNow,
                  projection.rows,
                  projection.projectedFiYear,
                )}
              </span>
            </span>
          )}
        </div>
        <span className="font-mono tabular-nums">
          {barChartData.hasClippedWithdrawal
            ? `Bars capped at ${formatCompactAxis(barChartData.yMax, currency)} · `
            : ""}
          X-axis: Year · Years from now
        </span>
      </div>
    </div>
  );
}

interface ProjectionScheduleRowProps {
  row: FireProjectionRow;
  prevBal: number;
  isReal: boolean;
  isCurrentYear: boolean;
  isRetireYear: boolean;
  isFiYear: boolean;
  swrPct: number;
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  householdPeople: FirePerson[];
  primaryFallbackName: string | undefined;
  spouseFallbackName: string | undefined;
  fmtNum: (val: number) => string;
  onEditYear: (row: FireProjectionRow) => void;
  onDrillDown: (year: number, metric: ProjectionDrillDownMetric) => void;
}

function getScheduleRowBg(
  isCurrentYear: boolean,
  isRetireYear: boolean,
  isFiYear: boolean,
): string {
  if (isCurrentYear) return "bg-blue-50/75 dark:bg-blue-950/35";
  if (isRetireYear) return "bg-emerald-50/45 dark:bg-emerald-950/20";
  if (isFiYear) return "bg-amber-50/45 dark:bg-amber-950/20";
  return "";
}

function getScheduleRowAgeTitle(
  row: FireProjectionRow,
  primaryName: string,
  spouseName: string,
): string {
  const agePart =
    row.spouseAge !== null
      ? `${primaryName} ${row.age} / ${spouseName} ${row.spouseAge}`
      : `${primaryName} ${row.age}`;
  let offsetPart = `+${row.yearIndex} years from now`;
  if (row.yearIndex === 0) offsetPart = "Current year";
  else if (row.yearIndex === 1) offsetPart = "+1 year from now";
  return `${agePart} · ${offsetPart}`;
}

function ScheduleRowAgeCell({
  row: r,
  isCurrentYear,
  isFiYear,
  primaryPerson,
  spousePerson,
  householdPeople,
  ageTitle,
}: {
  row: FireProjectionRow;
  isCurrentYear: boolean;
  isFiYear: boolean;
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  householdPeople: FirePerson[];
  ageTitle: string;
}) {
  return (
    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
      <div className="flex flex-col gap-0.5 items-end">
        <div className="flex items-center justify-end gap-1.5">
          <span
            className={
              isCurrentYear
                ? "font-bold text-blue-700 dark:text-blue-300"
                : "font-semibold"
            }
          >
            {r.year}
          </span>
          <span
            className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400"
            title={ageTitle}
          >
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-0.5">
              <PersonIcon
                person={primaryPerson}
                people={householdPeople}
                className="w-3 h-3 shrink-0"
                showJointIcon={false}
              />
              <span>{r.age}</span>
            </span>
            {r.spouseAge !== null && (
              <span className="inline-flex items-center gap-0.5">
                <span
                  className="text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                >
                  /
                </span>
                <PersonIcon
                  person={spousePerson}
                  people={householdPeople}
                  className="w-3 h-3 shrink-0"
                  showJointIcon={false}
                />
                <span>{r.spouseAge}</span>
              </span>
            )}
          </span>
          {r.hasOverride && (
            <span className="text-[10px] font-sans font-medium text-blue-600 dark:text-blue-400">
              Custom
            </span>
          )}
        </div>
        {(isCurrentYear || isFiYear) && (
          <div className="flex flex-col gap-0.5 items-end">
            {isCurrentYear && (
              <span className="text-[10px] font-sans font-semibold text-blue-700 dark:text-blue-300 leading-tight">
                Current
              </span>
            )}
            {isFiYear && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-red-600 dark:text-red-400 leading-tight">
                <Flame className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0 fill-red-500/20 animate-flame-bounce" />
                FI Reached
              </span>
            )}
          </div>
        )}
      </div>
    </td>
  );
}

function ScheduleRowAnnualChangeCell({
  changeAmount,
  changePct,
  fmtNum,
}: {
  changeAmount: number;
  changePct: number | null;
  fmtNum: (val: number) => string;
}) {
  let colorClass = "text-slate-500 dark:text-slate-400";
  let formatted = "0";
  if (changeAmount > 0) {
    colorClass = "text-emerald-700 dark:text-emerald-400 font-medium";
    formatted = `+${fmtNum(changeAmount)}`;
  } else if (changeAmount < 0) {
    colorClass = "text-rose-700 dark:text-rose-400 font-medium";
    formatted = `-${fmtNum(Math.abs(changeAmount))}`;
  }
  const pctLabel =
    changePct === null
      ? null
      : changePct >= 0
        ? `+${changePct.toFixed(1)}%`
        : `${changePct.toFixed(1)}%`;

  return (
    <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur">
      <div className="inline-flex items-center justify-end gap-1">
        {changeAmount > 0 && (
          <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        )}
        {changeAmount < 0 && (
          <ArrowDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
        )}
        <span className={colorClass}>{formatted}</span>
        {pctLabel !== null && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
            ({pctLabel})
          </span>
        )}
      </div>
    </td>
  );
}

function ProjectionScheduleRow({
  row: r,
  prevBal,
  isReal,
  isCurrentYear,
  isRetireYear,
  isFiYear,
  swrPct,
  primaryPerson,
  spousePerson,
  householdPeople,
  primaryFallbackName,
  spouseFallbackName,
  fmtNum,
  onEditYear,
  onDrillDown,
}: ProjectionScheduleRowProps) {
  const startVal = isReal
    ? r.startingPortfolioReal
    : r.startingPortfolioNominal;
  const incVal = isReal ? r.incomeReal : r.incomeNominal;
  const expVal = isReal ? r.expensesReal : r.expensesNominal;
  const growthVal = isReal ? r.investmentGrowthReal : r.investmentGrowthNominal;
  const endVal = isReal ? r.endingPortfolioReal : r.endingPortfolioNominal;
  const changeAmount = endVal - prevBal;
  const changePct = prevBal > 0 ? (changeAmount / prevBal) * 100 : null;
  const wrMeta = getWithdrawalRateMeta(r.withdrawalPct, swrPct);
  const rowBg = getScheduleRowBg(isCurrentYear, isRetireYear, isFiYear);
  const pName = primaryPerson?.name.trim() || primaryFallbackName || "Primary";
  const sName = spousePerson?.name.trim() || spouseFallbackName || "Spouse";
  const ageTitle = getScheduleRowAgeTitle(r, pName, sName);
  const growthPositive = growthVal >= 0;

  return (
    <tr
      onClick={() => onEditYear(r)}
      className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/40 cursor-pointer transition-colors ${rowBg}`}
    >
      <ScheduleRowAgeCell
        row={r}
        isCurrentYear={isCurrentYear}
        isFiYear={isFiYear}
        primaryPerson={primaryPerson}
        spousePerson={spousePerson}
        householdPeople={householdPeople}
        ageTitle={ageTitle}
      />
      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap privacy-blur">
        {fmtNum(startVal)}
      </td>
      <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDrillDown(r.year, "income");
          }}
          aria-label={`Inspect ${r.year} income calculation (+${fmtNum(incVal)})`}
          title={`Click to see how ${r.year} income was calculated`}
          className="text-emerald-600 dark:text-emerald-400 font-medium hover:text-emerald-700 dark:hover:text-emerald-300 underline decoration-dotted decoration-emerald-300 dark:decoration-emerald-600 hover:decoration-emerald-500 underline-offset-4 cursor-pointer font-mono tabular-nums"
        >
          +{fmtNum(incVal)}
        </button>
      </td>
      <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDrillDown(r.year, "expenses");
          }}
          aria-label={`Inspect ${r.year} expenses calculation (-${fmtNum(expVal)})`}
          title={`Click to see how ${r.year} expenses were calculated`}
          className="text-orange-600 dark:text-orange-400 font-medium hover:text-orange-700 dark:hover:text-orange-300 underline decoration-dotted decoration-orange-300 dark:decoration-orange-600 hover:decoration-orange-500 underline-offset-4 cursor-pointer font-mono tabular-nums"
        >
          -{fmtNum(expVal)}
        </button>
      </td>
      <td
        className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur font-medium ${
          growthPositive
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-rose-600 dark:text-rose-400"
        }`}
      >
        {growthPositive
          ? `+${fmtNum(growthVal)}`
          : `-${fmtNum(Math.abs(growthVal))}`}
      </td>
      <td
        className={`px-3 py-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap privacy-blur ${
          r.shortfallNominal > 0
            ? "text-rose-700 dark:text-rose-400"
            : "text-slate-900 dark:text-slate-100"
        }`}
      >
        {fmtNum(endVal)}
      </td>
      <ScheduleRowAnnualChangeCell
        changeAmount={changeAmount}
        changePct={changePct}
        fmtNum={fmtNum}
      />
      <td
        className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur ${wrMeta.colorClass}`}
        title={wrMeta.title}
      >
        {r.withdrawalPct !== null ? `${r.withdrawalPct.toFixed(1)}%` : "—"}
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <span className="inline-flex items-center justify-center text-slate-400 hover:text-blue-600">
          <Edit3 className="w-3.5 h-3.5" />
        </span>
      </td>
    </tr>
  );
}

interface FireProjectionBasicTabProps {
  fireDoc: FireDocument;
  effectiveAssumptions: FireAssumptions;
  sources: ProjectionInputSources;
  projection: FireProjectionResult;
  basicMetrics: BasicSummaryMetrics;
  chartData: TrajectoryChartData | null;
  barChartData: CashflowBarChartData | null;
  xTickIndices: number[];
  activeRow: FireProjectionRow | null;
  hoveredIdx: number | null;
  showScenarioBand: boolean;
  capBarChartYAxis: boolean;
  isEmptyPlan: boolean;
  isReal: boolean;
  currency: string;
  currentYear: number;
  displayedHorizonAge: number;
  horizonYear: number;
  depletionYear: number | null;
  isFiReachedNow: boolean;
  yearsUntilFi: number | null;
  primaryPerson: FirePerson | null;
  spousePerson: FirePerson | null;
  householdPeople: FirePerson[];
  fmt: (val: number) => string;
  fmtNum: (val: number) => string;
  onCelebrate: () => void;
  onToggleScenarioBand: (next: boolean) => void;
  onToggleCapYAxis: (next: boolean) => void;
  onHoverIdx: (idx: number | null) => void;
  onDrillDown: (year: number, metric: ProjectionDrillDownMetric) => void;
  onEditYear: (row: FireProjectionRow) => void;
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string,
  ) => void;
  onUpdateIncomeWorksheet?: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string,
  ) => void;
  onGoToPortfolio: (subTab?: "overview" | "assets" | "valuations") => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}

export function FireProjectionBasicTab({
  fireDoc,
  effectiveAssumptions,
  sources,
  projection,
  basicMetrics,
  chartData,
  barChartData,
  xTickIndices,
  activeRow,
  hoveredIdx,
  showScenarioBand,
  capBarChartYAxis,
  isEmptyPlan,
  isReal,
  currency,
  currentYear,
  displayedHorizonAge,
  horizonYear,
  depletionYear,
  isFiReachedNow,
  yearsUntilFi,
  primaryPerson,
  spousePerson,
  householdPeople,
  fmt,
  fmtNum,
  onCelebrate,
  onToggleScenarioBand,
  onToggleCapYAxis,
  onHoverIdx,
  onDrillDown,
  onEditYear,
  onUpdateAssumptions,
  onUpdateIncomeWorksheet,
  onGoToPortfolio,
  onGoToIncome,
  onGoToExpenses,
}: FireProjectionBasicTabProps) {
  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          The Basic projection models your trajectory using steady expected
          investment returns, fixed inflation, with income (including pensions
          and windfalls) and expenses (including regular annual expenses as well
          as infrequent ones that occur only a few times over your lifetime) as
          modeled on the Income Worksheet and Expense Worksheets. Adjust market
          assumptions below, compare conservative/optimistic return bands, or
          customize individual years in the projection table.
        </p>
      </div>

      {isEmptyPlan && (
        <EmptyPlanNotice
          message="Add portfolio balances, income, and annual expenses to model a meaningful trajectory and year-by-year schedule."
          onGoToPortfolio={onGoToPortfolio}
          onGoToIncome={onGoToIncome}
          onGoToExpenses={onGoToExpenses}
        />
      )}

      <BasicKpiStrip
        isEmptyPlan={isEmptyPlan}
        isReal={isReal}
        currency={currency}
        displayedHorizonAge={displayedHorizonAge}
        horizonYear={horizonYear}
        depletionYear={depletionYear}
        depletionAge={projection.depletionAge}
        fiTargetToday={projection.fiTargetToday}
        isFiReachedNow={isFiReachedNow}
        yearsUntilFi={yearsUntilFi}
        projectedFiYear={projection.projectedFiYear}
        projectedFiAge={projection.projectedFiAge}
        effectiveAssumptions={effectiveAssumptions}
        basicMetrics={basicMetrics}
        fmt={fmt}
        onCelebrate={onCelebrate}
      />

      <FireWorldAssumptionsSection
        fireDoc={fireDoc}
        effectiveAssumptions={effectiveAssumptions}
        sources={sources}
        onUpdateAssumptions={onUpdateAssumptions}
        onUpdateIncomeWorksheet={onUpdateIncomeWorksheet}
      />

      <TrajectoryChartCard
        chartData={chartData}
        projection={projection}
        activeRow={activeRow}
        hoveredIdx={hoveredIdx}
        showScenarioBand={showScenarioBand}
        isReal={isReal}
        currency={currency}
        isFiReachedNow={isFiReachedNow}
        baselineSwrPct={fireDoc.assumptions.safeWithdrawalRatePct}
        fmt={fmt}
        onToggleScenarioBand={onToggleScenarioBand}
        onHoverIdx={onHoverIdx}
        onDrillDown={onDrillDown}
      />

      {barChartData && (
        <CashflowBarChartCard
          barChartData={barChartData}
          projection={projection}
          xTickIndices={xTickIndices}
          activeRow={activeRow}
          hoveredIdx={hoveredIdx}
          capBarChartYAxis={capBarChartYAxis}
          isReal={isReal}
          currency={currency}
          isFiReachedNow={isFiReachedNow}
          safeWithdrawalRatePct={effectiveAssumptions.safeWithdrawalRatePct}
          people={householdPeople}
          fmt={fmt}
          onToggleCapYAxis={onToggleCapYAxis}
          onHoverIdx={onHoverIdx}
          onDrillDown={onDrillDown}
        />
      )}

      {/* Year-by-Year Financial Projection Table */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Year-by-Year Schedule (
              {isReal ? "Today's Dollars" : "Nominal Dollars"})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click Income or Expenses values to inspect the calculation, or
              click a row to customize that year
            </p>
          </div>
        </div>

        <div className="overflow-x-auto thin-scrollbar">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal">
                  Year / Ages
                </th>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal">
                  Start
                </th>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal">
                  Income
                </th>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal">
                  Expenses
                </th>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal">
                  Growth
                </th>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal max-w-[82px]">
                  End Balance
                </th>
                <th
                  className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal max-w-[82px]"
                  title="Net portfolio balance change from previous year"
                >
                  Annual Change
                </th>
                <th
                  className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal max-w-[82px]"
                  title="Withdrawal rate: Total Expenses ÷ Starting Balance"
                >
                  Withdrawal Rate
                </th>
                <th className="text-center align-middle font-medium px-2 py-2 leading-tight whitespace-normal">
                  Edit
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {projection.rows.map((r, i) => {
                const prevBal =
                  i === 0
                    ? isReal
                      ? r.startingPortfolioReal
                      : r.startingPortfolioNominal
                    : isReal
                      ? projection.rows[i - 1].endingPortfolioReal
                      : projection.rows[i - 1].endingPortfolioNominal;
                return (
                  <ProjectionScheduleRow
                    key={r.year}
                    row={r}
                    prevBal={prevBal}
                    isReal={isReal}
                    isCurrentYear={r.year === currentYear}
                    isRetireYear={
                      r.age === effectiveAssumptions.targetRetirementAge
                    }
                    isFiYear={projection.projectedFiYear === r.year}
                    swrPct={effectiveAssumptions.safeWithdrawalRatePct}
                    primaryPerson={primaryPerson}
                    spousePerson={spousePerson}
                    householdPeople={householdPeople}
                    primaryFallbackName={sources.primaryName}
                    spouseFallbackName={sources.spouseName ?? undefined}
                    fmtNum={fmtNum}
                    onEditYear={onEditYear}
                    onDrillDown={onDrillDown}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
