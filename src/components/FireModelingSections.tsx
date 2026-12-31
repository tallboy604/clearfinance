import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Info,
  PieChart,
  RefreshCw,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  X,
} from "lucide-react";
import type { FireAssumptions, FireModelingSettings } from "../types/fire";
import { formatCompactAxis } from "../utils/chartHelpers";
import {
  type DerivedPortfolioMix,
  type HistoricalBacktestSummary,
  type HistoricalCohortResult,
  MODELING_REGIME_PRESETS,
  type MonteCarloSummary,
} from "../utils/fireModeling";
import {
  type CohortFilterMode,
  type CohortSortField,
  findActiveRegimePreset,
  type HistChartGeometry,
  type HouseholdPartners,
  isRegimePresetActive,
  type McFanChartGeometry,
  resolveCohortFiMeta,
  successToneClass,
} from "../utils/fireModelingCharts";
import type { FireProjectionSummary } from "../utils/fireProjection";
import { NOTABLE_HISTORICAL_EVENTS } from "../utils/historicalMarketData";
import type { ModelingInfoTopic } from "./FireModelingInfoModals";
import { FiStatusIcon } from "./FiStatusIcon";
import { PersonIcon } from "./PersonBadge";

export function MonteCarloKpiStrip({
  monteCarlo,
  deterministicProjection,
  effectiveAssumptions,
  mcFiSummary,
  baseYear,
  isReal,
  isEmptyPlan,
  currency,
  fmt,
  onCelebrate,
}: {
  monteCarlo: MonteCarloSummary;
  deterministicProjection: FireProjectionSummary;
  effectiveAssumptions: FireAssumptions;
  mcFiSummary: { headline: string; detail: string };
  baseYear: number;
  isReal: boolean;
  isEmptyPlan: boolean;
  currency: string;
  fmt: (val: number) => string;
  onCelebrate?: () => void;
}) {
  const baselineFunded = deterministicProjection.depletionAge === null;
  const swrTone = isEmptyPlan
    ? "text-slate-400 dark:text-slate-500"
    : baselineFunded
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400";
  const p10Term = isReal
    ? monteCarlo.p10TerminalReal
    : monteCarlo.p10TerminalNominal;
  const p90Term = isReal
    ? monteCarlo.p90TerminalReal
    : monteCarlo.p90TerminalNominal;

  return (
    <div className="bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-2 md:grid-cols-3 gap-px">
      <div className="col-span-2 md:col-span-1 bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">
              Success (Age {monteCarlo.horizonAge})
            </span>
            <span className="hidden sm:inline">
              Success Rate through Age {monteCarlo.horizonAge} (
              {monteCarlo.horizonYear})
            </span>
          </p>
          <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            {monteCarlo.trialCount.toLocaleString()} trials
          </span>
        </div>
        <div className="flex items-center justify-between md:justify-start gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {!isEmptyPlan && monteCarlo.successRatePct >= 70 && (
              <button
                type="button"
                onClick={() => onCelebrate?.()}
                aria-label="Celebrate Monte Carlo success"
                title="Celebrate!"
                className="shrink-0 p-0.5 -m-0.5 rounded-md hover:bg-orange-100/70 dark:hover:bg-orange-950/40 hover:scale-110 active:scale-95 transition-transform cursor-pointer"
              >
                <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-orange-500 fill-amber-400/40 animate-flame-bounce" />
              </button>
            )}
            <p
              className={`font-mono tabular-nums font-bold text-xl sm:text-2xl leading-tight ${
                isEmptyPlan
                  ? "text-slate-400 dark:text-slate-500"
                  : successToneClass(monteCarlo.successRatePct)
              }`}
            >
              {isEmptyPlan ? "-" : `${monteCarlo.successRatePct.toFixed(1)}%`}
            </p>
            <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums self-baseline">
              Monte Carlo
            </span>
          </div>
          <p className="md:hidden text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {effectiveAssumptions.safeWithdrawalRatePct}% SWR:{" "}
            <span className={swrTone}>
              {isEmptyPlan
                ? "-"
                : baselineFunded
                  ? "Funded"
                  : `Depl. ${deterministicProjection.depletionAge}`}
            </span>
          </p>
        </div>
        <p className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {effectiveAssumptions.safeWithdrawalRatePct}% SWR baseline:{" "}
          <span className={swrTone}>
            {isEmptyPlan
              ? "-"
              : baselineFunded
                ? "Funded to horizon"
                : `Depletes Age ${deterministicProjection.depletionAge}`}
          </span>
        </p>
      </div>

      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">FI Year</span>
            <span className="hidden sm:inline">
              FI Year Range (10th – 90th Pct)
            </span>
          </p>
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur shrink-0">
            Target{" "}
            {formatCompactAxis(deterministicProjection.fiTargetToday, currency)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <FiStatusIcon
            achieved={monteCarlo.fiReachedNow}
            yearsUntilFi={
              monteCarlo.fiYearMedian !== null
                ? Math.max(0, monteCarlo.fiYearMedian - baseYear)
                : null
            }
            isEmptyPlan={isEmptyPlan}
          />
          <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate">
            {mcFiSummary.headline}
          </p>
          {!monteCarlo.fiReachedNow &&
            monteCarlo.fiAgeP10 !== null &&
            monteCarlo.fiAgeP90 !== null && (
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                Age{" "}
                {monteCarlo.fiAgeP10 === monteCarlo.fiAgeP90
                  ? monteCarlo.fiAgeP10
                  : `${monteCarlo.fiAgeP10}–${monteCarlo.fiAgeP90}`}
              </span>
            )}
        </div>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
          {mcFiSummary.detail}
        </p>
      </div>

      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">Median</span>
            <span className="hidden sm:inline">
              Median Terminal Balance ({isReal ? "Today's $" : "Nominal"})
            </span>
          </p>
          <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            Age {monteCarlo.horizonAge}
          </span>
        </div>
        <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
          {fmt(
            isReal
              ? monteCarlo.medianTerminalReal
              : monteCarlo.medianTerminalNominal,
          )}
        </p>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
          <span className="sm:hidden">
            P10: {formatCompactAxis(p10Term, currency)} · P90:{" "}
            {formatCompactAxis(p90Term, currency)}
          </span>
          <span className="hidden sm:inline">
            P10 downside: {formatCompactAxis(p10Term, currency)} · P90 upside:{" "}
            {formatCompactAxis(p90Term, currency)}
          </span>
        </p>
      </div>
    </div>
  );
}

function HistoricalWorstCaseCard({
  worstCohort,
  isReal,
  fmt,
  onSelectCohortYear,
  onOpenInfo,
}: {
  worstCohort: HistoricalCohortResult | null;
  isReal: boolean;
  fmt: (val: number) => string;
  onSelectCohortYear: (year: number) => void;
  onOpenInfo: () => void;
}) {
  const tone =
    worstCohort && !worstCohort.survived
      ? "text-rose-600 dark:text-rose-400"
      : "text-amber-600 dark:text-amber-400";
  const eventSuffix = worstCohort?.notableEventShort
    ? ` · ${worstCohort.notableEventShort}`
    : "";

  return (
    <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors min-w-0">
      <div className="flex items-center justify-between gap-1 sm:gap-2">
        <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">Worst Case</span>
            <span className="hidden sm:inline">
              Worst Case Balance ({isReal ? "Today's $" : "Nominal"})
            </span>
          </p>
          <button
            type="button"
            onClick={onOpenInfo}
            aria-label="About Worst Case Balance"
            title="About Worst Case Balance"
            className="p-0.5 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
        <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
          {worstCohort ? (
            <>
              <span className="sm:hidden">{worstCohort.startYear}</span>
              <span className="hidden sm:inline">
                {worstCohort.startYear} cohort
              </span>
            </>
          ) : (
            "—"
          )}
        </span>
      </div>
      <button
        type="button"
        disabled={!worstCohort}
        onClick={() => worstCohort && onSelectCohortYear(worstCohort.startYear)}
        className="w-full text-left space-y-0.5 sm:space-y-1 disabled:cursor-default cursor-pointer min-w-0"
      >
        <p
          className={`font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight truncate privacy-blur ${tone}`}
        >
          {worstCohort
            ? fmt(isReal ? worstCohort.endingReal : worstCohort.endingNominal)
            : "—"}
        </p>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
          {!worstCohort ? (
            "No cohorts evaluated"
          ) : !worstCohort.survived && worstCohort.depletionAge !== null ? (
            <>
              <span className="sm:hidden">
                Depl. Age {worstCohort.depletionAge}
              </span>
              <span className="hidden sm:inline">
                Depleted Age {worstCohort.depletionAge} (
                {worstCohort.depletionYear}){eventSuffix}
              </span>
            </>
          ) : (
            <>
              <span className="sm:hidden">
                Survived · {worstCohort.first5YrRealCagrPct.toFixed(1)}%/yr
              </span>
              <span className="hidden sm:inline">
                Survived · 1st 5yr {worstCohort.first5YrRealCagrPct.toFixed(1)}
                %/yr{eventSuffix}
              </span>
            </>
          )}
        </p>
      </button>
    </div>
  );
}

export function HistoricalKpiStrip({
  historical,
  deterministicProjection,
  effectiveAssumptions,
  histFiSummary,
  baseYear,
  isReal,
  isEmptyPlan,
  currency,
  fmt,
  onSelectInfoTopic,
  onSelectCohortYear,
  onCelebrate,
}: {
  historical: HistoricalBacktestSummary;
  deterministicProjection: FireProjectionSummary;
  effectiveAssumptions: FireAssumptions;
  histFiSummary: { headline: string; detail: string };
  baseYear: number;
  isReal: boolean;
  isEmptyPlan: boolean;
  currency: string;
  fmt: (val: number) => string;
  onSelectInfoTopic: (topic: ModelingInfoTopic) => void;
  onSelectCohortYear: (year: number) => void;
  onCelebrate?: () => void;
}) {
  const baselineFunded = deterministicProjection.depletionAge === null;
  const histFiAgeP10 =
    historical.fiYearP10 !== null
      ? effectiveAssumptions.currentAge + (historical.fiYearP10 - baseYear)
      : null;
  const histFiAgeP90 =
    historical.fiYearP90 !== null
      ? effectiveAssumptions.currentAge + (historical.fiYearP90 - baseYear)
      : null;
  const terminalRow =
    historical.yearlyPercentiles[historical.yearlyPercentiles.length - 1] ??
    null;
  const medianEnd = terminalRow
    ? isReal
      ? terminalRow.p50Real
      : terminalRow.p50Nominal
    : historical.medianEndingReal;
  const p10End = terminalRow
    ? isReal
      ? terminalRow.p10Real
      : terminalRow.p10Nominal
    : historical.p10EndingReal;
  const p90End = terminalRow
    ? isReal
      ? terminalRow.p90Real
      : terminalRow.p90Nominal
    : 0;

  return (
    <div className="bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-2 xl:grid-cols-4 gap-px">
      <HistoricalSuccessCard
        historical={historical}
        safeWithdrawalRatePct={effectiveAssumptions.safeWithdrawalRatePct}
        baselineFunded={baselineFunded}
        depletionAge={deterministicProjection.depletionAge}
        isEmptyPlan={isEmptyPlan}
        onOpenInfo={() => onSelectInfoTopic("histKpiSuccess")}
        onCelebrate={onCelebrate}
      />

      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
            <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">FI Year</span>
              <span className="hidden sm:inline">
                Historical FI Year (P10–P90)
              </span>
            </p>
            <button
              type="button"
              onClick={() => onSelectInfoTopic("histKpiFiYear")}
              aria-label="About Historical FI Year"
              title="About Historical FI Year"
              className="p-0.5 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur shrink-0">
            Target{" "}
            {formatCompactAxis(deterministicProjection.fiTargetToday, currency)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <FiStatusIcon
            achieved={historical.fiReachedNow}
            yearsUntilFi={
              historical.fiYearMedian !== null
                ? Math.max(0, historical.fiYearMedian - baseYear)
                : null
            }
            isEmptyPlan={isEmptyPlan}
          />
          <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate">
            {histFiSummary.headline}
          </p>
          {!historical.fiReachedNow &&
            histFiAgeP10 !== null &&
            histFiAgeP90 !== null && (
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                Age{" "}
                {histFiAgeP10 === histFiAgeP90
                  ? histFiAgeP10
                  : `${histFiAgeP10}–${histFiAgeP90}`}
              </span>
            )}
        </div>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
          {histFiSummary.detail}
        </p>
      </div>

      <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
            <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">Median</span>
              <span className="hidden sm:inline">
                Median Terminal ({isReal ? "Today's $" : "Nominal"})
              </span>
            </p>
            <button
              type="button"
              onClick={() => onSelectInfoTopic("histKpiMedian")}
              aria-label="About Median Terminal Balance"
              title="About Median Terminal Balance"
              className="p-0.5 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
          <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
            Age {historical.horizonAge}
          </span>
        </div>
        <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
          {fmt(medianEnd)}
        </p>
        <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
          P10: {formatCompactAxis(p10End, currency)} · P90:{" "}
          {formatCompactAxis(p90End, currency)}
        </p>
      </div>

      <HistoricalWorstCaseCard
        worstCohort={historical.worstCohort}
        isReal={isReal}
        fmt={fmt}
        onSelectCohortYear={onSelectCohortYear}
        onOpenInfo={() => onSelectInfoTopic("histKpiWorst")}
      />
    </div>
  );
}

function RegimeSliderCard({
  shortLabel,
  fullLabel,
  valueText,
  valueClass,
  accentClass,
  min,
  max,
  step,
  minLabel,
  maxLabel,
  value,
  onChange,
}: {
  shortLabel: string;
  fullLabel: string;
  valueText: string;
  valueClass: string;
  accentClass: string;
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
      <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
        <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{fullLabel}</span>
        </span>
        <span
          className={`font-mono tabular-nums font-semibold shrink-0 ${valueClass}`}
        >
          {valueText}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer ${accentClass}`}
      />
      <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </label>
  );
}

export function MonteCarloControlsPanel({
  controlsSectionRef,
  showControls,
  settings,
  monteCarlo,
  effectiveWeights,
  onSetShowControls,
  onUpdateSettings,
  onRerunTrials,
  onResetDefaults,
  onSelectInfoTopic,
}: {
  controlsSectionRef: React.RefObject<HTMLDivElement | null>;
  showControls: boolean;
  settings: FireModelingSettings;
  monteCarlo: MonteCarloSummary;
  effectiveWeights: Pick<
    DerivedPortfolioMix,
    "equityPct" | "bondPct" | "cashPct"
  >;
  onSetShowControls: (open: boolean) => void;
  onUpdateSettings: (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label?: string,
  ) => void;
  onRerunTrials: () => void;
  onResetDefaults: () => void;
  onSelectInfoTopic: (topic: ModelingInfoTopic) => void;
}) {
  const activeRegime = findActiveRegimePreset(settings);
  const mixText = `${effectiveWeights.equityPct.toFixed(0)}/${effectiveWeights.bondPct.toFixed(0)}/${effectiveWeights.cashPct.toFixed(0)}`;

  if (!showControls) {
    return (
      <div
        ref={controlsSectionRef}
        className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-2xs"
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3.5 sm:gap-y-1 text-[11px] sm:text-xs leading-tight min-w-0 flex-1">
          <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 shrink-0">
            Monte Carlo
          </span>
          <div className="flex items-center gap-1 min-w-0 truncate">
            <TrendingUp
              className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              E[r]
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
              {monteCarlo.expectedNominalReturnPct.toFixed(1)}%
            </span>
            <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums">
              ({monteCarlo.expectedRealReturnPct.toFixed(1)}% real)
            </span>
          </div>
          <span
            className="hidden sm:inline text-slate-200 dark:text-slate-700"
            aria-hidden="true"
          >
            |
          </span>
          <div className="flex items-center gap-1 min-w-0 truncate">
            <Activity
              className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0"
              aria-hidden="true"
            />
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              <span className="sm:hidden">Vol (σ)</span>
              <span className="hidden sm:inline">Volatility (σ)</span>
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
              {monteCarlo.estimatedPortfolioVolPct.toFixed(1)}%
            </span>
          </div>
          <span
            className="hidden sm:inline text-slate-200 dark:text-slate-700"
            aria-hidden="true"
          >
            |
          </span>
          <div className="flex items-center gap-1 min-w-0 truncate">
            <Repeat
              className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0"
              aria-hidden="true"
            />
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              Trials
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
              {monteCarlo.trialCount.toLocaleString()}
            </span>
          </div>
          <span
            className="hidden sm:inline text-slate-200 dark:text-slate-700"
            aria-hidden="true"
          >
            |
          </span>
          <div className="flex items-center gap-1 min-w-0 truncate">
            <PieChart
              className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0"
              aria-hidden="true"
            />
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              Mix
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
              {mixText}
            </span>
          </div>
          <span
            className="hidden lg:inline text-slate-200 dark:text-slate-700"
            aria-hidden="true"
          >
            |
          </span>
          <div className="hidden sm:flex items-center gap-1.5 min-w-0 truncate">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${activeRegime ? "bg-indigo-500" : "bg-slate-400"}`}
              aria-hidden="true"
            />
            <span className="text-slate-500 dark:text-slate-400 shrink-0">
              Regime
            </span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeRegime ? activeRegime.label : "Custom"}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSetShowControls(true)}
          aria-expanded={false}
          aria-label="Edit Market Conditions and Trials"
          className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>Edit</span>
          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={controlsSectionRef}
      className="bg-white dark:bg-[#161D22] border border-blue-200 dark:border-blue-900/60 rounded-xl overflow-hidden shadow-sm transition-all"
    >
      <div className="px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
              Market Conditions &amp; Trials
            </h2>
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              E[r]: {monteCarlo.expectedNominalReturnPct.toFixed(1)}% nom /{" "}
              {monteCarlo.expectedRealReturnPct.toFixed(1)}% real · σ:{" "}
              {monteCarlo.estimatedPortfolioVolPct.toFixed(1)}% · Mix: {mixText}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSetShowControls(false)}
          aria-expanded={true}
          className="min-h-[34px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
        >
          <span>Done</span>
          <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>
      </div>

      <div className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-4 bg-slate-50/40 dark:bg-[#11161A]/60">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
          <RegimeSliderCard
            shortLabel="Equity Ret."
            fullLabel="Equity Return"
            valueText={`${settings.equityMeanPct.toFixed(1)}%`}
            valueClass="text-indigo-700 dark:text-indigo-300"
            accentClass="accent-indigo-600"
            min={-5}
            max={20}
            step={0.1}
            minLabel="-5%"
            maxLabel="20%"
            value={settings.equityMeanPct}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, equityMeanPct: val }),
                "Adjust expected equity return",
              )
            }
          />
          <RegimeSliderCard
            shortLabel="Eq. Vol (σ)"
            fullLabel="Equity Vol (σ)"
            valueText={`${settings.equityStdDevPct.toFixed(1)}%`}
            valueClass="text-indigo-700 dark:text-indigo-300"
            accentClass="accent-indigo-600"
            min={0}
            max={45}
            step={0.5}
            minLabel="0%"
            maxLabel="45%"
            value={settings.equityStdDevPct}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, equityStdDevPct: Math.max(0, val) }),
                "Adjust equity volatility",
              )
            }
          />
          <RegimeSliderCard
            shortLabel="Bond Ret."
            fullLabel="Bond Return"
            valueText={`${settings.bondMeanPct.toFixed(1)}%`}
            valueClass="text-teal-700 dark:text-teal-300"
            accentClass="accent-teal-600"
            min={-5}
            max={15}
            step={0.1}
            minLabel="-5%"
            maxLabel="15%"
            value={settings.bondMeanPct}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, bondMeanPct: val }),
                "Adjust expected bond return",
              )
            }
          />
          <RegimeSliderCard
            shortLabel="Bond Vol (σ)"
            fullLabel="Bond Vol (σ)"
            valueText={`${settings.bondStdDevPct.toFixed(1)}%`}
            valueClass="text-teal-700 dark:text-teal-300"
            accentClass="accent-teal-600"
            min={0}
            max={30}
            step={0.1}
            minLabel="0%"
            maxLabel="30%"
            value={settings.bondStdDevPct}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, bondStdDevPct: Math.max(0, val) }),
                "Adjust bond volatility",
              )
            }
          />
          <RegimeSliderCard
            shortLabel="Cash Ret."
            fullLabel="Cash Return"
            valueText={`${settings.cashMeanPct.toFixed(1)}%`}
            valueClass="text-slate-800 dark:text-slate-200"
            accentClass="accent-slate-600"
            min={-2}
            max={12}
            step={0.1}
            minLabel="-2%"
            maxLabel="12%"
            value={settings.cashMeanPct}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, cashMeanPct: val }),
                "Adjust cash return",
              )
            }
          />
          <RegimeSliderCard
            shortLabel="Infl. Vol (σ)"
            fullLabel="Inflation Vol (σ)"
            valueText={`${settings.inflationStdDevPct.toFixed(1)}%`}
            valueClass="text-amber-700 dark:text-amber-300"
            accentClass="accent-amber-600"
            min={0}
            max={10}
            step={0.1}
            minLabel="0%"
            maxLabel="10%"
            value={settings.inflationStdDevPct}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, inflationStdDevPct: Math.max(0, val) }),
                "Adjust inflation volatility",
              )
            }
          />
          <RegimeSliderCard
            shortLabel="Eq–Bond Corr"
            fullLabel="Eq–Bond Corr"
            valueText={`${settings.equityBondCorr >= 0 ? "+" : ""}${settings.equityBondCorr.toFixed(2)}`}
            valueClass="text-slate-800 dark:text-slate-200"
            accentClass="accent-indigo-600"
            min={-0.9}
            max={0.9}
            step={0.05}
            minLabel="-0.9"
            maxLabel="+0.9"
            value={settings.equityBondCorr}
            onChange={(val) =>
              onUpdateSettings(
                (p) => ({ ...p, equityBondCorr: val }),
                "Adjust equity-bond correlation",
              )
            }
          />
          <label className="space-y-1 sm:space-y-1.5 flex flex-col justify-between bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
            <span className="block text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-300">
              Trials (N)
            </span>
            <select
              value={settings.trialCount}
              onChange={(e) =>
                onUpdateSettings(
                  (p) => ({ ...p, trialCount: Number(e.target.value) }),
                  "Change Monte Carlo trial count",
                )
              }
              className="w-full min-h-[26px] sm:min-h-[32px] bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
            >
              <option value={500}>500</option>
              <option value={1000}>1,000</option>
              <option value={2000}>2,000</option>
              <option value={2500}>2,500</option>
              <option value={5000}>5,000</option>
              <option value={10000}>10,000</option>
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 min-w-0">
            <span className="inline-flex items-center gap-0.5 sm:gap-1 mr-0.5 sm:mr-1 shrink-0 whitespace-nowrap">
              <span className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span className="sm:hidden">Regime:</span>
                <span className="hidden sm:inline">Market Regime:</span>
              </span>
              <button
                type="button"
                onClick={() => onSelectInfoTopic("marketRegime")}
                aria-label="About Market Regime presets"
                title="About Market Regime presets"
                className="p-0.5 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </span>
            {MODELING_REGIME_PRESETS.map((preset) => {
              const isActive = isRegimePresetActive(settings, preset);
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() =>
                    onUpdateSettings(
                      (prev) => ({ ...prev, ...preset.patch }),
                      `Apply ${preset.label} volatility preset`,
                    )
                  }
                  className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10.5px] sm:text-[11px] font-medium border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isActive
                      ? "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300"
                      : "bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 sm:ml-auto shrink-0">
            <button
              type="button"
              onClick={onRerunTrials}
              className="min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              Re-run Trials
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              className="min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SampleTrialPaths({ paths }: { paths: string[] }) {
  const seenPaths = new Map<string, number>();
  return (
    <>
      {paths.map((d) => {
        const count = (seenPaths.get(d) ?? 0) + 1;
        seenPaths.set(d, count);
        const pathKey = count === 1 ? d : `${d}#${count}`;
        return (
          <path
            key={pathKey}
            d={d}
            fill="none"
            stroke="#6366f1"
            strokeOpacity="0.18"
            strokeWidth="0.85"
          />
        );
      })}
    </>
  );
}

export function MonteCarloFanChartCard({
  mcChart,
  monteCarlo,
  isReal,
  isEmptyPlan,
  currency,
  seed,
  showSamplePaths,
  mcHoveredIdx,
  fmt,
  onSetShowSamplePaths,
  onSetMcHoveredIdx,
  onOpenInfo,
}: {
  mcChart: McFanChartGeometry;
  monteCarlo: MonteCarloSummary;
  isReal: boolean;
  isEmptyPlan: boolean;
  currency: string;
  seed: number;
  showSamplePaths: boolean;
  mcHoveredIdx: number | null;
  fmt: (val: number) => string;
  onSetShowSamplePaths: (show: boolean) => void;
  onSetMcHoveredIdx: (idx: number | null) => void;
  onOpenInfo: () => void;
}) {
  const hoverRow =
    mcHoveredIdx !== null ? monteCarlo.yearlyPercentiles[mcHoveredIdx] : null;
  const hoverText = hoverRow
    ? `${hoverRow.year} (Age ${hoverRow.age}) · P10: ${fmt(
        isReal ? hoverRow.p10Real : hoverRow.p10Nominal,
      )} · Median (P50): ${fmt(
        isReal ? hoverRow.p50Real : hoverRow.p50Nominal,
      )} · P90: ${fmt(
        isReal ? hoverRow.p90Real : hoverRow.p90Nominal,
      )} · Survival: ${isEmptyPlan ? "-" : `${hoverRow.survivalPct.toFixed(1)}%`}`
    : "Hover or tap any year to inspect P10 / P50 / P90 distribution and survival odds";

  const medianFiAnchorLeft =
    mcChart.fiMedianIdx > monteCarlo.yearlyPercentiles.length * 0.72;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Monte Carlo Portfolio Percentile Fan (
              {isReal ? "Today's Dollars" : "Nominal Dollars"})
            </h2>
            <button
              type="button"
              onClick={onOpenInfo}
              aria-label="About the Monte Carlo Percentile Fan chart"
              title="About this chart"
              className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-blur">
            {hoverText}
          </p>
          <p className="sm:hidden text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            Swipe chart horizontally · Tap a year to inspect
          </p>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={showSamplePaths}
            onChange={(e) => onSetShowSamplePaths(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Show sample trial paths</span>
        </label>
      </div>

      <div className="w-full overflow-x-auto thin-scrollbar pb-1">
        <svg
          viewBox={`0 0 ${mcChart.width} ${mcChart.height}`}
          className="w-full min-w-[560px] h-auto block select-none"
          role="img"
          aria-label="Monte Carlo portfolio trajectory percentile chart"
          onMouseLeave={() => onSetMcHoveredIdx(null)}
        >
          {mcChart.yTicks.map((tick) => (
            <g key={`${tick.val}-${tick.y}`}>
              <line
                x1={mcChart.padL}
                x2={mcChart.width - mcChart.padR}
                y1={tick.y}
                y2={tick.y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="1"
              />
              <text
                x={mcChart.padL - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {formatCompactAxis(tick.val, currency)}
              </text>
            </g>
          ))}
          <path d={mcChart.bandOuter} fill="#4f46e5" fillOpacity="0.11" />
          <path d={mcChart.bandInner} fill="#4f46e5" fillOpacity="0.19" />
          {showSamplePaths && <SampleTrialPaths paths={mcChart.samplePaths} />}
          <path
            d={mcChart.targetPath}
            fill="none"
            stroke="#d97706"
            strokeWidth="1.25"
            strokeDasharray="5 4"
          />
          {mcChart.baselinePath && (
            <path
              d={mcChart.baselinePath}
              fill="none"
              stroke="#059669"
              strokeWidth="1.35"
              strokeDasharray="4 3"
            />
          )}
          <path
            d={mcChart.medianPath}
            fill="none"
            stroke="#4f46e5"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {mcChart.fiMedianIdx >= 0 && (
            <g>
              <line
                x1={mcChart.xAt(mcChart.fiMedianIdx)}
                x2={mcChart.xAt(mcChart.fiMedianIdx)}
                y1={mcChart.padT}
                y2={mcChart.padT + mcChart.innerH}
                stroke="#dc2626"
                strokeWidth="1.25"
                strokeDasharray="3 3"
              />
              <text
                x={
                  medianFiAnchorLeft
                    ? mcChart.xAt(mcChart.fiMedianIdx) - 5
                    : mcChart.xAt(mcChart.fiMedianIdx) + 5
                }
                y={mcChart.padT + 11}
                textAnchor={medianFiAnchorLeft ? "end" : "start"}
                className="fill-red-600 dark:fill-red-400 text-[10px] font-semibold"
              >
                Median FI ({monteCarlo.fiYearMedian})
              </text>
            </g>
          )}
          {mcChart.xTicks.map((i) => {
            const pt = monteCarlo.yearlyPercentiles[i];
            return (
              <g key={pt.year}>
                <text
                  x={mcChart.xAt(i)}
                  y={mcChart.height - 20}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[10.5px] font-mono tabular-nums font-medium"
                >
                  {pt.year}
                </text>
                <text
                  x={mcChart.xAt(i)}
                  y={mcChart.height - 6}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[9.5px] font-mono tabular-nums"
                >
                  Age {pt.age}
                </text>
              </g>
            );
          })}
          {mcHoveredIdx !== null && mcChart.p50[mcHoveredIdx] !== undefined && (
            <g>
              <line
                x1={mcChart.xAt(mcHoveredIdx)}
                x2={mcChart.xAt(mcHoveredIdx)}
                y1={mcChart.padT}
                y2={mcChart.padT + mcChart.innerH}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-500"
                strokeWidth="1"
              />
              <circle
                cx={mcChart.xAt(mcHoveredIdx)}
                cy={mcChart.yAt(mcChart.p90[mcHoveredIdx])}
                r="2.75"
                fill="#6366f1"
              />
              <circle
                cx={mcChart.xAt(mcHoveredIdx)}
                cy={mcChart.yAt(mcChart.p50[mcHoveredIdx])}
                r="3.5"
                fill="#4f46e5"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={mcChart.xAt(mcHoveredIdx)}
                cy={mcChart.yAt(mcChart.p10[mcHoveredIdx])}
                r="2.75"
                fill="#6366f1"
              />
            </g>
          )}
          {monteCarlo.yearlyPercentiles.map((pt, i) => {
            const colW =
              mcChart.innerW / Math.max(1, monteCarlo.yearlyPercentiles.length);
            return (
              <rect
                key={pt.year}
                x={mcChart.xAt(i) - colW / 2}
                y={mcChart.padT}
                width={Math.max(8, colW)}
                height={mcChart.innerH}
                fill="transparent"
                role="menuitem"
                tabIndex={0}
                aria-label={`Inspect ${pt.year} (Age ${pt.age})`}
                className="cursor-crosshair focus:outline-none"
                onMouseEnter={() => onSetMcHoveredIdx(i)}
                onClick={() => onSetMcHoveredIdx(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSetMcHoveredIdx(i);
                  }
                }}
                onTouchStart={() => onSetMcHoveredIdx(i)}
              />
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-indigo-600 inline-block" />
            <span>Median (50th Pct)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-indigo-600/30 inline-block rounded-xs" />
            <span>25th–75th Band</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-indigo-600/12 inline-block rounded-xs" />
            <span>10th–90th Band</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-600 inline-block" />
            <span>Baseline Projection</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
            <span>FI Target</span>
          </span>
        </div>
        <span className="font-mono tabular-nums">
          Seed #{seed} · {monteCarlo.trialCount.toLocaleString()} paths
        </span>
      </div>
    </div>
  );
}

export function HistoricalBacktestChartCard({
  histChart,
  historical,
  activeSelectedCohort,
  wrapHistoricalPeriods,
  wrapToggleRef,
  isReal,
  currency,
  histHoveredIdx,
  fmt,
  onSetHistHoveredIdx,
  onSelectCohortYear,
  onToggleWrap,
  onOpenInfo,
}: {
  histChart: HistChartGeometry;
  historical: HistoricalBacktestSummary;
  activeSelectedCohort: HistoricalCohortResult | null;
  wrapHistoricalPeriods: boolean;
  wrapToggleRef: React.RefObject<HTMLLabelElement | null>;
  isReal: boolean;
  currency: string;
  histHoveredIdx: number | null;
  fmt: (val: number) => string;
  onSetHistHoveredIdx: (idx: number | null) => void;
  onSelectCohortYear: (year: number) => void;
  onToggleWrap: (checked: boolean) => void;
  onOpenInfo: () => void;
}) {
  const hoverRow =
    histHoveredIdx !== null
      ? historical.yearlyPercentiles[histHoveredIdx]
      : null;
  const wrappedSuffix =
    historical.wrappedCohortsCount > 0
      ? ` · ${historical.wrappedCohortsCount} cycle-wrapped`
      : "";
  const selectedSuffix = activeSelectedCohort
    ? ` · ${activeSelectedCohort.startYear} Cohort: ${fmt(histChart.selectedVals[histHoveredIdx ?? 0] ?? 0)}`
    : "";
  const subtitleText = hoverRow
    ? `Yr ${hoverRow.yearIndex} (Age ${hoverRow.age}) · Hist Median: ${fmt(
        isReal ? hoverRow.p50Real : hoverRow.p50Nominal,
      )} · 10th Pct: ${fmt(
        isReal ? hoverRow.p10Real : hoverRow.p10Nominal,
      )}${selectedSuffix}`
    : `${historical.totalCohorts} rolling ${historical.horizonYears}-year paths evaluated (${historical.fullCohortsCount} full sequential${wrappedSuffix})`;
  const worst = historical.worstCohort;

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Rolling Historical Market Cohorts (
              {isReal ? "Today's Dollars" : "Nominal Dollars"})
            </h2>
            <button
              type="button"
              onClick={onOpenInfo}
              aria-label="About Rolling Historical Market Cohorts chart"
              title="About this chart"
              className="p-1 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-blur">
            {subtitleText}
          </p>
        </div>
        <label
          ref={wrapToggleRef}
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          <input
            type="checkbox"
            checked={wrapHistoricalPeriods}
            onChange={(e) => onToggleWrap(e.target.checked)}
            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
          />
          <span>Include recent cohorts (wrap past 2024)</span>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
          Highlight Cohort:
        </span>
        {NOTABLE_HISTORICAL_EVENTS.filter((ev) =>
          historical.cohorts.some((c) => c.startYear === ev.startYear),
        ).map((ev) => (
          <button
            key={ev.startYear}
            type="button"
            title={ev.summary}
            onClick={() => onSelectCohortYear(ev.startYear)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              activeSelectedCohort?.startYear === ev.startYear
                ? "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200"
                : "bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            {ev.label}
          </button>
        ))}
        {worst && (
          <button
            type="button"
            onClick={() => onSelectCohortYear(worst.startYear)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              activeSelectedCohort?.startYear === worst.startYear
                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200"
                : "bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            }`}
          >
            Worst Case ({worst.startYear})
          </button>
        )}
      </div>

      <div className="w-full overflow-x-auto thin-scrollbar pb-1">
        <svg
          viewBox={`0 0 ${histChart.width} ${histChart.height}`}
          className="w-full min-w-[560px] h-auto block select-none"
          role="img"
          aria-label="Historical backtest cohort trajectory chart"
          onMouseLeave={() => onSetHistHoveredIdx(null)}
        >
          {histChart.yTicks.map((tick) => (
            <g key={`${tick.val}-${tick.y}`}>
              <line
                x1={histChart.padL}
                x2={histChart.width - histChart.padR}
                y1={tick.y}
                y2={tick.y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="1"
              />
              <text
                x={histChart.padL - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {formatCompactAxis(tick.val, currency)}
              </text>
            </g>
          ))}
          {histChart.cohortLines.map((line) => (
            <path
              key={line.startYear}
              d={line.path}
              fill="none"
              stroke={line.survived ? "#14b8a6" : "#f43f5e"}
              strokeOpacity={line.survived ? 0.14 : 0.34}
              strokeWidth={line.survived ? 0.75 : 1}
            />
          ))}
          <path
            d={histChart.targetPath}
            fill="none"
            stroke="#d97706"
            strokeWidth="1.25"
            strokeDasharray="5 4"
          />
          <path
            d={histChart.p10Path}
            fill="none"
            stroke="#64748b"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
          <path
            d={histChart.medianPath}
            fill="none"
            stroke="#0f766e"
            strokeWidth="1.75"
          />
          {histChart.selectedPath && (
            <path
              d={histChart.selectedPath}
              fill="none"
              stroke={activeSelectedCohort?.survived ? "#d97706" : "#e11d48"}
              strokeWidth="2"
              strokeLinecap="round"
            />
          )}
          {histChart.xTicks.map((i) => {
            const pt = historical.yearlyPercentiles[i];
            return (
              <g key={pt.year}>
                <text
                  x={histChart.xAt(i)}
                  y={histChart.height - 20}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[10.5px] font-mono tabular-nums font-medium"
                >
                  Yr {pt.yearIndex}
                </text>
                <text
                  x={histChart.xAt(i)}
                  y={histChart.height - 6}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[9.5px] font-mono tabular-nums"
                >
                  Age {pt.age}
                </text>
              </g>
            );
          })}
          {histHoveredIdx !== null &&
            histChart.p50[histHoveredIdx] !== undefined && (
              <g>
                <line
                  x1={histChart.xAt(histHoveredIdx)}
                  x2={histChart.xAt(histHoveredIdx)}
                  y1={histChart.padT}
                  y2={histChart.padT + histChart.innerH}
                  stroke="currentColor"
                  className="text-slate-400 dark:text-slate-500"
                  strokeWidth="1"
                />
                <circle
                  cx={histChart.xAt(histHoveredIdx)}
                  cy={histChart.yAt(histChart.p50[histHoveredIdx])}
                  r="3.5"
                  fill="#0f766e"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
                {histChart.selectedVals[histHoveredIdx] !== undefined && (
                  <circle
                    cx={histChart.xAt(histHoveredIdx)}
                    cy={histChart.yAt(histChart.selectedVals[histHoveredIdx])}
                    r="3.5"
                    fill={
                      activeSelectedCohort?.survived ? "#d97706" : "#e11d48"
                    }
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                )}
              </g>
            )}
          {historical.yearlyPercentiles.map((pt, i) => {
            const colW =
              histChart.innerW /
              Math.max(1, historical.yearlyPercentiles.length);
            return (
              <rect
                key={pt.year}
                x={histChart.xAt(i) - colW / 2}
                y={histChart.padT}
                width={Math.max(8, colW)}
                height={histChart.innerH}
                fill="transparent"
                role="menuitem"
                tabIndex={0}
                aria-label={`Inspect Year ${pt.yearIndex} (Age ${pt.age})`}
                className="cursor-crosshair focus:outline-none"
                onMouseEnter={() => onSetHistHoveredIdx(i)}
                onClick={() => onSetHistHoveredIdx(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSetHistHoveredIdx(i);
                  }
                }}
                onTouchStart={() => onSetHistHoveredIdx(i)}
              />
            );
          })}
        </svg>
      </div>

      {activeSelectedCohort && (
        <SelectedCohortFooter
          cohort={activeSelectedCohort}
          horizonAge={historical.horizonAge}
          isReal={isReal}
          fmt={fmt}
        />
      )}
    </div>
  );
}

function HistoricalSuccessCard({
  historical,
  safeWithdrawalRatePct,
  baselineFunded,
  depletionAge,
  isEmptyPlan,
  onOpenInfo,
  onCelebrate,
}: {
  historical: HistoricalBacktestSummary;
  safeWithdrawalRatePct: number;
  baselineFunded: boolean;
  depletionAge: number | null;
  isEmptyPlan: boolean;
  onOpenInfo: () => void;
  onCelebrate?: () => void;
}) {
  return (
    <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
      <div className="flex items-center justify-between gap-1 sm:gap-2">
        <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
          <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            <span className="sm:hidden">
              Success (Age {historical.horizonAge})
            </span>
            <span className="hidden sm:inline">
              Historical Success (Age {historical.horizonAge})
            </span>
          </p>
          <button
            type="button"
            onClick={onOpenInfo}
            aria-label="About Historical Success"
            title="About Historical Success"
            className="p-0.5 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
        <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
          {historical.totalCohorts} cohorts
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
        {!isEmptyPlan && historical.successRatePct >= 70 && (
          <button
            type="button"
            onClick={() => onCelebrate?.()}
            aria-label="Celebrate Historical Backtest success"
            title="Celebrate!"
            className="shrink-0 p-0.5 -m-0.5 rounded-md hover:bg-orange-100/70 dark:hover:bg-orange-950/40 hover:scale-110 active:scale-95 transition-transform cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-orange-500 fill-amber-400/40 animate-flame-bounce" />
          </button>
        )}
        <p
          className={`font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight ${
            isEmptyPlan
              ? "text-slate-400 dark:text-slate-500"
              : successToneClass(historical.successRatePct)
          }`}
        >
          {isEmptyPlan ? "-" : `${historical.successRatePct.toFixed(1)}%`}
        </p>
        <span className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate self-baseline">
          {isEmptyPlan ? (
            "-"
          ) : (
            <>
              {historical.survivedCount}/{historical.totalCohorts}
              <span className="hidden sm:inline"> survived</span>
            </>
          )}
        </span>
      </div>
      <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
        {safeWithdrawalRatePct}% SWR:{" "}
        <span
          className={
            isEmptyPlan
              ? "text-slate-400 dark:text-slate-500"
              : baselineFunded
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
          }
        >
          {isEmptyPlan
            ? "-"
            : baselineFunded
              ? "Funded"
              : `Depletes ${depletionAge}`}
        </span>
      </p>
    </div>
  );
}

function SelectedCohortFooter({
  cohort,
  horizonAge,
  isReal,
  fmt,
}: {
  cohort: HistoricalCohortResult;
  horizonAge: number;
  isReal: boolean;
  fmt: (val: number) => string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          Selected Cohort: {cohort.startYear}
          {cohort.notableEventLabel ? ` (${cohort.notableEventLabel})` : ""}
        </span>
        <span className="font-mono tabular-nums">
          1st 5-Yr Real CAGR:{" "}
          <span
            className={
              cohort.first5YrRealCagrPct >= 0
                ? "text-emerald-600 dark:text-emerald-400 font-medium"
                : "text-rose-600 dark:text-rose-400 font-medium"
            }
          >
            {cohort.first5YrRealCagrPct >= 0 ? "+" : ""}
            {cohort.first5YrRealCagrPct.toFixed(1)}%/yr
          </span>
        </span>
        <span className="font-mono tabular-nums">
          Outcome:{" "}
          <span
            className={
              cohort.survived
                ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                : "text-rose-600 dark:text-rose-400 font-semibold"
            }
          >
            {cohort.survived
              ? `Funded through Age ${horizonAge}`
              : `Depleted at Age ${cohort.depletionAge}`}
          </span>
        </span>
      </div>
      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 privacy-blur">
        Ending: {fmt(isReal ? cohort.endingReal : cohort.endingNominal)}
      </span>
    </div>
  );
}

function HistoricalCohortRow({
  cohort,
  isSelected,
  isReal,
  isEmptyPlan,
  horizonAge,
  baseYear,
  partners,
  fmt,
  onSelect,
}: {
  cohort: HistoricalCohortResult;
  isSelected: boolean;
  isReal: boolean;
  isEmptyPlan: boolean;
  horizonAge: number;
  baseYear: number;
  partners: HouseholdPartners;
  fmt: (val: number) => string;
  onSelect: () => void;
}) {
  const endVal = isReal ? cohort.endingReal : cohort.endingNominal;
  const meta = resolveCohortFiMeta(cohort, baseYear, partners);

  return (
    <tr
      onClick={onSelect}
      className={`cursor-pointer transition-colors ${
        isSelected
          ? "bg-amber-50/75 dark:bg-amber-950/30"
          : "hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
      }`}
    >
      <td className="px-4 py-2 whitespace-nowrap">
        <div className="flex items-center gap-1.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          <span>{cohort.startYear}</span>
          {cohort.notableEventShort && (
            <span className="text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              · {cohort.notableEventLabel}
            </span>
          )}
        </div>
        <div
          className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
          title={
            cohort.isWrapped
              ? "Wraps past 2024 back to 1928 to complete the full horizon"
              : undefined
          }
        >
          {cohort.isWrapped ? (
            <span className="inline-flex items-center gap-1">
              <span>2024</span>
              <RotateCcw
                className="w-2.5 h-2.5 text-slate-400 dark:text-slate-500 shrink-0"
                aria-label="wraps to"
              />
              <span>1928 (wrapped)</span>
            </span>
          ) : (
            `${cohort.startYear}–${cohort.endCalendarYear}`
          )}
        </div>
      </td>
      <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
        <div
          className={`font-semibold ${
            cohort.first5YrRealCagrPct >= 0
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          {cohort.first5YrRealCagrPct >= 0 ? "+" : ""}
          {cohort.first5YrRealCagrPct.toFixed(1)}%/yr
        </div>
        {cohort.first5YrRealReturns.length > 0 && (
          <div className="flex items-center justify-end gap-1.5 text-[10px] leading-tight mt-0.5">
            {cohort.first5YrRealReturns.map((yr) => (
              <span
                key={yr.year}
                title={`${yr.year}: ${yr.returnPct >= 0 ? "+" : ""}${yr.returnPct.toFixed(1)}% real return`}
                className={
                  yr.returnPct >= 0
                    ? "text-emerald-600/80 dark:text-emerald-400/80"
                    : "text-rose-600/80 dark:text-rose-400/80"
                }
              >
                {yr.returnPct >= 0 ? "+" : ""}
                {Math.round(yr.returnPct)}%
              </span>
            ))}
          </div>
        )}
      </td>
      <td className="px-3 py-2 whitespace-nowrap" title={meta.partnerAgeTitle}>
        {meta.yearsToFi !== null ? (
          <div>
            <div
              className={`font-mono tabular-nums font-semibold ${meta.fiToneClass}`}
            >
              {meta.yearsToFi === 0
                ? "Now (0 yrs)"
                : `${meta.yearsToFi} ${meta.yearsToFi === 1 ? "yr" : "yrs"}`}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <span>{cohort.fiYear}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5">
                <PersonIcon
                  person={partners.primaryPerson}
                  people={partners.people}
                  className="w-3 h-3 shrink-0"
                  showJointIcon={false}
                />
                <span>{meta.fiPrimaryAge}</span>
              </span>
              {meta.fiSpouseAge !== null && partners.spousePerson && (
                <span className="inline-flex items-center gap-0.5">
                  <span
                    className="text-slate-300 dark:text-slate-600"
                    aria-hidden="true"
                  >
                    /
                  </span>
                  <PersonIcon
                    person={partners.spousePerson}
                    people={partners.people}
                    className="w-3 h-3 shrink-0"
                    showJointIcon={false}
                  />
                  <span>{meta.fiSpouseAge}</span>
                </span>
              )}
            </div>
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-500 font-mono">
            —
          </span>
        )}
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        {isEmptyPlan ? (
          <span className="text-slate-400 dark:text-slate-500 font-mono">
            -
          </span>
        ) : cohort.survived ? (
          <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1.5">
            <Check
              className="w-3.5 h-3.5 shrink-0 text-emerald-500/80 dark:text-emerald-400/80"
              aria-hidden="true"
            />
            <span>Funded to {horizonAge}</span>
          </span>
        ) : (
          <span className="text-rose-600 dark:text-rose-400 font-medium inline-flex items-center gap-1.5">
            <X
              className="w-3.5 h-3.5 shrink-0 text-rose-500/80 dark:text-rose-400/80"
              aria-hidden="true"
            />
            <span>Depleted Age {cohort.depletionAge}</span>
          </span>
        )}
      </td>
      <td className="px-4 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap privacy-blur">
        {fmt(endVal)}
      </td>
    </tr>
  );
}

export function HistoricalCohortTableCard({
  historical,
  filteredCohorts,
  activeSelectedCohort,
  cohortFilter,
  cohortSortField,
  cohortSortAsc,
  isReal,
  isEmptyPlan,
  baseYear,
  partners,
  fmt,
  onSetCohortFilter,
  onToggleSort,
  onSelectCohortYear,
}: {
  historical: HistoricalBacktestSummary;
  filteredCohorts: HistoricalCohortResult[];
  activeSelectedCohort: HistoricalCohortResult | null;
  cohortFilter: CohortFilterMode;
  cohortSortField: CohortSortField;
  cohortSortAsc: boolean;
  isReal: boolean;
  isEmptyPlan: boolean;
  baseYear: number;
  partners: HouseholdPartners;
  fmt: (val: number) => string;
  onSetCohortFilter: (mode: CohortFilterMode) => void;
  onToggleSort: (field: CohortSortField) => void;
  onSelectCohortYear: (year: number) => void;
}) {
  const sortArrow = (field: CohortSortField) =>
    cohortSortField === field ? (cohortSortAsc ? "↑" : "↓") : "";

  return (
    <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
            Rolling Historical Cohorts ({filteredCohorts.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any start year row to highlight its trajectory on the chart
            above
          </p>
        </div>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
          {(
            [
              { id: "all", label: `All (${historical.totalCohorts})` },
              { id: "failed", label: `Depleted (${historical.failedCount})` },
              { id: "survived", label: `Funded (${historical.survivedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSetCohortFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                cohortFilter === tab.id
                  ? "bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto max-h-[380px] overflow-y-auto thin-scrollbar">
        <table className="w-full text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <tr>
              <th className="text-left font-medium px-4 py-2">
                <button
                  type="button"
                  onClick={() => onToggleSort("startYear")}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Start / Period {sortArrow("startYear")}
                </button>
              </th>
              <th className="text-right font-medium px-3 py-2">
                <button
                  type="button"
                  onClick={() => onToggleSort("first5")}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  1st 5-Yr Return {sortArrow("first5")}
                </button>
              </th>
              <th className="text-left font-medium px-3 py-2">
                <button
                  type="button"
                  onClick={() => onToggleSort("fiYear")}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Years to FI {sortArrow("fiYear")}
                </button>
              </th>
              <th className="text-left font-medium px-3 py-2">Outcome</th>
              <th className="text-right font-medium px-4 py-2">
                <button
                  type="button"
                  onClick={() => onToggleSort("ending")}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Ending Balance {sortArrow("ending")}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredCohorts.map((cohort) => (
              <HistoricalCohortRow
                key={cohort.startYear}
                cohort={cohort}
                isSelected={
                  activeSelectedCohort?.startYear === cohort.startYear
                }
                isReal={isReal}
                isEmptyPlan={isEmptyPlan}
                horizonAge={historical.horizonAge}
                baseYear={baseYear}
                partners={partners}
                fmt={fmt}
                onSelect={() => onSelectCohortYear(cohort.startYear)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
