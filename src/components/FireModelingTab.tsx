import { Info } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type {
  FireAssumptions,
  FireDocument,
  FireModelingSettings,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import type {
  MilestoneCurveData,
  NormalCurveKey,
} from "../utils/fireMilestoneCurve";
import {
  DEFAULT_FIRE_MODELING_SETTINGS,
  type DerivedPortfolioMix,
  derivePortfolioAssetMix,
  type HistoricalBacktestSummary,
  type HistoricalCohortResult,
  type MonteCarloSummary,
  resolveEffectiveWeights,
  runHistoricalBacktest,
  runMonteCarloSimulation,
} from "../utils/fireModeling";
import {
  buildHistChartGeometry,
  buildMcFanChartGeometry,
  type CohortFilterMode,
  type CohortSortField,
  compareHistoricalCohorts,
  formatFiRangeLabel,
  resolveHouseholdPartners,
} from "../utils/fireModelingCharts";
import type { FireProjectionSummary } from "../utils/fireProjection";
import {
  FireModelingInfoModals,
  type ModelingInfoTopic,
} from "./FireModelingInfoModals";
import {
  HistoricalBacktestChartCard,
  HistoricalCohortTableCard,
  HistoricalKpiStrip,
  MonteCarloControlsPanel,
  MonteCarloFanChartCard,
  MonteCarloKpiStrip,
} from "./FireModelingSections";
import {
  EmptyPlanBanner,
  MilestoneCurveCard,
  ModelingIntroCard,
} from "./FireModelingShared";

interface FireModelingTabProps {
  mode: "montecarlo" | "backtesting";
  fireDoc: FireDocument;
  effectiveAssumptions: FireAssumptions;
  effectiveStartingPortfolio: number;
  deterministicProjection: FireProjectionSummary;
  baseYear: number;
  precomputedDerivedMix?: DerivedPortfolioMix;
  precomputedMonteCarlo?: MonteCarloSummary;
  precomputedHistorical?: HistoricalBacktestSummary;
  onUpdateModelingSettings?: (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label?: string,
  ) => void;
  onOpenProjectionParameters?: () => void;
  onGoToPortfolio: () => void;
  onGoToIncome?: () => void;
  onGoToExpenses?: () => void;
  onCelebrate?: () => void;
}

function resolveDefaultCohort(
  historical: HistoricalBacktestSummary,
  selectedCohortYear: number | null,
): HistoricalCohortResult | null {
  const found =
    selectedCohortYear !== null
      ? historical.cohorts.find((c) => c.startYear === selectedCohortYear)
      : undefined;
  return (
    found ??
    historical.cohorts.find((c) => c.startYear === 1966) ??
    historical.worstCohort ??
    historical.cohorts[0] ??
    null
  );
}

function pickMilestoneRows<T extends { age: number }>(
  rows: T[],
  targetAge: number,
): { retirement: T | null; horizon: T | null } {
  const horizon = rows[rows.length - 1] ?? null;
  const retirement = rows.find((p) => p.age >= targetAge) ?? horizon;
  return { retirement, horizon };
}

export function FireModelingTab({
  mode,
  fireDoc,
  effectiveAssumptions,
  effectiveStartingPortfolio,
  deterministicProjection,
  baseYear,
  precomputedDerivedMix,
  precomputedMonteCarlo,
  precomputedHistorical,
  onUpdateModelingSettings,
  onOpenProjectionParameters,
  onGoToPortfolio,
  onGoToIncome,
  onGoToExpenses,
  onCelebrate,
}: FireModelingTabProps) {
  const settings: FireModelingSettings = useMemo(
    () => ({
      ...DEFAULT_FIRE_MODELING_SETTINGS,
      ...(fireDoc.modelingSettings ?? {}),
    }),
    [fireDoc.modelingSettings],
  );
  const isReal = effectiveAssumptions.displayInRealDollars;
  const currency = fireDoc.currency;
  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });

  const [showSamplePaths, setShowSamplePaths] = useState(true);
  const [showControls, setShowControls] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [activeInfoTopic, setActiveInfoTopic] =
    useState<ModelingInfoTopic | null>(null);
  const [mcHoveredIdx, setMcHoveredIdx] = useState<number | null>(null);
  const [histHoveredIdx, setHistHoveredIdx] = useState<number | null>(null);
  const [curveHover, setCurveHover] = useState<{
    key: NormalCurveKey;
    ratio: number;
  } | null>(null);
  const [selectedCohortYear, setSelectedCohortYear] = useState<number | null>(
    null,
  );
  const [cohortFilter, setCohortFilter] = useState<CohortFilterMode>("all");
  const [cohortSortField, setCohortSortField] =
    useState<CohortSortField>("ending");
  const [cohortSortAsc, setCohortSortAsc] = useState(true);
  const controlsSectionRef = useRef<HTMLDivElement>(null);
  const wrapToggleRef = useRef<HTMLLabelElement>(null);

  const derivedMix = useMemo(
    () => precomputedDerivedMix ?? derivePortfolioAssetMix(fireDoc.portfolio),
    [fireDoc.portfolio, precomputedDerivedMix],
  );
  const effectiveWeights = useMemo(
    () => resolveEffectiveWeights(settings, derivedMix),
    [derivedMix, settings],
  );
  const monteCarlo = useMemo(
    () =>
      precomputedMonteCarlo ??
      runMonteCarloSimulation(
        fireDoc,
        effectiveStartingPortfolio,
        settings,
        derivedMix,
        baseYear,
      ),
    [
      baseYear,
      derivedMix,
      effectiveStartingPortfolio,
      fireDoc,
      precomputedMonteCarlo,
      settings,
    ],
  );
  const historical = useMemo(
    () =>
      precomputedHistorical ??
      runHistoricalBacktest(
        fireDoc,
        effectiveStartingPortfolio,
        settings,
        derivedMix,
        baseYear,
      ),
    [
      baseYear,
      derivedMix,
      effectiveStartingPortfolio,
      fireDoc,
      precomputedHistorical,
      settings,
    ],
  );
  const householdPartners = useMemo(
    () =>
      resolveHouseholdPartners(
        fireDoc.incomeWorksheet?.people,
        effectiveAssumptions.currentAge,
        effectiveAssumptions.targetRetirementAge,
        baseYear,
      ),
    [
      baseYear,
      effectiveAssumptions.currentAge,
      effectiveAssumptions.targetRetirementAge,
      fireDoc.incomeWorksheet?.people,
    ],
  );

  const activeSelectedCohort: HistoricalCohortResult | null = useMemo(
    () => resolveDefaultCohort(historical, selectedCohortYear),
    [historical, selectedCohortYear],
  );

  const mcChart = useMemo(
    () => buildMcFanChartGeometry(monteCarlo, deterministicProjection, isReal),
    [deterministicProjection, isReal, monteCarlo],
  );
  const histChart = useMemo(
    () => buildHistChartGeometry(historical, activeSelectedCohort, isReal),
    [activeSelectedCohort, historical, isReal],
  );
  const filteredCohorts = useMemo(() => {
    const base = historical.cohorts.filter((c) =>
      cohortFilter === "failed"
        ? !c.survived
        : cohortFilter === "survived"
          ? c.survived
          : true,
    );
    return [...base].sort((a, b) =>
      compareHistoricalCohorts(a, b, cohortSortField, cohortSortAsc, isReal),
    );
  }, [
    cohortFilter,
    cohortSortAsc,
    cohortSortField,
    historical.cohorts,
    isReal,
  ]);

  const targetAge = Math.round(effectiveAssumptions.targetRetirementAge);
  const { retirement: retirementMilestoneRow, horizon: horizonMilestoneRow } =
    pickMilestoneRows(monteCarlo.yearlyPercentiles, targetAge);
  const {
    retirement: histRetirementMilestoneRow,
    horizon: histHorizonMilestoneRow,
  } = pickMilestoneRows(historical.yearlyPercentiles, targetAge);

  const isEmptyPlan =
    effectiveStartingPortfolio <= 0 && effectiveAssumptions.annualExpenses <= 0;
  const fiTargetTodayFormatted = fmt(deterministicProjection.fiTargetToday);
  const mcFiSummary = formatFiRangeLabel({
    isEmptyPlan,
    reachedNow: monteCarlo.fiReachedNow,
    p10Year: monteCarlo.fiYearP10,
    medianYear: monteCarlo.fiYearMedian,
    p90Year: monteCarlo.fiYearP90,
    fiPct: monteCarlo.fiSuccessRatePct,
    horizonYear: monteCarlo.horizonYear,
    fiTargetTodayFormatted,
  });
  const histFiSummary = formatFiRangeLabel({
    isEmptyPlan,
    reachedNow: historical.fiReachedNow,
    p10Year: historical.fiYearP10,
    medianYear: historical.fiYearMedian,
    p90Year: historical.fiYearP90,
    fiPct: historical.fiSuccessRatePct,
    horizonYear: historical.horizonYear,
    fiTargetTodayFormatted,
  });

  const updateSettings = (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label = "Update modeling settings",
  ) => onUpdateModelingSettings?.(updater, label);

  const handleCurvePointer = (
    key: NormalCurveKey,
    clientX: number,
    el: HTMLElement | SVGSVGElement,
    curve: MilestoneCurveData,
  ) => {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * curve.width;
    const ratio = Math.max(
      0,
      Math.min(1, (svgX - curve.padL) / Math.max(1, curve.plotW)),
    );
    setCurveHover({ key, ratio });
  };

  const handleToggleCohortSort = (field: CohortSortField) => {
    if (cohortSortField === field) {
      setCohortSortAsc((prev) => !prev);
    } else {
      setCohortSortField(field);
      setCohortSortAsc(field === "startYear" || field === "ending");
    }
  };

  const handleRerunTrials = () =>
    updateSettings(
      (prev) => ({
        ...prev,
        seed: ((prev.seed + 7919) % 2147483640) + 1,
      }),
      "Re-run Monte Carlo trials",
    );

  const handleResetDefaults = () =>
    updateSettings(
      (prev) => ({
        ...prev,
        equityMeanPct: DEFAULT_FIRE_MODELING_SETTINGS.equityMeanPct,
        equityStdDevPct: DEFAULT_FIRE_MODELING_SETTINGS.equityStdDevPct,
        bondMeanPct: DEFAULT_FIRE_MODELING_SETTINGS.bondMeanPct,
        bondStdDevPct: DEFAULT_FIRE_MODELING_SETTINGS.bondStdDevPct,
        cashMeanPct: DEFAULT_FIRE_MODELING_SETTINGS.cashMeanPct,
        cashStdDevPct: DEFAULT_FIRE_MODELING_SETTINGS.cashStdDevPct,
        inflationStdDevPct: DEFAULT_FIRE_MODELING_SETTINGS.inflationStdDevPct,
        equityBondCorr: DEFAULT_FIRE_MODELING_SETTINGS.equityBondCorr,
        trialCount: DEFAULT_FIRE_MODELING_SETTINGS.trialCount,
        seed: DEFAULT_FIRE_MODELING_SETTINGS.seed,
      }),
      "Reset market conditions to defaults",
    );

  const scrollToControls = () => {
    setShowControls(true);
    requestAnimationFrame(() =>
      controlsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      }),
    );
  };

  const scrollToWrapToggle = () =>
    wrapToggleRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });

  return (
    <div className="space-y-4">
      <ModelingIntroCard
        mode={mode}
        monteCarlo={monteCarlo}
        historical={historical}
        effectiveWeights={effectiveWeights}
        inflationStdDevPct={settings.inflationStdDevPct}
        wrapHistoricalPeriods={settings.wrapHistoricalPeriods}
        isExpanded={isDescriptionExpanded}
        onToggleExpanded={() => setIsDescriptionExpanded((prev) => !prev)}
        onScrollToControls={scrollToControls}
        onScrollToWrapToggle={scrollToWrapToggle}
        onOpenProjectionParameters={onOpenProjectionParameters}
      />

      {isEmptyPlan && (
        <EmptyPlanBanner
          onGoToPortfolio={onGoToPortfolio}
          onGoToIncome={onGoToIncome}
          onGoToExpenses={onGoToExpenses}
        />
      )}

      {mode === "montecarlo" ? (
        <MonteCarloKpiStrip
          monteCarlo={monteCarlo}
          deterministicProjection={deterministicProjection}
          effectiveAssumptions={effectiveAssumptions}
          mcFiSummary={mcFiSummary}
          baseYear={baseYear}
          isReal={isReal}
          isEmptyPlan={isEmptyPlan}
          currency={currency}
          fmt={fmt}
          onCelebrate={onCelebrate}
        />
      ) : (
        <HistoricalKpiStrip
          historical={historical}
          deterministicProjection={deterministicProjection}
          effectiveAssumptions={effectiveAssumptions}
          histFiSummary={histFiSummary}
          baseYear={baseYear}
          isReal={isReal}
          isEmptyPlan={isEmptyPlan}
          currency={currency}
          fmt={fmt}
          onSelectInfoTopic={setActiveInfoTopic}
          onSelectCohortYear={setSelectedCohortYear}
          onCelebrate={onCelebrate}
        />
      )}

      {mode === "montecarlo" && (
        <MonteCarloControlsPanel
          controlsSectionRef={controlsSectionRef}
          showControls={showControls}
          settings={settings}
          monteCarlo={monteCarlo}
          effectiveWeights={effectiveWeights}
          onSetShowControls={setShowControls}
          onUpdateSettings={updateSettings}
          onRerunTrials={handleRerunTrials}
          onResetDefaults={handleResetDefaults}
          onSelectInfoTopic={setActiveInfoTopic}
        />
      )}

      {mode === "montecarlo" && mcChart && (
        <div className="space-y-4">
          <MonteCarloFanChartCard
            mcChart={mcChart}
            monteCarlo={monteCarlo}
            isReal={isReal}
            isEmptyPlan={isEmptyPlan}
            currency={currency}
            seed={settings.seed}
            showSamplePaths={showSamplePaths}
            mcHoveredIdx={mcHoveredIdx}
            fmt={fmt}
            onSetShowSamplePaths={setShowSamplePaths}
            onSetMcHoveredIdx={setMcHoveredIdx}
            onOpenInfo={() => setActiveInfoTopic("fanChart")}
          />

          {retirementMilestoneRow && horizonMilestoneRow && (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Distribution Milestones (
                    {isReal ? "Today's Dollars" : "Nominal Dollars"})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveInfoTopic("milestoneCurve")}
                    aria-label="About the Distribution Milestones normal curve chart"
                    title="Explain the normal curve chart"
                    className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic("percentiles")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>About percentiles</span>
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                <MilestoneCurveCard
                  curveKey="mc-retirement"
                  infoTopic="milestoneTargetRetirement"
                  title="Target Retirement"
                  subtitle={`Age ${retirementMilestoneRow.age} · ${retirementMilestoneRow.year}`}
                  row={retirementMilestoneRow}
                  accent="indigo"
                  isReal={isReal}
                  isEmptyPlan={isEmptyPlan}
                  currency={currency}
                  fiTargetToday={deterministicProjection.fiTargetToday}
                  inflationRatePct={effectiveAssumptions.inflationRatePct}
                  curveHover={curveHover}
                  fmt={fmt}
                  onSelectInfoTopic={setActiveInfoTopic}
                  onCurvePointer={handleCurvePointer}
                  onSetCurveHover={setCurveHover}
                />
                <MilestoneCurveCard
                  curveKey="mc-horizon"
                  infoTopic="milestoneHorizonAge"
                  title="Horizon Age"
                  subtitle={`Age ${horizonMilestoneRow.age} · ${horizonMilestoneRow.year}`}
                  row={horizonMilestoneRow}
                  accent="indigo"
                  isReal={isReal}
                  isEmptyPlan={isEmptyPlan}
                  currency={currency}
                  fiTargetToday={deterministicProjection.fiTargetToday}
                  inflationRatePct={effectiveAssumptions.inflationRatePct}
                  curveHover={curveHover}
                  fmt={fmt}
                  onSelectInfoTopic={setActiveInfoTopic}
                  onCurvePointer={handleCurvePointer}
                  onSetCurveHover={setCurveHover}
                />
              </div>
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13191D]/60 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/35 border border-rose-500/60" />
                  <span>Bottom 10% tail</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600/20 border border-indigo-500/40" />
                  <span>P10–P90 (80% of outcomes)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600/40 border border-indigo-600/60" />
                  <span>P25–P75 (middle 50%)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/35 border border-emerald-500/60" />
                  <span>Top 10% tail</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-emerald-500" />
                  <span>FI Target (when in range)</span>
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === "backtesting" && histChart && (
        <div className="space-y-4">
          <HistoricalBacktestChartCard
            histChart={histChart}
            historical={historical}
            activeSelectedCohort={activeSelectedCohort}
            wrapHistoricalPeriods={settings.wrapHistoricalPeriods}
            wrapToggleRef={wrapToggleRef}
            isReal={isReal}
            currency={currency}
            histHoveredIdx={histHoveredIdx}
            fmt={fmt}
            onSetHistHoveredIdx={setHistHoveredIdx}
            onSelectCohortYear={setSelectedCohortYear}
            onToggleWrap={(checked) =>
              updateSettings(
                (p) => ({ ...p, wrapHistoricalPeriods: checked }),
                "Toggle wrapped historical periods",
              )
            }
            onOpenInfo={() => setActiveInfoTopic("histChart")}
          />

          {histRetirementMilestoneRow && histHorizonMilestoneRow && (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Historical Outcome Distribution (
                    {isReal ? "Today's Dollars" : "Nominal Dollars"})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveInfoTopic("milestoneCurve")}
                    aria-label="About the Historical Outcome Distribution curve chart"
                    title="Explain the normal curve chart"
                    className="p-1 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic("percentiles")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>About percentiles</span>
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                <MilestoneCurveCard
                  curveKey="hist-retirement"
                  title="Target Retirement"
                  subtitle={`Age ${histRetirementMilestoneRow.age} · ${histRetirementMilestoneRow.year}`}
                  row={histRetirementMilestoneRow}
                  selectedVal={
                    activeSelectedCohort
                      ? isReal
                        ? (activeSelectedCohort.realPath[
                            histRetirementMilestoneRow.yearIndex
                          ] ?? null)
                        : (activeSelectedCohort.nominalPath[
                            histRetirementMilestoneRow.yearIndex
                          ] ?? null)
                      : null
                  }
                  activeSelectedCohort={activeSelectedCohort}
                  accent="teal"
                  isReal={isReal}
                  isEmptyPlan={isEmptyPlan}
                  currency={currency}
                  fiTargetToday={deterministicProjection.fiTargetToday}
                  inflationRatePct={effectiveAssumptions.inflationRatePct}
                  curveHover={curveHover}
                  fmt={fmt}
                  onCurvePointer={handleCurvePointer}
                  onSetCurveHover={setCurveHover}
                />
                <MilestoneCurveCard
                  curveKey="hist-horizon"
                  title="Horizon Age"
                  subtitle={`Age ${histHorizonMilestoneRow.age} · ${histHorizonMilestoneRow.year}`}
                  row={histHorizonMilestoneRow}
                  selectedVal={
                    activeSelectedCohort
                      ? isReal
                        ? activeSelectedCohort.endingReal
                        : activeSelectedCohort.endingNominal
                      : null
                  }
                  activeSelectedCohort={activeSelectedCohort}
                  accent="teal"
                  isReal={isReal}
                  isEmptyPlan={isEmptyPlan}
                  currency={currency}
                  fiTargetToday={deterministicProjection.fiTargetToday}
                  inflationRatePct={effectiveAssumptions.inflationRatePct}
                  curveHover={curveHover}
                  fmt={fmt}
                  onCurvePointer={handleCurvePointer}
                  onSetCurveHover={setCurveHover}
                />
              </div>
              <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#13191D]/60 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/35 border border-rose-500/60" />
                  <span>Bottom 10% tail</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-700/20 border border-teal-600/40" />
                  <span>P10–P90 (80% of cohorts)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-700/40 border border-teal-700/60" />
                  <span>P25–P75 (middle 50%)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/35 border border-emerald-500/60" />
                  <span>Top 10% tail</span>
                </span>
                {activeSelectedCohort && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        activeSelectedCohort.survived
                          ? "bg-amber-600"
                          : "bg-rose-600"
                      }`}
                    />
                    <span>
                      Selected: {activeSelectedCohort.startYear} cohort
                    </span>
                  </span>
                )}
              </div>
            </div>
          )}

          <HistoricalCohortTableCard
            historical={historical}
            filteredCohorts={filteredCohorts}
            activeSelectedCohort={activeSelectedCohort}
            cohortFilter={cohortFilter}
            cohortSortField={cohortSortField}
            cohortSortAsc={cohortSortAsc}
            isReal={isReal}
            isEmptyPlan={isEmptyPlan}
            baseYear={baseYear}
            partners={householdPartners}
            fmt={fmt}
            onSetCohortFilter={setCohortFilter}
            onToggleSort={handleToggleCohortSort}
            onSelectCohortYear={setSelectedCohortYear}
          />
        </div>
      )}

      <FireModelingInfoModals
        mode={mode}
        activeInfoTopic={activeInfoTopic}
        onCloseInfoTopic={() => setActiveInfoTopic(null)}
        monteCarlo={monteCarlo}
        historical={historical}
        deterministicProjection={deterministicProjection}
        effectiveAssumptions={effectiveAssumptions}
        effectiveWeights={effectiveWeights}
        isReal={isReal}
        fmt={fmt}
        retirementMilestoneRow={retirementMilestoneRow}
        horizonMilestoneRow={horizonMilestoneRow}
      />
    </div>
  );
}
