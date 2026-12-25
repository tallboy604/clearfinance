import { useEffect, useMemo, useState } from 'react';
import {
  HelpCircle,
  Info,
  PieChart,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  FireAssumptions,
  FireDocument,
  FireModelingSettings,
} from '../types/fire';
import { formatCompactAxis, niceCeiling } from '../utils/chartHelpers';
import { formatCurrency } from '../utils/defaults';
import {
  DEFAULT_FIRE_MODELING_SETTINGS,
  DerivedPortfolioMix,
  derivePortfolioAssetMix,
  HistoricalBacktestSummary,
  HistoricalCohortResult,
  MODELING_REGIME_PRESETS,
  MonteCarloSummary,
  resolveEffectiveWeights,
  runHistoricalBacktest,
  runMonteCarloSimulation,
} from '../utils/fireModeling';
import { FireProjectionSummary } from '../utils/fireProjection';
import { NOTABLE_HISTORICAL_EVENTS } from '../utils/historicalMarketData';
import {
  MODAL_BACKDROP,
  MODAL_BODY,
  MODAL_CLOSE_BTN,
  MODAL_FOOTER,
  MODAL_HEADER,
  MODAL_ICON_BLUE,
  MODAL_PANEL_BASE,
  MODAL_PRIMARY_BTN,
  MODAL_SUBTITLE,
  MODAL_TITLE,
} from './modalStyles';

interface FireModelingTabProps {
  mode: 'montecarlo' | 'backtesting';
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
    label?: string
  ) => void;
  onGoToPortfolio: () => void;
}

type CohortFilterMode = 'all' | 'failed' | 'survived';
type CohortSortField = 'startYear' | 'fiYear' | 'ending' | 'first5';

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
  onGoToPortfolio,
}: FireModelingTabProps) {
  const settings: FireModelingSettings = useMemo(
    () => ({
      ...DEFAULT_FIRE_MODELING_SETTINGS,
      ...(fireDoc.modelingSettings ?? {}),
    }),
    [fireDoc.modelingSettings]
  );

  const isReal = effectiveAssumptions.displayInRealDollars;
  const currency = fireDoc.currency;
  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const [showSamplePaths, setShowSamplePaths] = useState(true);
  const [showControls, setShowControls] = useState(true);
  const [showMethodModal, setShowMethodModal] = useState(false);
  const [mcHoveredIdx, setMcHoveredIdx] = useState<number | null>(null);
  const [histHoveredIdx, setHistHoveredIdx] = useState<number | null>(null);
  const [selectedCohortYear, setSelectedCohortYear] = useState<number | null>(null);
  const [cohortFilter, setCohortFilter] = useState<CohortFilterMode>('all');
  const [cohortSortField, setCohortSortField] = useState<CohortSortField>('ending');
  const [cohortSortAsc, setCohortSortAsc] = useState(true);

  useEffect(() => {
    if (!showMethodModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMethodModal(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showMethodModal]);

  const fallbackDerivedMix = useMemo(
    () => (precomputedDerivedMix ? null : derivePortfolioAssetMix(fireDoc.portfolio)),
    [fireDoc.portfolio, precomputedDerivedMix]
  );
  const derivedMix = precomputedDerivedMix ?? fallbackDerivedMix!;

  const effectiveWeights = useMemo(
    () => resolveEffectiveWeights(settings, derivedMix),
    [derivedMix, settings]
  );

  const fallbackMonteCarlo = useMemo(
    () =>
      precomputedMonteCarlo
        ? null
        : runMonteCarloSimulation(
            fireDoc,
            effectiveStartingPortfolio,
            settings,
            derivedMix,
            baseYear
          ),
    [baseYear, derivedMix, effectiveStartingPortfolio, fireDoc, precomputedMonteCarlo, settings]
  );
  const monteCarlo = precomputedMonteCarlo ?? fallbackMonteCarlo!;

  const fallbackHistorical = useMemo(
    () =>
      precomputedHistorical
        ? null
        : runHistoricalBacktest(
            fireDoc,
            effectiveStartingPortfolio,
            settings,
            derivedMix,
            baseYear
          ),
    [baseYear, derivedMix, effectiveStartingPortfolio, fireDoc, precomputedHistorical, settings]
  );
  const historical = precomputedHistorical ?? fallbackHistorical!;

  const updateSettings = (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label = 'Update modeling settings'
  ) => {
    onUpdateModelingSettings?.(updater, label);
  };

  const handleRerunTrials = () => {
    updateSettings(
      (prev) => ({
        ...prev,
        seed: ((prev.seed + 7919) % 2147483640) + 1,
      }),
      'Re-run Monte Carlo trials'
    );
  };

  const handleResetDefaults = () => {
    updateSettings(
      () => ({
        ...DEFAULT_FIRE_MODELING_SETTINGS,
        seed: DEFAULT_FIRE_MODELING_SETTINGS.seed,
      }),
      'Reset modeling settings to defaults'
    );
  };

  const formatFiRangeLabel = (
    reachedNow: boolean,
    p10Year: number | null,
    medianYear: number | null,
    p90Year: number | null,
    fiPct: number,
    horizonYear: number
  ): { headline: string; detail: string } => {
    if (reachedNow) {
      return {
        headline: 'FI Reached',
        detail: `Target met today (${fmt(deterministicProjection.fiTargetToday)})`,
      };
    }
    if (medianYear === null) {
      if (p10Year !== null) {
        return {
          headline: `${p10Year}+ (Partial)`,
          detail: `${fiPct.toFixed(0)}% of paths reach FI before Horizon Age`,
        };
      }
      return {
        headline: 'Not Reached',
        detail: '0% of simulated paths reach FI target before Horizon Age',
      };
    }
    const low = p10Year ?? medianYear;
    const high = p90Year ?? medianYear;
    return {
      headline: low === high ? `${medianYear}` : `${low} – ${high}`,
      detail: `Median ${medianYear} · ${fiPct.toFixed(0)}% reach FI before ${horizonYear}`,
    };
  };

  const mcFiSummary = formatFiRangeLabel(
    monteCarlo.fiReachedNow,
    monteCarlo.fiYearP10,
    monteCarlo.fiYearMedian,
    monteCarlo.fiYearP90,
    monteCarlo.fiSuccessRatePct,
    monteCarlo.horizonYear
  );

  const histFiSummary = formatFiRangeLabel(
    historical.fiReachedNow,
    historical.fiYearP10,
    historical.fiYearMedian,
    historical.fiYearP90,
    historical.fiSuccessRatePct,
    historical.horizonYear
  );

  const histFiAgeP10 =
    historical.fiYearP10 !== null
      ? effectiveAssumptions.currentAge + (historical.fiYearP10 - baseYear)
      : null;
  const histFiAgeP90 =
    historical.fiYearP90 !== null
      ? effectiveAssumptions.currentAge + (historical.fiYearP90 - baseYear)
      : null;
  const histTerminalRow =
    historical.yearlyPercentiles[historical.yearlyPercentiles.length - 1] ?? null;

  const successToneClass = (rate: number) =>
    rate >= 85
      ? 'text-emerald-600 dark:text-emerald-400'
      : rate >= 70
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  const baselineFundedToHorizon = deterministicProjection.depletionAge === null;

  // --- MONTE CARLO FAN CHART GEOMETRY ---
  const mcChart = useMemo(() => {
    const pts = monteCarlo.yearlyPercentiles;
    if (pts.length === 0) return null;
    const width = 760;
    const height = 308;
    const padL = 62;
    const padR = 18;
    const padT = 22;
    const padB = 44;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const p10 = pts.map((p) => (isReal ? p.p10Real : p.p10Nominal));
    const p25 = pts.map((p) => (isReal ? p.p25Real : p.p25Nominal));
    const p50 = pts.map((p) => (isReal ? p.p50Real : p.p50Nominal));
    const p75 = pts.map((p) => (isReal ? p.p75Real : p.p75Nominal));
    const p90 = pts.map((p) => (isReal ? p.p90Real : p.p90Nominal));
    const target = pts.map((p) => (isReal ? p.fiTargetReal : p.fiTargetNominal));
    const baseline = deterministicProjection.rows.map((r) =>
      isReal ? r.endingPortfolioReal : r.endingPortfolioNominal
    );

    const rawMax = Math.max(10000, ...p90, ...target, ...baseline);
    const yMax = niceCeiling(rawMax * 1.06);

    const xAt = (idx: number) =>
      pts.length === 1 ? padL + innerW / 2 : padL + (idx / (pts.length - 1)) * innerW;
    const yAt = (val: number) =>
      padT + innerH - Math.min(1, Math.max(0, val / yMax)) * innerH;

    const buildLine = (vals: number[]) =>
      vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`).join(' ');

    const buildBand = (upper: number[], lower: number[]) => {
      const top = upper
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
        .join(' ');
      const bottom = [...lower]
        .reverse()
        .map(
          (v, revI) =>
            `L ${xAt(lower.length - 1 - revI).toFixed(1)} ${yAt(v).toFixed(1)}`
        )
        .join(' ');
      return `${top} ${bottom} Z`;
    };

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: yMax * t,
      y: yAt(yMax * t),
    }));

    const xStep = Math.max(1, Math.ceil(pts.length / 8));
    const xTicks: number[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      if (
        i === 0 ||
        i === pts.length - 1 ||
        (i % xStep === 0 && pts.length - 1 - i >= Math.ceil(xStep * 0.55))
      ) {
        xTicks.push(i);
      }
    }

    const samplePaths = (isReal ? monteCarlo.samplePathsReal : monteCarlo.samplePathsNominal).map(
      (path) => buildLine(path)
    );

    const fiMedianIdx =
      monteCarlo.fiYearMedian !== null
        ? pts.findIndex((p) => p.year === monteCarlo.fiYearMedian)
        : -1;

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      innerW,
      innerH,
      xAt,
      yAt,
      yTicks,
      xTicks,
      p10,
      p25,
      p50,
      p75,
      p90,
      target,
      baseline,
      bandOuter: buildBand(p90, p10),
      bandInner: buildBand(p75, p25),
      medianPath: buildLine(p50),
      targetPath: buildLine(target),
      baselinePath: baseline.length === pts.length ? buildLine(baseline) : '',
      samplePaths,
      fiMedianIdx,
    };
  }, [deterministicProjection.rows, isReal, monteCarlo]);

  // --- HISTORICAL BACKTEST CHART GEOMETRY ---
  const activeSelectedCohort: HistoricalCohortResult | null = useMemo(() => {
    if (selectedCohortYear !== null) {
      const found = historical.cohorts.find((c) => c.startYear === selectedCohortYear);
      if (found) return found;
    }
    return (
      historical.cohorts.find((c) => c.startYear === 1966) ??
      historical.worstCohort ??
      historical.cohorts[0] ??
      null
    );
  }, [historical.cohorts, historical.worstCohort, selectedCohortYear]);

  const histChart = useMemo(() => {
    const pts = historical.yearlyPercentiles;
    if (pts.length === 0 || historical.cohorts.length === 0) return null;
    const width = 760;
    const height = 300;
    const padL = 56;
    const padR = 16;
    const padT = 20;
    const padB = 40;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const p10 = pts.map((p) => (isReal ? p.p10Real : p.p10Nominal));
    const p50 = pts.map((p) => (isReal ? p.p50Real : p.p50Nominal));
    const p90 = pts.map((p) => (isReal ? p.p90Real : p.p90Nominal));
    const target = pts.map((p) => (isReal ? p.fiTargetReal : p.fiTargetNominal));
    const selectedVals = activeSelectedCohort
      ? isReal
        ? activeSelectedCohort.realPath
        : activeSelectedCohort.nominalPath
      : [];

    const rawMax = Math.max(10000, ...p90, ...target, ...selectedVals);
    const yMax = niceCeiling(rawMax * 1.06);

    const xAt = (idx: number) =>
      pts.length === 1 ? padL + innerW / 2 : padL + (idx / (pts.length - 1)) * innerW;
    const yAt = (val: number) =>
      padT + innerH - Math.min(1, Math.max(0, val / yMax)) * innerH;

    const buildLine = (vals: number[]) =>
      vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`).join(' ');

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: yMax * t,
      y: yAt(yMax * t),
    }));

    const xStep = Math.max(1, Math.ceil(pts.length / 8));
    const xTicks: number[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      if (
        i === 0 ||
        i === pts.length - 1 ||
        (i % xStep === 0 && pts.length - 1 - i >= Math.ceil(xStep * 0.55))
      ) {
        xTicks.push(i);
      }
    }

    const cohortLines = historical.cohorts.map((c) => ({
      startYear: c.startYear,
      survived: c.survived,
      path: buildLine(isReal ? c.realPath : c.nominalPath),
    }));

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      innerW,
      innerH,
      xAt,
      yAt,
      yTicks,
      xTicks,
      p10,
      p50,
      p90,
      target,
      cohortLines,
      p10Path: buildLine(p10),
      medianPath: buildLine(p50),
      targetPath: buildLine(target),
      selectedVals,
      selectedPath: selectedVals.length > 0 ? buildLine(selectedVals) : '',
    };
  }, [activeSelectedCohort, historical, isReal]);

  const filteredCohorts = useMemo(() => {
    const base = historical.cohorts.filter((c) => {
      if (cohortFilter === 'failed') return !c.survived;
      if (cohortFilter === 'survived') return c.survived;
      return true;
    });

    const mult = cohortSortAsc ? 1 : -1;
    return [...base].sort((a, b) => {
      if (cohortSortField === 'startYear') return (a.startYear - b.startYear) * mult;
      if (cohortSortField === 'fiYear') {
        const av = a.fiYear ?? 9999;
        const bv = b.fiYear ?? 9999;
        return (av - bv) * mult;
      }
      if (cohortSortField === 'first5') {
        return (a.first5YrRealCagrPct - b.first5YrRealCagrPct) * mult;
      }
      const aEnd = isReal ? a.endingReal : a.endingNominal;
      const bEnd = isReal ? b.endingReal : b.endingNominal;
      if (aEnd !== bEnd) return (aEnd - bEnd) * mult;
      return ((a.depletionAge ?? 999) - (b.depletionAge ?? 999)) * mult;
    });
  }, [cohortFilter, cohortSortAsc, cohortSortField, historical.cohorts, isReal]);

  const handleToggleCohortSort = (field: CohortSortField) => {
    if (cohortSortField === field) {
      setCohortSortAsc((prev) => !prev);
    } else {
      setCohortSortField(field);
      setCohortSortAsc(field === 'startYear' || field === 'ending');
    }
  };

  const retirementMilestoneRow = useMemo(() => {
    const targetAge = Math.round(effectiveAssumptions.targetRetirementAge);
    return (
      monteCarlo.yearlyPercentiles.find((p) => p.age >= targetAge) ??
      monteCarlo.yearlyPercentiles[monteCarlo.yearlyPercentiles.length - 1] ??
      null
    );
  }, [effectiveAssumptions.targetRetirementAge, monteCarlo.yearlyPercentiles]);

  const horizonMilestoneRow =
    monteCarlo.yearlyPercentiles[monteCarlo.yearlyPercentiles.length - 1] ?? null;

  const activeMcHoverRow =
    mcHoveredIdx !== null && monteCarlo.yearlyPercentiles[mcHoveredIdx]
      ? monteCarlo.yearlyPercentiles[mcHoveredIdx]
      : null;

  const activeHistHoverRow =
    histHoveredIdx !== null && historical.yearlyPercentiles[histHoveredIdx]
      ? historical.yearlyPercentiles[histHoveredIdx]
      : null;

  const customMixRawSum = settings.customEquityPct + settings.customBondPct + settings.customCashPct;
  const isEmptyPlan =
    effectiveStartingPortfolio <= 0 && effectiveAssumptions.annualExpenses <= 0;

  return (
    <div className="space-y-4">
      {/* Tab Intro Description + Detailed Methodology Trigger */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
          {mode === 'montecarlo' ? (
            <>
              Monte Carlo runs {monteCarlo.trialCount.toLocaleString()} randomized market &amp; inflation sequences around your asset mix to capture sequence-of-returns risk rather than assuming a flat return every year. Use the percentile cone to judge both your likelihood of staying funded through age {monteCarlo.horizonAge} and the likely range of outcomes in tough vs. favorable markets.
            </>
          ) : (
            <>
              Back Testing replays your exact income, spending, and tax schedule sequentially through every rolling historical market era since 1928. Unlike synthetic simulations, it stress-tests your plan against real-world crashes, stagflation, and multi-decade recoveries using your asset weights.
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => setShowMethodModal(true)}
          className="min-h-[32px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1B2329] hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          How {mode === 'montecarlo' ? 'Monte Carlo' : 'Back Testing'} works
        </button>
      </div>

      {isEmptyPlan && (
        <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Add portfolio balances and annual expenses to generate meaningful sequence-of-returns probabilities.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToPortfolio}
            className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
          >
            Manage Portfolio
          </button>
        </div>
      )}

      {/* Primary Outcome Highlight Strip: Success Rate through Horizon Age + FI Year Range */}
      {mode === 'montecarlo' ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-3">
          {/* Card 1: Success Rate through Horizon Age */}
          <div className="px-4 py-3.5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Success Rate through Age {monteCarlo.horizonAge} ({monteCarlo.horizonYear})
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {monteCarlo.trialCount.toLocaleString()} trials
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p
                className={`font-mono tabular-nums font-bold text-2xl leading-tight ${successToneClass(
                  monteCarlo.successRatePct
                )}`}
              >
                {monteCarlo.successRatePct.toFixed(1)}%
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Monte Carlo
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {effectiveAssumptions.safeWithdrawalRatePct}% SWR baseline:{' '}
              <span
                className={
                  baselineFundedToHorizon
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {baselineFundedToHorizon
                  ? 'Funded to horizon'
                  : `Depletes Age ${deterministicProjection.depletionAge}`}
              </span>
            </p>
          </div>

          {/* Card 2: Projected FI Year Range */}
          <div className="px-4 py-3.5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                FI Year Range (10th – 90th Pct)
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur">
                Target {formatCompactAxis(deterministicProjection.fiTargetToday, currency)}
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p className="font-mono tabular-nums font-bold text-2xl leading-tight text-slate-900 dark:text-slate-50">
                {mcFiSummary.headline}
              </p>
              {!monteCarlo.fiReachedNow && monteCarlo.fiAgeP10 !== null && monteCarlo.fiAgeP90 !== null && (
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Age {monteCarlo.fiAgeP10 === monteCarlo.fiAgeP90 ? monteCarlo.fiAgeP10 : `${monteCarlo.fiAgeP10}–${monteCarlo.fiAgeP90}`}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {mcFiSummary.detail}
            </p>
          </div>

          {/* Card 3: Portfolio at Horizon Age */}
          <div className="px-4 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Median Terminal Balance ({isReal ? "Today's $" : 'Nominal'})
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                Age {monteCarlo.horizonAge}
              </span>
            </div>
            <p className="font-mono tabular-nums font-bold text-2xl leading-tight text-slate-900 dark:text-slate-50 privacy-blur">
              {fmt(isReal ? monteCarlo.medianTerminalReal : monteCarlo.medianTerminalNominal)}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
              P10 downside:{' '}
              {formatCompactAxis(
                isReal ? monteCarlo.p10TerminalReal : monteCarlo.p10TerminalNominal,
                currency
              )}{' '}
              · P90 upside:{' '}
              {formatCompactAxis(
                isReal ? monteCarlo.p90TerminalReal : monteCarlo.p90TerminalNominal,
                currency
              )}
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-3">
          {/* Card 1: Historical Success Rate through Horizon Age */}
          <div className="px-4 py-3.5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Historical Success through Age {historical.horizonAge} ({historical.horizonYear})
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                {historical.totalCohorts} cohorts
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p
                className={`font-mono tabular-nums font-bold text-2xl leading-tight ${successToneClass(
                  historical.successRatePct
                )}`}
              >
                {historical.successRatePct.toFixed(1)}%
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {historical.survivedCount}/{historical.totalCohorts} survived
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {historical.fullCohortsCount} sequential
              {historical.wrappedCohortsCount > 0
                ? ` · ${historical.wrappedCohortsCount} wrapped`
                : ''}{' '}
              · {effectiveAssumptions.safeWithdrawalRatePct}% SWR:{' '}
              <span
                className={
                  baselineFundedToHorizon
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {baselineFundedToHorizon
                  ? 'Funded'
                  : `Depletes ${deterministicProjection.depletionAge}`}
              </span>
            </p>
          </div>

          {/* Card 2: Historical FI Year Range */}
          <div className="px-4 py-3.5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Historical FI Year Range (10th – 90th Pct)
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur">
                Target {formatCompactAxis(deterministicProjection.fiTargetToday, currency)}
              </span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <p className="font-mono tabular-nums font-bold text-2xl leading-tight text-slate-900 dark:text-slate-50">
                {histFiSummary.headline}
              </p>
              {!historical.fiReachedNow && histFiAgeP10 !== null && histFiAgeP90 !== null && (
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Age {histFiAgeP10 === histFiAgeP90 ? histFiAgeP10 : `${histFiAgeP10}–${histFiAgeP90}`}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {histFiSummary.detail}
            </p>
          </div>

          {/* Card 3: Historical Terminal Balance */}
          <div className="px-4 py-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Median Terminal Balance ({isReal ? "Today's $" : 'Nominal'})
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                Age {historical.horizonAge}
              </span>
            </div>
            <p className="font-mono tabular-nums font-bold text-2xl leading-tight text-slate-900 dark:text-slate-50 privacy-blur">
              {fmt(
                histTerminalRow
                  ? isReal
                    ? histTerminalRow.p50Real
                    : histTerminalRow.p50Nominal
                  : historical.medianEndingReal
              )}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
              P10 downside:{' '}
              {formatCompactAxis(
                histTerminalRow
                  ? isReal
                    ? histTerminalRow.p10Real
                    : histTerminalRow.p10Nominal
                  : historical.p10EndingReal,
                currency
              )}{' '}
              · P90 upside:{' '}
              {formatCompactAxis(
                histTerminalRow
                  ? isReal
                    ? histTerminalRow.p90Real
                    : histTerminalRow.p90Nominal
                  : 0,
                currency
              )}
            </p>
          </div>
        </div>
      )}

      {/* Portfolio Asset Mix & Volatility Overrides Card */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <PieChart className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                {mode === 'montecarlo' ? 'Asset Mix & Market Volatility' : 'Backtest Asset Mix'}
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {effectiveWeights.equityPct.toFixed(0)}% Equities ·{' '}
                {effectiveWeights.bondPct.toFixed(0)}% Bonds ·{' '}
                {effectiveWeights.cashPct.toFixed(0)}% Cash
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {settings.usePortfolioMix
                ? derivedMix.sourceDescription
                : 'Using custom mix override'}
              {mode === 'montecarlo' ? (
                <>
                  {' · '}
                  <span className="font-mono tabular-nums">
                    Model E[r]: {monteCarlo.expectedNominalReturnPct.toFixed(1)}% nom /{' '}
                    {monteCarlo.expectedRealReturnPct.toFixed(1)}% real · σ:{' '}
                    {monteCarlo.estimatedPortfolioVolPct.toFixed(1)}%
                  </span>
                </>
              ) : (
                ' · Evaluated against 1928–2024 historical equities, bonds & inflation'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Asset mix source"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <button
                type="button"
                onClick={() =>
                  updateSettings(
                    (prev) => ({ ...prev, usePortfolioMix: true }),
                    'Link modeling to Portfolio asset mix'
                  )
                }
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  settings.usePortfolioMix
                    ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Portfolio Mix
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSettings(
                    (prev) => ({
                      ...prev,
                      usePortfolioMix: false,
                      customEquityPct: prev.usePortfolioMix ? derivedMix.equityPct : prev.customEquityPct,
                      customBondPct: prev.usePortfolioMix ? derivedMix.bondPct : prev.customBondPct,
                      customCashPct: prev.usePortfolioMix ? derivedMix.cashPct : prev.customCashPct,
                    }),
                    'Use custom asset mix override'
                  )
                }
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  !settings.usePortfolioMix
                    ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Custom Mix
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowControls((v) => !v)}
              className="min-h-[30px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showControls ? 'Hide Controls' : 'Tune Parameters'}
            </button>
          </div>
        </div>

        {showControls && (
          <div className="p-4 space-y-4 bg-slate-50/40 dark:bg-[#11161A]/60">
            {/* Portfolio Allocation Bar + Custom Sliders */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {settings.usePortfolioMix
                    ? 'Linked Portfolio Weights'
                    : 'Custom Simulation Weights'}
                  {!settings.usePortfolioMix && Math.abs(customMixRawSum - 100) > 0.5 && (
                    <span className="ml-2 text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                      (Raw sum {customMixRawSum.toFixed(0)}% · auto-normalized to 100%)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={onGoToPortfolio}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Edit Asset Allocations
                </button>
              </div>

              <div className="w-full h-2.5 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
                {effectiveWeights.equityPct > 0 && (
                  <div
                    className="h-full bg-indigo-600 dark:bg-indigo-500 transition-all duration-200"
                    style={{ width: `${effectiveWeights.equityPct}%` }}
                    title={`Equities: ${effectiveWeights.equityPct.toFixed(1)}%`}
                  />
                )}
                {effectiveWeights.bondPct > 0 && (
                  <div
                    className="h-full bg-teal-500 dark:bg-teal-400 transition-all duration-200"
                    style={{ width: `${effectiveWeights.bondPct}%` }}
                    title={`Bonds: ${effectiveWeights.bondPct.toFixed(1)}%`}
                  />
                )}
                {effectiveWeights.cashPct > 0 && (
                  <div
                    className="h-full bg-slate-400 dark:bg-slate-500 transition-all duration-200"
                    style={{ width: `${effectiveWeights.cashPct}%` }}
                    title={`Cash: ${effectiveWeights.cashPct.toFixed(1)}%`}
                  />
                )}
              </div>

              {settings.usePortfolioMix && derivedMix.geographyMix.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    Geography Mix:
                  </span>
                  {derivedMix.geographyMix.map((g) => (
                    <span
                      key={g.id}
                      className="inline-flex items-center gap-1 font-mono tabular-nums"
                    >
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: g.color }}
                      />
                      <span className="font-sans text-slate-600 dark:text-slate-300">
                        {g.shortName}
                      </span>
                      <span className="text-slate-800 dark:text-slate-100 font-medium">
                        {g.pct.toFixed(0)}%
                      </span>
                    </span>
                  ))}
                  {derivedMix.geographyClassifiedPct < 99.5 && (
                    <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      ({(100 - derivedMix.geographyClassifiedPct).toFixed(0)}% unspecified)
                    </span>
                  )}
                </div>
              )}

              {!settings.usePortfolioMix && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <label className="space-y-1 block">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-indigo-600 inline-block" />
                        Equities %
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {settings.customEquityPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={settings.customEquityPct}
                      onChange={(e) =>
                        updateSettings(
                          (prev) => ({
                            ...prev,
                            customEquityPct: Number(e.target.value),
                          }),
                          'Adjust custom equity weight'
                        )
                      }
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-teal-500 inline-block" />
                        Bonds / Fixed Income %
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {settings.customBondPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={settings.customBondPct}
                      onChange={(e) =>
                        updateSettings(
                          (prev) => ({
                            ...prev,
                            customBondPct: Number(e.target.value),
                          }),
                          'Adjust custom bond weight'
                        )
                      }
                      className="w-full accent-teal-600 cursor-pointer"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-slate-400 inline-block" />
                        Cash / T-Bills %
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {settings.customCashPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={settings.customCashPct}
                      onChange={(e) =>
                        updateSettings(
                          (prev) => ({
                            ...prev,
                            customCashPct: Number(e.target.value),
                          }),
                          'Adjust custom cash weight'
                        )
                      }
                      className="w-full accent-slate-600 cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Expected Return & Volatility Override Grid (Monte Carlo only) */}
            {mode === 'montecarlo' && (
            <>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-1 border-t border-slate-200/80 dark:border-slate-800">
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Equity Return %
                </span>
                <input
                  type="number"
                  step={0.25}
                  min={-5}
                  max={20}
                  value={settings.equityMeanPct}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, equityMeanPct: Number(e.target.value) || 0 }),
                      'Adjust expected equity return'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Equity Vol (σ%)
                </span>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={45}
                  value={settings.equityStdDevPct}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, equityStdDevPct: Math.max(0, Number(e.target.value) || 0) }),
                      'Adjust equity volatility'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Bond Return %
                </span>
                <input
                  type="number"
                  step={0.25}
                  min={-5}
                  max={15}
                  value={settings.bondMeanPct}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, bondMeanPct: Number(e.target.value) || 0 }),
                      'Adjust expected bond return'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Bond Vol (σ%)
                </span>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={30}
                  value={settings.bondStdDevPct}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, bondStdDevPct: Math.max(0, Number(e.target.value) || 0) }),
                      'Adjust bond volatility'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Cash Return %
                </span>
                <input
                  type="number"
                  step={0.25}
                  min={-2}
                  max={12}
                  value={settings.cashMeanPct}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, cashMeanPct: Number(e.target.value) || 0 }),
                      'Adjust cash return'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Inflation Vol (σ%)
                </span>
                <input
                  type="number"
                  step={0.25}
                  min={0}
                  max={10}
                  value={settings.inflationStdDevPct}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, inflationStdDevPct: Math.max(0, Number(e.target.value) || 0) }),
                      'Adjust inflation volatility'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Trials (N)
                </span>
                <select
                  value={settings.trialCount}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, trialCount: Number(e.target.value) }),
                      'Change Monte Carlo trial count'
                    )
                  }
                  className="w-full min-h-[32px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                >
                  <option value={500}>500</option>
                  <option value={1000}>1,000</option>
                  <option value={2000}>2,000</option>
                  <option value={2500}>2,500</option>
                </select>
              </label>
            </div>

            {/* Regime Presets & Action Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                  Market Regime:
                </span>
                {MODELING_REGIME_PRESETS.map((preset) => {
                  const isActive =
                    Math.abs(settings.equityMeanPct - preset.patch.equityMeanPct) < 0.05 &&
                    Math.abs(settings.equityStdDevPct - preset.patch.equityStdDevPct) < 0.1 &&
                    Math.abs(settings.bondMeanPct - preset.patch.bondMeanPct) < 0.05;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.description}
                      onClick={() =>
                        updateSettings(
                          (prev) => ({ ...prev, ...preset.patch }),
                          `Apply ${preset.label} volatility preset`
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                          : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleRerunTrials}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-run Trials
                </button>
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>
            </>
            )}
          </div>
        )}
      </div>

      {/* VIEW 1: MONTE CARLO PERCENTILE BANDS */}
      {mode === 'montecarlo' && mcChart && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  Monte Carlo Portfolio Percentile Fan ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-blur">
                  {activeMcHoverRow
                    ? `${activeMcHoverRow.year} (Age ${activeMcHoverRow.age}) · P10: ${fmt(
                        isReal ? activeMcHoverRow.p10Real : activeMcHoverRow.p10Nominal
                      )} · Median (P50): ${fmt(
                        isReal ? activeMcHoverRow.p50Real : activeMcHoverRow.p50Nominal
                      )} · P90: ${fmt(
                        isReal ? activeMcHoverRow.p90Real : activeMcHoverRow.p90Nominal
                      )} · Survival: ${activeMcHoverRow.survivalPct.toFixed(1)}%`
                    : 'Hover or tap any year to inspect P10 / P50 / P90 distribution and survival odds'}
                </p>
                <p className="sm:hidden text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  Swipe chart horizontally · Tap a year to inspect
                </p>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSamplePaths}
                  onChange={(e) => setShowSamplePaths(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Show sample trial paths</span>
              </label>
            </div>

            <div className="w-full overflow-x-auto thin-scrollbar pb-1">
              <svg
                viewBox={`0 0 ${mcChart.width} ${mcChart.height}`}
                className="w-full min-w-[640px] h-auto block select-none"
                onMouseLeave={() => setMcHoveredIdx(null)}
              >
                {/* Y Grid */}
                {mcChart.yTicks.map((tick, i) => (
                  <g key={i}>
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
                      y={tick.y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[12px] font-mono tabular-nums"
                    >
                      {formatCompactAxis(tick.val, currency)}
                    </text>
                  </g>
                ))}

                {/* P10–P90 Outer Band */}
                <path d={mcChart.bandOuter} fill="#4f46e5" fillOpacity="0.11" />

                {/* P25–P75 Inner Band */}
                <path d={mcChart.bandInner} fill="#4f46e5" fillOpacity="0.19" />

                {/* Sample Trial Spaghetti Paths */}
                {showSamplePaths &&
                  mcChart.samplePaths.map((d, idx) => (
                    <path
                      key={idx}
                      d={d}
                      fill="none"
                      stroke="#6366f1"
                      strokeOpacity="0.18"
                      strokeWidth="1"
                    />
                  ))}

                {/* FI Target Line */}
                <path
                  d={mcChart.targetPath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />

                {/* Deterministic Baseline Overlay */}
                {mcChart.baselinePath && (
                  <path
                    d={mcChart.baselinePath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                  />
                )}

                {/* Median P50 Trajectory */}
                <path
                  d={mcChart.medianPath}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Median FI Year Marker */}
                {mcChart.fiMedianIdx >= 0 && (
                  <g>
                    <line
                      x1={mcChart.xAt(mcChart.fiMedianIdx)}
                      x2={mcChart.xAt(mcChart.fiMedianIdx)}
                      y1={mcChart.padT}
                      y2={mcChart.padT + mcChart.innerH}
                      stroke="#dc2626"
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={
                        mcChart.fiMedianIdx > monteCarlo.yearlyPercentiles.length * 0.72
                          ? mcChart.xAt(mcChart.fiMedianIdx) - 5
                          : mcChart.xAt(mcChart.fiMedianIdx) + 5
                      }
                      y={mcChart.padT + 12}
                      textAnchor={
                        mcChart.fiMedianIdx > monteCarlo.yearlyPercentiles.length * 0.72
                          ? 'end'
                          : 'start'
                      }
                      className="fill-red-600 dark:fill-red-400 text-[11px] font-semibold"
                    >
                      Median FI ({monteCarlo.fiYearMedian})
                    </text>
                  </g>
                )}

                {/* X-Axis Labels */}
                {mcChart.xTicks.map((i) => {
                  const pt = monteCarlo.yearlyPercentiles[i];
                  return (
                    <g key={pt.year}>
                      <text
                        x={mcChart.xAt(i)}
                        y={mcChart.height - 22}
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono tabular-nums font-medium"
                      >
                        {pt.year}
                      </text>
                      <text
                        x={mcChart.xAt(i)}
                        y={mcChart.height - 7}
                        textAnchor="middle"
                        className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                      >
                        Age {pt.age}
                      </text>
                    </g>
                  );
                })}

                {/* Hover Crosshair */}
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
                      r="3.5"
                      fill="#6366f1"
                    />
                    <circle
                      cx={mcChart.xAt(mcHoveredIdx)}
                      cy={mcChart.yAt(mcChart.p50[mcHoveredIdx])}
                      r="5"
                      fill="#4f46e5"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <circle
                      cx={mcChart.xAt(mcHoveredIdx)}
                      cy={mcChart.yAt(mcChart.p10[mcHoveredIdx])}
                      r="3.5"
                      fill="#6366f1"
                    />
                  </g>
                )}

                {/* Invisible Hit Targets */}
                {monteCarlo.yearlyPercentiles.map((pt, i) => {
                  const colW = mcChart.innerW / Math.max(1, monteCarlo.yearlyPercentiles.length);
                  return (
                    <rect
                      key={pt.year}
                      x={mcChart.xAt(i) - colW / 2}
                      y={mcChart.padT}
                      width={Math.max(8, colW)}
                      height={mcChart.innerH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setMcHoveredIdx(i)}
                      onClick={() => setMcHoveredIdx(i)}
                      onTouchStart={() => setMcHoveredIdx(i)}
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
                Seed #{settings.seed} · {monteCarlo.trialCount.toLocaleString()} paths
              </span>
            </div>
          </div>

          {/* Percentile Milestone Breakdown */}
          {retirementMilestoneRow && horizonMilestoneRow && (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Distribution Milestones ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                </h3>
              </div>

              {/* Mobile Stacked Milestone Cards */}
              <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
                {[
                  {
                    title: 'Target Retirement',
                    subtitle: `Age ${retirementMilestoneRow.age} · ${retirementMilestoneRow.year}`,
                    row: retirementMilestoneRow,
                  },
                  {
                    title: 'Horizon Age',
                    subtitle: `Age ${horizonMilestoneRow.age} · ${horizonMilestoneRow.year}`,
                    row: horizonMilestoneRow,
                  },
                ].map((item) => (
                  <div key={item.title} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {item.subtitle}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Funded Odds
                        </div>
                        <div
                          className={`text-sm font-mono font-semibold tabular-nums ${successToneClass(
                            item.row.survivalPct
                          )}`}
                        >
                          {item.row.survivalPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Median (50th Pct)
                      </span>
                      <span className="text-sm font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400 privacy-blur">
                        {fmt(isReal ? item.row.p50Real : item.row.p50Nominal)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="px-3 py-2 rounded-xl bg-slate-50/70 dark:bg-[#13191D]/70 border border-slate-100 dark:border-slate-800/80">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          10th Pct (Downside)
                        </div>
                        <div className="text-xs font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200 mt-0.5 privacy-blur">
                          {fmt(isReal ? item.row.p10Real : item.row.p10Nominal)}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-slate-50/70 dark:bg-[#13191D]/70 border border-slate-100 dark:border-slate-800/80">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          25th Pct
                        </div>
                        <div className="text-xs font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200 mt-0.5 privacy-blur">
                          {fmt(isReal ? item.row.p25Real : item.row.p25Nominal)}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-slate-50/70 dark:bg-[#13191D]/70 border border-slate-100 dark:border-slate-800/80">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          75th Pct
                        </div>
                        <div className="text-xs font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200 mt-0.5 privacy-blur">
                          {fmt(isReal ? item.row.p75Real : item.row.p75Nominal)}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-slate-50/70 dark:bg-[#13191D]/70 border border-slate-100 dark:border-slate-800/80">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          90th Pct (Upside)
                        </div>
                        <div className="text-xs font-mono font-medium tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 privacy-blur">
                          {fmt(isReal ? item.row.p90Real : item.row.p90Nominal)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Percentile Comparison Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-[#13191D] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-left font-medium px-4 py-2">Milestone</th>
                      <th className="text-right font-medium px-3 py-2">10th Pct (Downside)</th>
                      <th className="text-right font-medium px-3 py-2">25th Pct</th>
                      <th className="text-right font-medium px-3 py-2">Median (50th)</th>
                      <th className="text-right font-medium px-3 py-2">75th Pct</th>
                      <th className="text-right font-medium px-3 py-2">90th Pct (Upside)</th>
                      <th className="text-right font-medium px-4 py-2">Funded %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                    {[
                      {
                        label: `Target Retirement (Age ${retirementMilestoneRow.age} · ${retirementMilestoneRow.year})`,
                        row: retirementMilestoneRow,
                      },
                      {
                        label: `Horizon Age (Age ${horizonMilestoneRow.age} · ${horizonMilestoneRow.year})`,
                        row: horizonMilestoneRow,
                      },
                    ].map((item) => (
                      <tr key={item.label}>
                        <td className="px-4 py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                          {item.label}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300 privacy-blur">
                          {fmt(isReal ? item.row.p10Real : item.row.p10Nominal)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300 privacy-blur">
                          {fmt(isReal ? item.row.p25Real : item.row.p25Nominal)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-indigo-600 dark:text-indigo-400 privacy-blur">
                          {fmt(isReal ? item.row.p50Real : item.row.p50Nominal)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300 privacy-blur">
                          {fmt(isReal ? item.row.p75Real : item.row.p75Nominal)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-emerald-700 dark:text-emerald-400 privacy-blur">
                          {fmt(isReal ? item.row.p90Real : item.row.p90Nominal)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold ${successToneClass(
                            item.row.survivalPct
                          )}`}
                        >
                          {item.row.survivalPct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: HISTORICAL MARKET BACKTESTING */}
      {mode === 'backtesting' && histChart && (
        <div className="space-y-4">
          {/* Historical Cohort Chart Card */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  Rolling Historical Market Cohorts ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-blur">
                  {activeHistHoverRow
                    ? `Yr ${activeHistHoverRow.yearIndex} (Age ${activeHistHoverRow.age}) · Hist Median: ${fmt(
                        isReal ? activeHistHoverRow.p50Real : activeHistHoverRow.p50Nominal
                      )} · 10th Pct: ${fmt(
                        isReal ? activeHistHoverRow.p10Real : activeHistHoverRow.p10Nominal
                      )}${
                        activeSelectedCohort
                          ? ` · ${activeSelectedCohort.startYear} Cohort: ${fmt(
                              histChart.selectedVals[histHoveredIdx ?? 0] ?? 0
                            )}`
                          : ''
                      }`
                    : `${historical.totalCohorts} rolling ${historical.horizonYears}-year paths evaluated (${historical.fullCohortsCount} full sequential${
                        historical.wrappedCohortsCount > 0
                          ? ` · ${historical.wrappedCohortsCount} cycle-wrapped`
                          : ''
                      })`}
                </p>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.wrapHistoricalPeriods}
                  onChange={(e) =>
                    updateSettings(
                      (p) => ({ ...p, wrapHistoricalPeriods: e.target.checked }),
                      'Toggle wrapped historical periods'
                    )
                  }
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Include recent cohorts (wrap past 2024)</span>
              </label>
            </div>

            {/* Notable Crisis Highlights Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
                Highlight Cohort:
              </span>
              {NOTABLE_HISTORICAL_EVENTS.filter((ev) =>
                historical.cohorts.some((c) => c.startYear === ev.startYear)
              ).map((ev) => {
                const isSelected = activeSelectedCohort?.startYear === ev.startYear;
                return (
                  <button
                    key={ev.startYear}
                    type="button"
                    title={ev.summary}
                    onClick={() => setSelectedCohortYear(ev.startYear)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                        : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {ev.label}
                  </button>
                );
              })}
              {historical.worstCohort && (
                <button
                  type="button"
                  onClick={() => setSelectedCohortYear(historical.worstCohort!.startYear)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                    activeSelectedCohort?.startYear === historical.worstCohort.startYear
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                      : 'bg-white dark:bg-[#161D22] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Worst Case ({historical.worstCohort.startYear})
                </button>
              )}
            </div>

            <div className="w-full overflow-x-auto thin-scrollbar pb-1">
              <svg
                viewBox={`0 0 ${histChart.width} ${histChart.height}`}
                className="w-full min-w-[640px] h-auto block select-none"
                onMouseLeave={() => setHistHoveredIdx(null)}
              >
                {histChart.yTicks.map((tick, i) => (
                  <g key={i}>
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
                      y={tick.y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                    >
                      {formatCompactAxis(tick.val, currency)}
                    </text>
                  </g>
                ))}

                {/* All Individual Cohorts */}
                {histChart.cohortLines.map((line) => (
                  <path
                    key={line.startYear}
                    d={line.path}
                    fill="none"
                    stroke={line.survived ? '#14b8a6' : '#f43f5e'}
                    strokeOpacity={line.survived ? 0.14 : 0.34}
                    strokeWidth={line.survived ? 1 : 1.25}
                  />
                ))}

                {/* FI Target Line */}
                <path
                  d={histChart.targetPath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />

                {/* Historical 10th Percentile & Median */}
                <path
                  d={histChart.p10Path}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
                <path
                  d={histChart.medianPath}
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="2.25"
                />

                {/* Highlighted / Selected Historical Cohort */}
                {histChart.selectedPath && (
                  <path
                    d={histChart.selectedPath}
                    fill="none"
                    stroke={activeSelectedCohort?.survived ? '#d97706' : '#e11d48'}
                    strokeWidth="2.75"
                    strokeLinecap="round"
                  />
                )}

                {/* X-Axis Labels */}
                {histChart.xTicks.map((i) => {
                  const pt = historical.yearlyPercentiles[i];
                  return (
                    <g key={pt.year}>
                      <text
                        x={histChart.xAt(i)}
                        y={histChart.height - 20}
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 text-[11px] font-mono tabular-nums font-medium"
                      >
                        Yr {pt.yearIndex}
                      </text>
                      <text
                        x={histChart.xAt(i)}
                        y={histChart.height - 6}
                        textAnchor="middle"
                        className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                      >
                        Age {pt.age}
                      </text>
                    </g>
                  );
                })}

                {/* Hover Crosshair */}
                {histHoveredIdx !== null && histChart.p50[histHoveredIdx] !== undefined && (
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
                      r="4.5"
                      fill="#0f766e"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    {histChart.selectedVals[histHoveredIdx] !== undefined && (
                      <circle
                        cx={histChart.xAt(histHoveredIdx)}
                        cy={histChart.yAt(histChart.selectedVals[histHoveredIdx])}
                        r="4.5"
                        fill={activeSelectedCohort?.survived ? '#d97706' : '#e11d48'}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                    )}
                  </g>
                )}

                {historical.yearlyPercentiles.map((pt, i) => {
                  const colW = histChart.innerW / Math.max(1, historical.yearlyPercentiles.length);
                  return (
                    <rect
                      key={pt.year}
                      x={histChart.xAt(i) - colW / 2}
                      y={histChart.padT}
                      width={Math.max(8, colW)}
                      height={histChart.innerH}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHistHoveredIdx(i)}
                      onClick={() => setHistHoveredIdx(i)}
                      onTouchStart={() => setHistHoveredIdx(i)}
                    />
                  );
                })}
              </svg>
            </div>

            {activeSelectedCohort && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Selected Cohort: {activeSelectedCohort.startYear}
                    {activeSelectedCohort.notableEventLabel
                      ? ` (${activeSelectedCohort.notableEventLabel})`
                      : ''}
                  </span>
                  <span className="font-mono tabular-nums">
                    1st 5-Yr Real CAGR:{' '}
                    <span
                      className={
                        activeSelectedCohort.first5YrRealCagrPct >= 0
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-rose-600 dark:text-rose-400 font-medium'
                      }
                    >
                      {activeSelectedCohort.first5YrRealCagrPct >= 0 ? '+' : ''}
                      {activeSelectedCohort.first5YrRealCagrPct.toFixed(1)}%/yr
                    </span>
                  </span>
                  <span className="font-mono tabular-nums">
                    Outcome:{' '}
                    <span
                      className={
                        activeSelectedCohort.survived
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-rose-600 dark:text-rose-400 font-semibold'
                      }
                    >
                      {activeSelectedCohort.survived
                        ? `Funded through Age ${historical.horizonAge}`
                        : `Depleted at Age ${activeSelectedCohort.depletionAge}`}
                    </span>
                  </span>
                </div>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 privacy-blur">
                  Ending:{' '}
                  {fmt(
                    isReal ? activeSelectedCohort.endingReal : activeSelectedCohort.endingNominal
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Rolling Historical Cohort Table */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Rolling Historical Cohorts ({filteredCohorts.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any start year row to highlight its trajectory on the chart above
                </p>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                {(
                  [
                    { id: 'all', label: `All (${historical.totalCohorts})` },
                    { id: 'failed', label: `Depleted (${historical.failedCount})` },
                    { id: 'survived', label: `Funded (${historical.survivedCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCohortFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                      cohortFilter === tab.id
                        ? 'bg-white dark:bg-[#161D22] text-slate-900 dark:text-slate-100 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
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
                        onClick={() => handleToggleCohortSort('startYear')}
                        className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        Start Year {cohortSortField === 'startYear' ? (cohortSortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th className="text-left font-medium px-3 py-2">Period</th>
                    <th className="text-right font-medium px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCohortSort('first5')}
                        className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        1st 5-Yr Real {cohortSortField === 'first5' ? (cohortSortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th className="text-right font-medium px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCohortSort('fiYear')}
                        className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        FI Reached {cohortSortField === 'fiYear' ? (cohortSortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th className="text-left font-medium px-3 py-2">Outcome</th>
                    <th className="text-right font-medium px-4 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCohortSort('ending')}
                        className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        Ending Balance {cohortSortField === 'ending' ? (cohortSortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredCohorts.map((c) => {
                    const isSelected = activeSelectedCohort?.startYear === c.startYear;
                    const endVal = isReal ? c.endingReal : c.endingNominal;
                    return (
                      <tr
                        key={c.startYear}
                        onClick={() => setSelectedCohortYear(c.startYear)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-amber-50/75 dark:bg-amber-950/30'
                            : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-4 py-2 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {c.startYear}
                          {c.notableEventShort && (
                            <span className="ml-2 text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400">
                              · {c.notableEventLabel}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
                          {c.isWrapped ? 'Wrapped (2024→1928)' : `${c.startYear}–${c.endCalendarYear}`}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap ${
                            c.first5YrRealCagrPct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {c.first5YrRealCagrPct >= 0 ? '+' : ''}
                          {c.first5YrRealCagrPct.toFixed(1)}%/yr
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {c.fiYear !== null ? `${c.fiYear} (Age ${c.fiAge})` : '—'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {c.survived ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Funded to {historical.horizonAge}
                            </span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400 font-medium">
                              Depleted Age {c.depletionAge}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap privacy-blur">
                          {fmt(endVal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Comprehensive Methodology Info Popout */}
      {showMethodModal && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modeling-method-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowMethodModal(false);
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-2xl`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <HelpCircle className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="modeling-method-modal-title" className={MODAL_TITLE}>
                    {mode === 'montecarlo'
                      ? 'How Monte Carlo Simulation Works'
                      : 'How Historical Back Testing Works'}
                  </h3>
                  <p className={MODAL_SUBTITLE}>
                    {mode === 'montecarlo'
                      ? 'Stochastic return sampling, cashflow replay, and percentile band interpretation'
                      : 'Rolling 1928–2024 market cohorts, sequence-of-returns stress testing, and wrapping'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMethodModal(false)}
                aria-label="Close methodology explanation"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`${MODAL_BODY} space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
              {mode === 'montecarlo' ? (
                <>
                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      1. Randomized Annual Return &amp; Inflation Trials
                    </h4>
                    <p>
                      Instead of applying a single smooth return every year, the simulator runs{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {monteCarlo.trialCount.toLocaleString()}
                      </span>{' '}
                      independent lifetimes from your current age through Horizon Age{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {monteCarlo.horizonAge}
                      </span>
                      . Each year draws correlated log-normal returns for Equities, Fixed Income/Bonds, and Cash plus stochastic CPI inflation around your configured regime.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      2. Portfolio Asset Mix &amp; Correlations
                    </h4>
                    <p>
                      Your portfolio&apos;s Equities, Bonds, and Cash weights ({effectiveWeights.equityPct}% /{' '}
                      {effectiveWeights.bondPct}% / {effectiveWeights.cashPct}%) set the blended expected return and volatility. Asset shocks preserve cross-asset behavior: equities carry the largest volatility, bonds cushion downturns with partial correlation, and inflation shocks lightly pressure real bond yields.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      3. Year-by-Year Cashflow &amp; Sequence Risk
                    </h4>
                    <p>
                      Every trial applies your actual employment streams, CPP/OAS or pensions, life events, expenses, retirement tax assumptions, and custom year overrides. When negative returns strike just before or right after retirement, withdrawals lock in losses — creating sequence-of-returns risk even if long-term average returns look healthy.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      4. Reading Percentiles &amp; Success Rate
                    </h4>
                    <p>
                      Success Rate is the share of simulated lifetimes that stay above zero all the way to Age{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {monteCarlo.horizonAge}
                      </span>
                      . P10 represents the 10th percentile (90% of scenarios finished higher), P50 is the median path, and P90 represents strong favorable markets. Fixed-nominal pensions are discounted by each trial&apos;s cumulative CPI inflation.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      1. Rolling Historical Market Cohorts (1928–2024)
                    </h4>
                    <p>
                      Every starting year in our 97-year historical dataset launches a complete{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {historical.horizonYears}-year
                      </span>{' '}
                      cohort ({historical.totalCohorts} cohorts total). Each cohort applies actual year-by-year S&amp;P 500 equity total returns, US Treasury bond returns, 3-month T-bill cash yields, and CPI-U inflation in exact chronological order weighted by your Equities / Bonds / Cash split ({effectiveWeights.equityPct}% / {effectiveWeights.bondPct}% / {effectiveWeights.cashPct}%).
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      2. Inflation-Aware Cashflow Replay
                    </h4>
                    <p>
                      Living expenses and inflation-indexed pensions adjust alongside each historical year&apos;s CPI-U inflation, while fixed-nominal pensions lose purchasing power during high-inflation decades such as the 1970s. Because real market cycles show autocorrelation and fat tails, backtesting captures multi-year recessions and inflation spikes more realistically than independent coin flips.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      3. Historical Stress Scenarios
                    </h4>
                    <p>
                      Click any cohort row in the table (such as 1929 Great Depression, 1966 Stagflation, 1973 Oil Shock, 2000 Dot-Com Bust, or 2008 Global Financial Crisis) to trace its exact trajectory against the P10–P90 envelope.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      4. Rolling Wrap Mode (2024 → 1928)
                    </h4>
                    <p>
                      For horizons longer than the remaining years after a recent start year (for example starting in 2000 with a 50-year horizon), enabling wrapping seamlessly continues from 2024 into 1928 so recent start dates still receive full-length tests. Turn wrapping off in Assumptions to inspect only uninterrupted historical periods.
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className={MODAL_FOOTER}>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Horizon Age {mode === 'montecarlo' ? monteCarlo.horizonAge : historical.horizonAge} · Today&apos;s Dollars basis controls inflation display
              </span>
              <button
                type="button"
                onClick={() => setShowMethodModal(false)}
                className={MODAL_PRIMARY_BTN}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
