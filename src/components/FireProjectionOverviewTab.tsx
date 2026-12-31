import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Flame,
  Hand,
  Info,
  ThumbsUp,
} from "lucide-react";
import type { FirePerson } from "../types/fire";
import { formatCompactAxis } from "../utils/chartHelpers";
import type {
  HistoricalBacktestSummary as HistoricalBacktestResult,
  MonteCarloSummary as MonteCarloResult,
  TrinitySummary as TrinityRuleSummary,
} from "../utils/fireModeling";
import type { FireProjectionSummary as FireProjectionResult } from "../utils/fireProjection";
import {
  type BasicSummaryMetrics,
  formatFiRangeLabel,
  getMonteCarloLabel,
  getSuccessRateBadgeClass,
  getSuccessRateTextClass,
  type NearTermSnapshotData,
  type PersonAgeEntry,
  SNAPSHOT_YEAR_GRADIENTS,
} from "../utils/fireProjectionViewHelpers";
import type {
  FireIncomeSubTab,
  FirePeopleAccountsSubTab,
  FireProjectionSubTab,
} from "../utils/urlRouting";
import { EmptyPlanNotice } from "./FireProjectionControls";
import type { ProjectionDrillDownMetric } from "./FireProjectionDrillDownSheet";
import type { ProjectionModelInfoKey } from "./FireProjectionInfoModals";
import { PersonBadge } from "./PersonBadge";

interface ModelCardCelebrateProps {
  visible: boolean;
  ariaLabel: string;
  onCelebrate: () => void;
}

function ModelCardCelebrateButton({
  visible,
  ariaLabel,
  onCelebrate,
}: ModelCardCelebrateProps) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onCelebrate}
      aria-label={ariaLabel}
      title="Celebrate!"
      className="shrink-0 p-0.5 -m-0.5 rounded-md hover:bg-orange-100/70 dark:hover:bg-orange-950/40 hover:scale-110 active:scale-95 transition-transform cursor-pointer"
    >
      <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-orange-500 fill-amber-400/40 animate-flame-bounce" />
    </button>
  );
}

interface ModelCardHeaderProps {
  title: React.ReactNode;
  infoAriaLabel: string;
  onOpenInfo: () => void;
  rightMeta: React.ReactNode;
}

function ModelCardHeader({
  title,
  infoAriaLabel,
  onOpenInfo,
  rightMeta,
}: ModelCardHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-1.5 sm:gap-2">
      <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
        <span className="text-[11.5px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
          {title}
        </span>
        <button
          type="button"
          onClick={onOpenInfo}
          aria-label={infoAriaLabel}
          title={infoAriaLabel}
          className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>
      {rightMeta}
    </div>
  );
}

interface BasicModelCardProps {
  isEmptyPlan: boolean;
  depletionYear: number | null;
  depletionAge: number | null;
  basicFundedPct: number;
  displayedHorizonAge: number;
  horizonYear: number;
  isFiReachedNow: boolean;
  projectedFiYear: number | null;
  projectedFiAge: number | null;
  basicHorizonEnding: number;
  fmt: (val: number) => string;
  onCelebrate: () => void;
  onOpenInfo: () => void;
  onExplore: () => void;
}

function getBasicCardTones(
  isEmptyPlan: boolean,
  depletionYear: number | null,
): { valueTone: string; statusTone: string } {
  if (isEmptyPlan) {
    return {
      valueTone: "text-slate-400 dark:text-slate-500",
      statusTone: "text-slate-500 dark:text-slate-400",
    };
  }
  if (depletionYear === null) {
    return {
      valueTone: "text-emerald-600 dark:text-emerald-400",
      statusTone: "text-emerald-700 dark:text-emerald-400",
    };
  }
  return {
    valueTone: "text-rose-600 dark:text-rose-400",
    statusTone: "text-rose-700 dark:text-rose-400",
  };
}

function BasicFiTimingValue({
  isEmptyPlan,
  isFiReachedNow,
  projectedFiYear,
  projectedFiAge,
}: {
  isEmptyPlan: boolean;
  isFiReachedNow: boolean;
  projectedFiYear: number | null;
  projectedFiAge: number | null;
}) {
  if (isEmptyPlan) return <>-</>;
  if (isFiReachedNow) return <>Reached now</>;
  if (projectedFiYear !== null) {
    return (
      <>
        <span className="sm:hidden">
          {projectedFiYear} ({projectedFiAge})
        </span>
        <span className="hidden sm:inline">
          {projectedFiYear} (Age {projectedFiAge})
        </span>
      </>
    );
  }
  return (
    <>
      <span className="sm:hidden">None</span>
      <span className="hidden sm:inline">Not reached</span>
    </>
  );
}

function BasicModelCard({
  isEmptyPlan,
  depletionYear,
  depletionAge,
  basicFundedPct,
  displayedHorizonAge,
  horizonYear,
  isFiReachedNow,
  projectedFiYear,
  projectedFiAge,
  basicHorizonEnding,
  fmt,
  onCelebrate,
  onOpenInfo,
  onExplore,
}: BasicModelCardProps) {
  const isSuccess = !isEmptyPlan && depletionYear === null;
  const { valueTone, statusTone } = getBasicCardTones(
    isEmptyPlan,
    depletionYear,
  );
  const statusLabel = isEmptyPlan
    ? "Add portfolio & expenses"
    : depletionYear === null
      ? `Funded to Age ${displayedHorizonAge}`
      : `Depletes Age ${depletionAge}`;

  return (
    <div
      className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
        isSuccess
          ? "bg-emerald-50/75 dark:bg-emerald-950/35"
          : "bg-white dark:bg-[#161D22]"
      }`}
    >
      <div className="space-y-1 sm:space-y-2">
        <ModelCardHeader
          title="Basic"
          infoAriaLabel="About the Basic model"
          onOpenInfo={onOpenInfo}
          rightMeta={
            <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
              Steady returns
            </span>
          }
        />
        <div className="flex items-center gap-1 sm:gap-1.5">
          <ModelCardCelebrateButton
            visible={isSuccess}
            ariaLabel="Celebrate Basic projection success"
            onCelebrate={onCelebrate}
          />
          <p
            className={`font-mono tabular-nums font-bold text-xl sm:text-2xl leading-tight ${valueTone}`}
          >
            {isEmptyPlan ? "-" : `${basicFundedPct}%`}
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${statusTone}`}
        >
          <ModelStatusIcon
            isEmptyPlan={isEmptyPlan}
            isSuccess={depletionYear === null}
          />
          <span className="truncate">{statusLabel}</span>
        </div>
      </div>

      <div
        className={`space-y-1 sm:space-y-2 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
          isSuccess
            ? "border-emerald-200/80 dark:border-emerald-900/60"
            : "border-slate-100 dark:border-slate-800/80"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">FI</span>
            <span className="hidden sm:inline">FI Timing</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
            <BasicFiTimingValue
              isEmptyPlan={isEmptyPlan}
              isFiReachedNow={isFiReachedNow}
              projectedFiYear={projectedFiYear}
              projectedFiAge={projectedFiAge}
            />
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">{horizonYear}</span>
            <span className="hidden sm:inline">Ending ({horizonYear})</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
            {fmt(basicHorizonEnding)}
          </span>
        </div>
        <button
          type="button"
          onClick={onExplore}
          className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
        >
          <span>Explore Basic</span>
          <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );
}

function ModelStatusIcon({
  isEmptyPlan,
  isSuccess,
}: {
  isEmptyPlan: boolean;
  isSuccess: boolean;
}) {
  if (isEmptyPlan)
    return <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />;
  if (isSuccess) {
    return <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />;
  }
  return <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />;
}

function getTrinityCardTones(
  isEmptyPlan: boolean,
  trinity: TrinityRuleSummary,
): { valueTone: string; statusTone: string } {
  if (isEmptyPlan) {
    return {
      valueTone: "text-slate-400 dark:text-slate-500",
      statusTone: "text-slate-500 dark:text-slate-400",
    };
  }
  if (trinity.passesRuleAtRetirement) {
    return {
      valueTone: "text-emerald-600 dark:text-emerald-400",
      statusTone: "text-emerald-700 dark:text-emerald-400",
    };
  }
  if (trinity.retirementCoveragePct >= 80) {
    return {
      valueTone: "text-amber-600 dark:text-amber-400",
      statusTone: "text-amber-700 dark:text-amber-400",
    };
  }
  return {
    valueTone: "text-rose-600 dark:text-rose-400",
    statusTone: "text-rose-700 dark:text-rose-400",
  };
}

function TrinityStatusLabel({
  isEmptyPlan,
  trinity,
}: {
  isEmptyPlan: boolean;
  trinity: TrinityRuleSummary;
}) {
  if (isEmptyPlan) return <>Add portfolio &amp; expenses</>;
  if (trinity.passesRuleAtRetirement) {
    return <>{`Meets ${trinity.swrPct}% target`}</>;
  }
  return (
    <>
      <span className="sm:hidden">
        Of {trinity.swrPct}% @ {trinity.targetRetirementAge}
      </span>
      <span className="hidden sm:inline">
        Of {trinity.swrPct}% target at Age {trinity.targetRetirementAge}
      </span>
    </>
  );
}

interface TrinityModelCardProps {
  isEmptyPlan: boolean;
  trinity: TrinityRuleSummary;
  fmt: (val: number) => string;
  onCelebrate: () => void;
  onOpenInfo: () => void;
  onAdjustSwr: () => void;
}

function TrinityModelCard({
  isEmptyPlan,
  trinity,
  fmt,
  onCelebrate,
  onOpenInfo,
  onAdjustSwr,
}: TrinityModelCardProps) {
  const isSuccess = !isEmptyPlan && trinity.passesRuleAtRetirement;
  const { valueTone, statusTone } = getTrinityCardTones(isEmptyPlan, trinity);
  const headlinePct = isEmptyPlan
    ? "-"
    : trinity.passesRuleAtRetirement
      ? "100%"
      : `${Math.min(99, Math.round(trinity.retirementCoveragePct))}%`;
  const impliedWrLabel =
    trinity.impliedSwrAtRetirementPct !== null
      ? `${trinity.impliedSwrAtRetirementPct.toFixed(1)}%`
      : "—";

  return (
    <div
      className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
        isSuccess
          ? "bg-emerald-50/75 dark:bg-emerald-950/35"
          : "bg-white dark:bg-[#161D22]"
      }`}
    >
      <div className="space-y-1 sm:space-y-2">
        <ModelCardHeader
          title={
            <>
              Trinity ({trinity.swrPct}%
              <span className="hidden sm:inline"> Rule</span>)
            </>
          }
          infoAriaLabel="About the Trinity Rule model"
          onOpenInfo={onOpenInfo}
          rightMeta={
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
              {trinity.retirementSpanYears}-yr study
            </span>
          }
        />
        <div className="flex items-center gap-1 sm:gap-1.5">
          <ModelCardCelebrateButton
            visible={isSuccess}
            ariaLabel="Celebrate Trinity Rule success"
            onCelebrate={onCelebrate}
          />
          <p
            className={`font-mono tabular-nums font-bold text-xl sm:text-2xl leading-tight ${valueTone}`}
          >
            {headlinePct}
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${statusTone}`}
        >
          <ModelStatusIcon
            isEmptyPlan={isEmptyPlan}
            isSuccess={trinity.passesRuleAtRetirement}
          />
          <span className="truncate">
            <TrinityStatusLabel isEmptyPlan={isEmptyPlan} trinity={trinity} />
          </span>
        </div>
      </div>

      <div
        className={`space-y-1 sm:space-y-1.5 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
          isSuccess
            ? "border-emerald-200/80 dark:border-emerald-900/60"
            : "border-slate-100 dark:border-slate-800/80"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">Hist. {trinity.swrPct}%</span>
            <span className="hidden sm:inline">
              Historic @ {trinity.swrPct}% SWR
            </span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
            {trinity.historicalBenchmarkSuccessPct.toFixed(1)}%
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0"
          title={`Safe withdrawal allowance at retirement (Age ${trinity.targetRetirementAge}) in today's dollars`}
        >
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">SWR</span>
            <span className="hidden sm:inline">
              SWR ({trinity.swrPct}% at Ret.)
            </span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
            {fmt(trinity.retirementSwrCapacity)}/yr
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0"
          title={`Projected annual spending need including tax at retirement (Age ${trinity.targetRetirementAge}) in today's dollars`}
        >
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">WR {impliedWrLabel}</span>
            <span className="hidden sm:inline">
              WR ({impliedWrLabel} at Ret.)
            </span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
            {fmt(trinity.annualRetirementNeedToday)}/yr
          </span>
        </div>
        <button
          type="button"
          onClick={onAdjustSwr}
          className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
        >
          <span>Adjust SWR</span>
          <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );
}

interface MonteCarloModelCardProps {
  isEmptyPlan: boolean;
  isReal: boolean;
  monteCarlo: MonteCarloResult;
  fmt: (val: number) => string;
  onCelebrate: () => void;
  onOpenInfo: () => void;
  onExplore: () => void;
}

function MonteCarloModelCard({
  isEmptyPlan,
  isReal,
  monteCarlo,
  fmt,
  onCelebrate,
  onOpenInfo,
  onExplore,
}: MonteCarloModelCardProps) {
  const isSuccess = !isEmptyPlan && monteCarlo.successRatePct >= 70;
  const medianVal = isReal
    ? monteCarlo.medianTerminalReal
    : monteCarlo.medianTerminalNominal;

  return (
    <div
      className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
        isSuccess
          ? "bg-emerald-50/75 dark:bg-emerald-950/35"
          : "bg-white dark:bg-[#161D22]"
      }`}
    >
      <div className="space-y-1 sm:space-y-2">
        <ModelCardHeader
          title="Monte Carlo"
          infoAriaLabel="About the Monte Carlo model"
          onOpenInfo={onOpenInfo}
          rightMeta={
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
              {monteCarlo.trialCount.toLocaleString()} trials
            </span>
          }
        />
        <div className="flex items-center gap-1 sm:gap-1.5">
          <ModelCardCelebrateButton
            visible={isSuccess}
            ariaLabel="Celebrate Monte Carlo success"
            onCelebrate={onCelebrate}
          />
          <p
            className={`font-mono tabular-nums font-bold text-xl sm:text-2xl leading-tight ${getSuccessRateTextClass(
              isEmptyPlan,
              monteCarlo.successRatePct,
            )}`}
          >
            {isEmptyPlan ? "-" : `${monteCarlo.successRatePct.toFixed(1)}%`}
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${getSuccessRateBadgeClass(
            isEmptyPlan,
            monteCarlo.successRatePct,
          )}`}
        >
          {isEmptyPlan ? (
            <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          ) : monteCarlo.successRatePct >= 70 ? (
            <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          )}
          <span className="truncate">
            {getMonteCarloLabel(isEmptyPlan, monteCarlo.successRatePct)}
          </span>
        </div>
      </div>

      <div
        className={`space-y-1 sm:space-y-2 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
          isSuccess
            ? "border-emerald-200/80 dark:border-emerald-900/60"
            : "border-slate-100 dark:border-slate-800/80"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">FI</span>
            <span className="hidden sm:inline">FI Year (P10–P90)</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
            {formatFiRangeLabel(
              isEmptyPlan,
              monteCarlo.fiReachedNow,
              monteCarlo.fiYearP10,
              monteCarlo.fiYearP90,
            )}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">Med.</span>
            <span className="hidden sm:inline">
              Median ({monteCarlo.horizonYear})
            </span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
            {fmt(medianVal)}
          </span>
        </div>
        <button
          type="button"
          onClick={onExplore}
          className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
        >
          <span className="sm:hidden">Monte Carlo</span>
          <span className="hidden sm:inline">Explore Monte Carlo</span>
          <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );
}

interface BackTestModelCardProps {
  isEmptyPlan: boolean;
  isReal: boolean;
  historical: HistoricalBacktestResult;
  fmt: (val: number) => string;
  onCelebrate: () => void;
  onOpenInfo: () => void;
  onExplore: () => void;
}

function BackTestModelCard({
  isEmptyPlan,
  isReal,
  historical,
  fmt,
  onCelebrate,
  onOpenInfo,
  onExplore,
}: BackTestModelCardProps) {
  const isSuccess = !isEmptyPlan && historical.successRatePct >= 70;
  const medianVal = isReal
    ? historical.medianEndingReal
    : (historical.yearlyPercentiles[historical.yearlyPercentiles.length - 1]
        ?.p50Nominal ?? historical.medianEndingReal);
  const fiMedianLabel = isEmptyPlan
    ? "-"
    : historical.fiReachedNow
      ? "Reached now"
      : historical.fiYearMedian !== null
        ? `${historical.fiYearMedian}`
        : "Not reached";

  return (
    <div
      className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
        isSuccess
          ? "bg-emerald-50/75 dark:bg-emerald-950/35"
          : "bg-white dark:bg-[#161D22]"
      }`}
    >
      <div className="space-y-1 sm:space-y-2">
        <ModelCardHeader
          title="Back Test"
          infoAriaLabel="About the Back Test model"
          onOpenInfo={onOpenInfo}
          rightMeta={
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
              {historical.totalCohorts} cohorts
            </span>
          }
        />
        <div className="flex items-center gap-1 sm:gap-1.5">
          <ModelCardCelebrateButton
            visible={isSuccess}
            ariaLabel="Celebrate Back Test success"
            onCelebrate={onCelebrate}
          />
          <p
            className={`font-mono tabular-nums font-bold text-xl sm:text-2xl leading-tight ${getSuccessRateTextClass(
              isEmptyPlan,
              historical.successRatePct,
            )}`}
          >
            {isEmptyPlan ? "-" : `${historical.successRatePct.toFixed(1)}%`}
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${getSuccessRateBadgeClass(
            isEmptyPlan,
            historical.successRatePct,
          )}`}
        >
          {isEmptyPlan ? (
            <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          ) : historical.successRatePct >= 70 ? (
            <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          )}
          <span className="truncate">
            {isEmptyPlan ? (
              "Add portfolio & expenses"
            ) : (
              <>
                <span className="sm:hidden">
                  {historical.survivedCount}/{historical.totalCohorts} survived
                </span>
                <span className="hidden sm:inline">
                  {historical.survivedCount}/{historical.totalCohorts} eras
                  survived
                </span>
              </>
            )}
          </span>
        </div>
      </div>

      <div
        className={`space-y-1 sm:space-y-2 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
          isSuccess
            ? "border-emerald-200/80 dark:border-emerald-900/60"
            : "border-slate-100 dark:border-slate-800/80"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">FI Med.</span>
            <span className="hidden sm:inline">FI Year (Median)</span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
            {fiMedianLabel}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
          <span className="text-slate-500 dark:text-slate-400 shrink-0">
            <span className="sm:hidden">Med.</span>
            <span className="hidden sm:inline">
              Median ({historical.horizonYear})
            </span>
          </span>
          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
            {fmt(medianVal)}
          </span>
        </div>
        <button
          type="button"
          onClick={onExplore}
          className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
        >
          <span className="sm:hidden">Back Test</span>
          <span className="hidden sm:inline">Explore Back Test</span>
          <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );
}

interface SnapshotYearStatusIconProps {
  isSelected: boolean;
  isWithinSwr: boolean | undefined;
}

function SnapshotYearStatusIcon({
  isSelected,
  isWithinSwr,
}: SnapshotYearStatusIconProps) {
  if (isWithinSwr === undefined) return null;
  if (isSelected) {
    return (
      <span className="w-3.5 h-3.5 rounded-full bg-white/95 inline-flex items-center justify-center shrink-0 shadow-2xs">
        {isWithinSwr ? (
          <ThumbsUp
            className="w-2.5 h-2.5 text-emerald-600"
            aria-hidden="true"
          />
        ) : (
          <Hand className="w-2.5 h-2.5 text-rose-600" aria-hidden="true" />
        )}
      </span>
    );
  }
  return isWithinSwr ? (
    <ThumbsUp
      className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
      aria-hidden="true"
    />
  ) : (
    <Hand
      className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0"
      aria-hidden="true"
    />
  );
}

interface SnapshotNetGrowthCardProps {
  snapshot: NearTermSnapshotData;
  currency: string;
  fmt: (val: number) => string;
}

function SnapshotNetGrowthCard({
  snapshot,
  currency,
  fmt,
}: SnapshotNetGrowthCardProps) {
  const positive = snapshot.netChange >= 0;
  const textTone = positive
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-rose-700 dark:text-rose-400";

  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        positive
          ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60"
          : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60"
      }`}
    >
      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
        Expected Net Portfolio Growth
      </p>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-0.5">
        <span
          className={`font-mono tabular-nums font-bold text-lg leading-tight privacy-blur ${textTone}`}
        >
          {positive ? "+" : "-"}
          {fmt(Math.abs(snapshot.netChange))}
        </span>
        {snapshot.netChangePct !== null && (
          <span
            className={`font-mono tabular-nums text-xs font-semibold ${textTone}`}
          >
            ({snapshot.netChangePct >= 0 ? "+" : ""}
            {snapshot.netChangePct.toFixed(1)}%)
          </span>
        )}
      </div>
      <p className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 privacy-blur">
        {formatCompactAxis(snapshot.startBalance, currency)} →{" "}
        {formatCompactAxis(snapshot.endBalance, currency)}
      </p>
    </div>
  );
}

interface SnapshotSwrCardProps {
  snapshot: NearTermSnapshotData;
  currency: string;
  fmt: (val: number) => string;
}

function SnapshotSwrCard({ snapshot, currency, fmt }: SnapshotSwrCardProps) {
  const tone = snapshot.isWithinSwr
    ? "text-emerald-700 dark:text-emerald-400"
    : "text-rose-700 dark:text-rose-400";

  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        snapshot.isWithinSwr
          ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60"
          : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
          Expenses vs {snapshot.swrPct}% SWR
        </p>
        {snapshot.effectiveWithdrawalRatePct !== null && (
          <span className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {snapshot.effectiveWithdrawalRatePct.toFixed(1)}% rate
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 mt-0.5">
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
          {Math.abs(snapshot.swrDelta) < 1 ? (
            <span className="font-mono tabular-nums font-bold text-base leading-tight text-emerald-700 dark:text-emerald-400">
              At {snapshot.swrPct}% SWR
            </span>
          ) : (
            <>
              <span
                className={`font-mono tabular-nums font-bold text-lg leading-tight privacy-blur ${tone}`}
              >
                {fmt(Math.abs(snapshot.swrDelta))}
              </span>
              <span className={`text-xs font-semibold ${tone}`}>
                {snapshot.isWithinSwr ? "below SWR" : "above SWR"}
              </span>
              {snapshot.swrDiffPct !== null && (
                <span
                  className={`font-mono tabular-nums text-xs font-semibold ${tone}`}
                >
                  ({snapshot.swrDiffPct > 0 ? "+" : ""}
                  {snapshot.swrDiffPct.toFixed(1)}%)
                </span>
              )}
            </>
          )}
        </div>
        {snapshot.isWithinSwr ? (
          <ThumbsUp
            className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
        ) : (
          <Hand
            className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0"
            aria-hidden="true"
          />
        )}
      </div>
      <p className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 privacy-blur">
        {formatCompactAxis(snapshot.totalExpenses, currency)} expenses vs{" "}
        {formatCompactAxis(snapshot.swrAmount, currency)} SWR
      </p>
    </div>
  );
}

interface SnapshotBreakdownBarsProps {
  snapshot: NearTermSnapshotData;
  currency: string;
  fmt: (val: number) => string;
  onDrillDown: (year: number, metric: ProjectionDrillDownMetric) => void;
}

function SnapshotBreakdownBars({
  snapshot,
  currency,
  fmt,
  onDrillDown,
}: SnapshotBreakdownBarsProps) {
  const swrMarkerLeftPct = Math.min(
    100,
    Math.max(0, (snapshot.swrAmount / snapshot.maxBar) * 100),
  );
  const netPositive = snapshot.netChange >= 0;

  return (
    <div className="lg:col-span-8 lg:pl-4 lg:border-l border-t lg:border-t-0 pt-2.5 lg:pt-0 border-slate-100 dark:border-slate-800/80 space-y-3 min-w-0">
      {/* Income + Portfolio Growth Row */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => onDrillDown(snapshot.year, "income")}
            className="font-medium text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
          >
            Income &amp; Growth
          </button>
          <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 privacy-blur">
            {fmt(snapshot.totalIncomeWithGrowth)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onDrillDown(snapshot.year, "income")}
          title="Click to inspect this year's income & growth breakdown"
          aria-label={`Inspect ${snapshot.year} income and growth breakdown`}
          className="w-full h-3 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
        >
          {snapshot.totalIncomeWithGrowth > 0 && (
            <span
              className="h-full flex overflow-hidden rounded-md transition-all duration-200"
              style={{
                width: `${(snapshot.totalIncomeWithGrowth / snapshot.maxBar) * 100}%`,
              }}
            >
              {snapshot.incomeSegments.map((seg) => (
                <span
                  key={seg.key}
                  title={`${seg.label}: ${fmt(seg.value)}`}
                  style={{
                    width: `${(seg.value / snapshot.totalIncomeWithGrowth) * 100}%`,
                    backgroundColor: seg.color,
                  }}
                  className="h-full border-r border-white/60 dark:border-[#161D22]/80 last:border-r-0"
                />
              ))}
            </span>
          )}
        </button>
        {snapshot.incomeLegend.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {snapshot.incomeLegend.map((seg) => (
              <span
                key={seg.key}
                className="inline-flex items-center gap-1 min-w-0"
              >
                <span
                  className="w-1.5 h-1.5 rounded-xs shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate max-w-[115px]">{seg.label}</span>
                <span className="font-mono tabular-nums privacy-blur">
                  {formatCompactAxis(seg.value, currency)}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Expenses Row with Color-Coded SWR Marker */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => onDrillDown(snapshot.year, "expenses")}
            className="font-medium text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
          >
            Expenses
          </button>
          <span className="font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400 privacy-blur">
            {fmt(snapshot.totalExpenses)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onDrillDown(snapshot.year, "expenses")}
          title="Click to inspect this year's expense breakdown"
          aria-label={`Inspect ${snapshot.year} expense breakdown`}
          className="relative w-full h-3 rounded-md bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
        >
          {snapshot.totalExpenses > 0 && (
            <span
              className="h-full flex overflow-hidden rounded-md transition-all duration-200"
              style={{
                width: `${(snapshot.totalExpenses / snapshot.maxBar) * 100}%`,
              }}
            >
              {snapshot.expenseSegments.map((seg) => (
                <span
                  key={seg.key}
                  title={`${seg.label}: ${fmt(seg.value)}`}
                  style={{
                    width: `${(seg.value / snapshot.totalExpenses) * 100}%`,
                    backgroundColor: seg.color,
                  }}
                  className="h-full border-r border-white/60 dark:border-[#161D22]/80 last:border-r-0"
                />
              ))}
            </span>
          )}
          {snapshot.swrAmount > 0 && (
            <span
              aria-hidden="true"
              title={`SWR (${snapshot.swrPct}%): ${fmt(snapshot.swrAmount)}/yr — ${
                snapshot.isWithinSwr
                  ? "Expenses within SWR"
                  : "Expenses exceed SWR"
              }`}
              style={{ left: `${swrMarkerLeftPct}%` }}
              className={`pointer-events-none absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full ring-1 ring-white dark:ring-[#161D22] ${
                snapshot.isWithinSwr
                  ? "bg-emerald-600 dark:bg-emerald-400"
                  : "bg-rose-600 dark:bg-rose-400"
              }`}
            />
          )}
        </button>
        {(snapshot.expenseLegend.length > 0 || snapshot.swrAmount > 0) && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {snapshot.expenseLegend.map((seg) => (
              <span
                key={seg.key}
                className="inline-flex items-center gap-1 min-w-0"
              >
                <span
                  className="w-1.5 h-1.5 rounded-xs shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate max-w-[115px]">{seg.label}</span>
                <span className="font-mono tabular-nums privacy-blur">
                  {formatCompactAxis(seg.value, currency)}
                </span>
              </span>
            ))}
            {snapshot.swrAmount > 0 && (
              <span
                title={`${snapshot.swrPct}% SWR of ${fmt(snapshot.startBalance)} starting portfolio (${fmt(snapshot.swrAmount / 12)}/mo) — expenses are ${snapshot.isWithinSwr ? "within" : "above"} SWR`}
                className={`inline-flex items-center gap-1 font-mono tabular-nums privacy-blur ${
                  snapshot.isWithinSwr
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-700 dark:text-rose-400"
                }`}
              >
                <span
                  className={`w-[3px] h-2.5 rounded-full shrink-0 ${
                    snapshot.isWithinSwr
                      ? "bg-emerald-600 dark:bg-emerald-400"
                      : "bg-rose-600 dark:bg-rose-400"
                  }`}
                />
                <span>
                  SWR ({snapshot.swrPct}%):{" "}
                  {formatCompactAxis(snapshot.swrAmount, currency)}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Net Portfolio Increase Row */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              onDrillDown(snapshot.year, netPositive ? "income" : "expenses")
            }
            className="font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            {netPositive ? "Net Portfolio Increase" : "Net Portfolio Drawdown"}
          </button>
          <div className="flex items-center gap-1.5 min-w-0">
            {snapshot.netChangePct !== null && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {snapshot.netChangePct >= 0 ? "+" : ""}
                {snapshot.netChangePct.toFixed(1)}%
              </span>
            )}
            <span
              className={`font-mono tabular-nums font-semibold privacy-blur ${
                netPositive
                  ? "text-blue-700 dark:text-blue-400"
                  : "text-rose-700 dark:text-rose-400"
              }`}
            >
              {netPositive ? "+" : "-"}
              {fmt(Math.abs(snapshot.netChange))}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            onDrillDown(snapshot.year, netPositive ? "income" : "expenses")
          }
          title={`Income & growth minus expenses = ${netPositive ? "+" : "-"}${fmt(Math.abs(snapshot.netChange))}`}
          aria-label={`Inspect ${snapshot.year} net portfolio change`}
          className="w-full h-3 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
        >
          {Math.abs(snapshot.netChange) > 0 && (
            <span
              className={`h-full rounded-md transition-all duration-200 ${
                netPositive
                  ? "bg-blue-600 dark:bg-blue-500"
                  : "bg-rose-500 dark:bg-rose-400"
              }`}
              style={{
                width: `${(Math.abs(snapshot.netChange) / snapshot.maxBar) * 100}%`,
              }}
            />
          )}
        </button>
      </div>
    </div>
  );
}

interface FireProjectionOverviewTabProps {
  isEmptyPlan: boolean;
  isReal: boolean;
  currency: string;
  currentYear: number;
  displayedHorizonAge: number;
  horizonYear: number;
  depletionYear: number | null;
  isFiReachedNow: boolean;
  safeWithdrawalRatePct: number;
  projection: FireProjectionResult;
  basicMetrics: BasicSummaryMetrics;
  trinity: TrinityRuleSummary;
  monteCarlo: MonteCarloResult;
  historical: HistoricalBacktestResult;
  snapshotYearOptions: number[];
  snapshotSwrStatusByYear: Map<number, boolean>;
  activeSnapshotYear: number;
  currentYearSnapshot: NearTermSnapshotData | null;
  currentYearPeopleAges: PersonAgeEntry[];
  people: FirePerson[];
  fmt: (val: number) => string;
  onSelectSnapshotYear: (year: number) => void;
  onCelebrate: () => void;
  onOpenModelInfo: (key: ProjectionModelInfoKey) => void;
  onSelectSubTab: (tab: FireProjectionSubTab) => void;
  onDrillDown: (year: number, metric: ProjectionDrillDownMetric) => void;
  onGoToPortfolio: (subTab?: "overview" | "assets" | "valuations") => void;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
}

export function FireProjectionOverviewTab({
  isEmptyPlan,
  isReal,
  currency,
  currentYear,
  displayedHorizonAge,
  horizonYear,
  depletionYear,
  isFiReachedNow,
  safeWithdrawalRatePct,
  projection,
  basicMetrics,
  trinity,
  monteCarlo,
  historical,
  snapshotYearOptions,
  snapshotSwrStatusByYear,
  activeSnapshotYear,
  currentYearSnapshot,
  currentYearPeopleAges,
  people,
  fmt,
  onSelectSnapshotYear,
  onCelebrate,
  onOpenModelInfo,
  onSelectSubTab,
  onDrillDown,
  onGoToPortfolio,
  onGoToPeopleAccounts,
  onGoToIncome,
  onGoToExpenses,
}: FireProjectionOverviewTabProps) {
  return (
    <div className="space-y-4">
      {isEmptyPlan && (
        <EmptyPlanNotice
          message="Add portfolio balances, income, and annual expenses to generate meaningful financial independence projections."
          onGoToPortfolio={onGoToPortfolio}
          onGoToIncome={onGoToIncome}
          onGoToExpenses={onGoToExpenses}
        />
      )}

      {/* All-Models Success Summary Comparison */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-3 py-2 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
          <div>
            <h2 className="font-display font-semibold text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 leading-snug">
              Long Term Forecast Model
            </h2>
            <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              Success &amp; readiness through Age {displayedHorizonAge} (
              {horizonYear})
            </p>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 xl:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800">
          <BasicModelCard
            isEmptyPlan={isEmptyPlan}
            depletionYear={depletionYear}
            depletionAge={projection.depletionAge}
            basicFundedPct={basicMetrics.basicFundedPct}
            displayedHorizonAge={displayedHorizonAge}
            horizonYear={horizonYear}
            isFiReachedNow={isFiReachedNow}
            projectedFiYear={projection.projectedFiYear}
            projectedFiAge={projection.projectedFiAge}
            basicHorizonEnding={basicMetrics.basicHorizonEnding}
            fmt={fmt}
            onCelebrate={onCelebrate}
            onOpenInfo={() => onOpenModelInfo("basic")}
            onExplore={() => onSelectSubTab("basic")}
          />
          <TrinityModelCard
            isEmptyPlan={isEmptyPlan}
            trinity={trinity}
            fmt={fmt}
            onCelebrate={onCelebrate}
            onOpenInfo={() => onOpenModelInfo("trinity")}
            onAdjustSwr={() => onSelectSubTab("basic")}
          />
          <MonteCarloModelCard
            isEmptyPlan={isEmptyPlan}
            isReal={isReal}
            monteCarlo={monteCarlo}
            fmt={fmt}
            onCelebrate={onCelebrate}
            onOpenInfo={() => onOpenModelInfo("montecarlo")}
            onExplore={() => onSelectSubTab("montecarlo")}
          />
          <BackTestModelCard
            isEmptyPlan={isEmptyPlan}
            isReal={isReal}
            historical={historical}
            fmt={fmt}
            onCelebrate={onCelebrate}
            onOpenInfo={() => onOpenModelInfo("backtesting")}
            onExplore={() => onSelectSubTab("backtesting")}
          />
        </div>
      </div>

      {/* Near Term Snapshot Section */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Near Term Forecast
          </h2>
          {snapshotYearOptions.length > 0 && (
            <div
              role="tablist"
              aria-label="Select near-term snapshot year"
              className="inline-flex items-stretch gap-1 rounded-xl bg-slate-100/90 dark:bg-slate-900/80 p-1 border border-slate-200/80 dark:border-slate-800 max-w-full overflow-x-auto"
            >
              {snapshotYearOptions.map((yr, idx) => {
                const isSelected = yr === activeSnapshotYear;
                const relativeLabel =
                  yr === currentYear
                    ? "This year"
                    : yr === currentYear + 1
                      ? "Next year"
                      : null;
                const step =
                  SNAPSHOT_YEAR_GRADIENTS[
                    Math.min(idx, SNAPSHOT_YEAR_GRADIENTS.length - 1)
                  ];
                const isWithinSwr = snapshotSwrStatusByYear.get(yr);

                return (
                  <button
                    key={yr}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    title={
                      isWithinSwr === undefined
                        ? `${yr}`
                        : `${yr}: Expenses ${
                            isWithinSwr ? "within" : "above"
                          } ${safeWithdrawalRatePct}% SWR`
                    }
                    onClick={() => onSelectSnapshotYear(yr)}
                    className={`min-w-[60px] px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer shrink-0 ${
                      isSelected ? step.active : step.inactive
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <span className="text-[11px] font-mono tabular-nums font-semibold leading-none">
                        {yr}
                      </span>
                      <SnapshotYearStatusIcon
                        isSelected={isSelected}
                        isWithinSwr={isWithinSwr}
                      />
                    </span>
                    <span
                      className={`text-[9px] font-medium leading-none whitespace-nowrap ${
                        isSelected ? step.subActive : step.subInactive
                      }`}
                    >
                      {relativeLabel ?? "\u00A0"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4">
          <div className="lg:col-span-4 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100">
                {activeSnapshotYear} Snapshot
              </span>
            </div>

            {currentYearSnapshot && (
              <SnapshotNetGrowthCard
                snapshot={currentYearSnapshot}
                currency={currency}
                fmt={fmt}
              />
            )}

            {currentYearSnapshot && (
              <SnapshotSwrCard
                snapshot={currentYearSnapshot}
                currency={currency}
                fmt={fmt}
              />
            )}

            <button
              type="button"
              onClick={() => onGoToPeopleAccounts?.("people")}
              className="text-left group cursor-pointer space-y-0.5 min-w-0"
            >
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Household Ages
              </span>
              <div className="flex items-center gap-x-2 overflow-x-auto no-scrollbar whitespace-nowrap text-xs text-slate-800 dark:text-slate-200">
                {currentYearPeopleAges.map((person, idx) => (
                  <span
                    key={person.id}
                    className="inline-flex items-center gap-1 shrink-0"
                  >
                    {idx > 0 && (
                      <span
                        className="text-slate-300 dark:text-slate-600 mr-0.5"
                        aria-hidden="true"
                      >
                        ·
                      </span>
                    )}
                    <PersonBadge
                      personId={person.id}
                      people={people}
                      iconClassName="w-3 h-3 shrink-0"
                      className="text-xs font-medium px-1.5 py-0.5 rounded-md"
                      showJointIcon={false}
                    >
                      {person.name}
                    </PersonBadge>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {person.age}
                    </span>
                  </span>
                ))}
              </div>
            </button>
          </div>

          {currentYearSnapshot && (
            <SnapshotBreakdownBars
              snapshot={currentYearSnapshot}
              currency={currency}
              fmt={fmt}
              onDrillDown={onDrillDown}
            />
          )}
        </div>
      </div>
    </div>
  );
}
