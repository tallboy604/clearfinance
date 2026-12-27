import { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  HelpCircle,
  Info,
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
import { calculateAgeFromBirthYear } from '../utils/fireIncomeWorksheet';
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
  onGoToIncome?: () => void;
  onGoToExpenses?: () => void;
  onCelebrate?: () => void;
}

type CohortFilterMode = 'all' | 'failed' | 'survived';
type CohortSortField = 'startYear' | 'fiYear' | 'ending' | 'first5';
type ModelingInfoTopic =
  | 'marketRegime'
  | 'fanChart'
  | 'milestoneCurve'
  | 'milestoneTargetRetirement'
  | 'milestoneHorizonAge'
  | 'percentiles'
  | 'histKpiSuccess'
  | 'histKpiFiYear'
  | 'histKpiMedian'
  | 'histKpiWorst'
  | 'histChart';

type NormalCurveKey = 'mc-retirement' | 'mc-horizon' | 'hist-retirement' | 'hist-horizon';

function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

interface MilestoneCurveData {
  width: number;
  height: number;
  padL: number;
  padR: number;
  padT: number;
  padB: number;
  plotW: number;
  baseY: number;
  degenerate: boolean;
  v10: number;
  v25: number;
  v50: number;
  v75: number;
  v90: number;
  fullOutline: string;
  areaLeftTail: string;
  areaOuterBand: string;
  areaInnerBand: string;
  areaRightTail: string;
  xTicks: Array<{ val: number; x: number }>;
  markers: Array<{
    key: 'p10' | 'p25' | 'p50' | 'p75' | 'p90';
    label: string;
    val: number;
    x: number;
    y: number;
  }>;
  fiTargetX: number | null;
  highlightX: number | null;
  highlightY: number | null;
  evalAtRatio: (ratio: number) => {
    val: number;
    x: number;
    y: number;
    approxPct: number;
  };
}

function buildMilestoneCurveData(
  p10: number,
  p25: number,
  p50: number,
  p75: number,
  p90: number,
  fiTarget: number | null,
  highlightValue: number | null = null
): MilestoneCurveData {
  const width = 460;
  const height = 168;
  const padL = 16;
  const padR = 16;
  const padT = 26;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = padT + plotH;

  const v10 = Math.max(0, p10);
  const v25 = Math.max(v10, p25);
  const v50 = Math.max(v25, p50);
  const v75 = Math.max(v50, p75);
  const v90 = Math.max(v75, p90);

  const spread = v90 - v10;
  if (spread <= 1) {
    const xPos = padL + plotW * 0.5;
    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      baseY,
      degenerate: true,
      v10,
      v25,
      v50,
      v75,
      v90,
      fullOutline: `M ${padL} ${baseY} L ${width - padR} ${baseY}`,
      areaLeftTail: '',
      areaOuterBand: '',
      areaInnerBand: '',
      areaRightTail: '',
      xTicks: [{ val: v50, x: xPos }],
      markers: [
        { key: 'p10', label: 'P10', val: v10, x: xPos, y: baseY },
        { key: 'p25', label: 'P25', val: v25, x: xPos, y: baseY },
        { key: 'p50', label: 'P50', val: v50, x: xPos, y: baseY - 24 },
        { key: 'p75', label: 'P75', val: v75, x: xPos, y: baseY },
        { key: 'p90', label: 'P90', val: v90, x: xPos, y: baseY },
      ],
      fiTargetX: null,
      highlightX: null,
      highlightY: null,
      evalAtRatio: () => ({
        val: v50,
        x: xPos,
        y: baseY - 24,
        approxPct: 50,
      }),
    };
  }

  // Asymmetric split-normal fit anchored directly to the simulated percentiles
  const fallbackSigma = spread / 2.5632;
  const rawSigmaL = (v50 - v10) / 1.2816;
  const rawSigmaR = (v90 - v50) / 1.2816;
  const sigmaL = rawSigmaL > 0 ? rawSigmaL : fallbackSigma * 0.25;
  const sigmaR = rawSigmaR > 0 ? rawSigmaR : fallbackSigma * 0.45;

  const xMin = Math.max(0, Math.min(v10 - sigmaL * 0.9, v50 - sigmaL * 2.2));
  const xMax = Math.max(v90 + sigmaR * 0.9, v50 + sigmaR * 2.2, xMin + 1);
  const domainSpan = Math.max(1, xMax - xMin);

  const toX = (val: number) => padL + ((val - xMin) / domainSpan) * plotW;
  const pdf = (val: number) => {
    const s = val <= v50 ? Math.max(sigmaL, 1e-6) : Math.max(sigmaR, 1e-6);
    const z = (val - v50) / s;
    return Math.exp(-0.5 * z * z);
  };
  const toY = (val: number) => baseY - pdf(val) * (plotH - 4);

  const buildArea = (a: number, b: number, steps = 28) => {
    const start = Math.max(xMin, Math.min(xMax, a));
    const end = Math.max(start, Math.min(xMax, b));
    if (end - start <= 1e-6) return '';
    let d = `M ${toX(start).toFixed(1)} ${baseY.toFixed(1)}`;
    for (let i = 0; i <= steps; i += 1) {
      const xVal = start + ((end - start) * i) / steps;
      d += ` L ${toX(xVal).toFixed(1)} ${toY(xVal).toFixed(1)}`;
    }
    d += ` L ${toX(end).toFixed(1)} ${baseY.toFixed(1)} Z`;
    return d;
  };

  const outlineSteps = 96;
  let fullOutline = '';
  for (let i = 0; i <= outlineSteps; i += 1) {
    const xVal = xMin + (domainSpan * i) / outlineSteps;
    fullOutline += `${i === 0 ? 'M' : ' L'} ${toX(xVal).toFixed(1)} ${toY(xVal).toFixed(1)}`;
  }

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = xMin + domainSpan * t;
    return { val, x: toX(val) };
  });

  const markers: MilestoneCurveData['markers'] = [
    { key: 'p10', label: 'P10', val: v10, x: toX(v10), y: toY(v10) },
    { key: 'p25', label: 'P25', val: v25, x: toX(v25), y: toY(v25) },
    { key: 'p50', label: 'P50', val: v50, x: toX(v50), y: toY(v50) },
    { key: 'p75', label: 'P75', val: v75, x: toX(v75), y: toY(v75) },
    { key: 'p90', label: 'P90', val: v90, x: toX(v90), y: toY(v90) },
  ];

  const fiTargetX =
    fiTarget !== null && fiTarget >= xMin && fiTarget <= xMax ? toX(fiTarget) : null;
  const clampedHighlight =
    highlightValue !== null && Number.isFinite(highlightValue)
      ? Math.max(xMin, Math.min(xMax, Math.max(0, highlightValue)))
      : null;
  const highlightX = clampedHighlight !== null ? toX(clampedHighlight) : null;
  const highlightY = clampedHighlight !== null ? toY(clampedHighlight) : null;

  return {
    width,
    height,
    padL,
    padR,
    padT,
    padB,
    plotW,
    baseY,
    degenerate: false,
    v10,
    v25,
    v50,
    v75,
    v90,
    fullOutline,
    areaLeftTail: buildArea(xMin, v10, 18),
    areaOuterBand: `${buildArea(v10, v25, 16)} ${buildArea(v75, v90, 16)}`.trim(),
    areaInnerBand: buildArea(v25, v75, 36),
    areaRightTail: buildArea(v90, xMax, 18),
    xTicks,
    markers,
    fiTargetX,
    highlightX,
    highlightY,
    evalAtRatio: (ratio: number) => {
      const clampedRatio = Math.max(0, Math.min(1, ratio));
      const val = xMin + clampedRatio * domainSpan;
      const s = val <= v50 ? Math.max(sigmaL, 1e-6) : Math.max(sigmaR, 1e-6);
      const z = (val - v50) / s;
      const approxPct = Math.max(0.5, Math.min(99.5, normalCdf(z) * 100));
      return {
        val,
        x: toX(val),
        y: toY(val),
        approxPct,
      };
    },
  };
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
    [fireDoc.modelingSettings]
  );

  const isReal = effectiveAssumptions.displayInRealDollars;
  const currency = fireDoc.currency;
  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });

  const [showSamplePaths, setShowSamplePaths] = useState(true);
  const [showControls, setShowControls] = useState(true);
  const [showMethodModal, setShowMethodModal] = useState(false);
  const [activeInfoTopic, setActiveInfoTopic] = useState<ModelingInfoTopic | null>(null);
  const [mcHoveredIdx, setMcHoveredIdx] = useState<number | null>(null);
  const [histHoveredIdx, setHistHoveredIdx] = useState<number | null>(null);
  const [curveHover, setCurveHover] = useState<{ key: NormalCurveKey; ratio: number } | null>(null);
  const [selectedCohortYear, setSelectedCohortYear] = useState<number | null>(null);
  const [cohortFilter, setCohortFilter] = useState<CohortFilterMode>('all');
  const [cohortSortField, setCohortSortField] = useState<CohortSortField>('ending');
  const [cohortSortAsc, setCohortSortAsc] = useState(true);

  const handleCurvePointer = (
    key: NormalCurveKey,
    clientX: number,
    svgEl: SVGSVGElement,
    curve: MilestoneCurveData
  ) => {
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * curve.width;
    const ratio = Math.max(0, Math.min(1, (svgX - curve.padL) / Math.max(1, curve.plotW)));
    setCurveHover({ key, ratio });
  };

  useEffect(() => {
    if (!showMethodModal && !activeInfoTopic) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowMethodModal(false);
        setActiveInfoTopic(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeInfoTopic, showMethodModal]);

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

  const householdPartners = useMemo(() => {
    const people = fireDoc.incomeWorksheet?.people ?? [];
    const primary = people.find((p) => p.role === 'primary');
    const spouse = people.find((p) => p.role === 'spouse');
    const currentAge = Math.round(effectiveAssumptions.currentAge);
    const primaryFull = primary?.name.trim() || 'Primary';
    const primaryShort = primaryFull.split(/\s+/)[0];
    const primaryBirthYear = primary?.birthYear ?? baseYear - currentAge;
    const primaryAgeNow = calculateAgeFromBirthYear(primaryBirthYear, baseYear);
    const spouseFull = spouse ? spouse.name.trim() || 'Spouse' : null;
    const spouseShort = spouseFull ? spouseFull.split(/\s+/)[0] : null;
    const spouseAgeNow = spouse ? calculateAgeFromBirthYear(spouse.birthYear, baseYear) : null;
    const targetYearsToRetire = Math.max(
      0,
      Math.round(effectiveAssumptions.targetRetirementAge - effectiveAssumptions.currentAge)
    );
    return {
      primaryFull,
      primaryShort,
      primaryAgeNow,
      spouseFull,
      spouseShort,
      spouseAgeNow,
      targetYearsToRetire,
    };
  }, [
    baseYear,
    effectiveAssumptions.currentAge,
    effectiveAssumptions.targetRetirementAge,
    fireDoc.incomeWorksheet?.people,
  ]);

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
      'Reset market conditions to defaults'
    );
  };

  const isEmptyPlan =
    effectiveStartingPortfolio <= 0 && effectiveAssumptions.annualExpenses <= 0;

  const formatFiRangeLabel = (
    reachedNow: boolean,
    p10Year: number | null,
    medianYear: number | null,
    p90Year: number | null,
    fiPct: number,
    horizonYear: number
  ): { headline: string; detail: string } => {
    if (isEmptyPlan) {
      return {
        headline: '-',
        detail: 'Add portfolio & expenses',
      };
    }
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
    const width = 920;
    const height = 292;
    const padL = 58;
    const padR = 18;
    const padT = 20;
    const padB = 40;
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

    const xStep = Math.max(1, Math.ceil(pts.length / 9));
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
    const width = 920;
    const height = 292;
    const padL = 56;
    const padR = 18;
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

    const xStep = Math.max(1, Math.ceil(pts.length / 9));
    const xTicks: number[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      if (
        i === 0 ||
        i === pts.length - 1 ||
        (i % xStep === 0 && pts.length - 1 - i >= Math.ceil(xStep * 0.6))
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

  const histRetirementMilestoneRow = useMemo(() => {
    const targetAge = Math.round(effectiveAssumptions.targetRetirementAge);
    return (
      historical.yearlyPercentiles.find((p) => p.age >= targetAge) ??
      historical.yearlyPercentiles[historical.yearlyPercentiles.length - 1] ??
      null
    );
  }, [effectiveAssumptions.targetRetirementAge, historical.yearlyPercentiles]);

  const histHorizonMilestoneRow =
    historical.yearlyPercentiles[historical.yearlyPercentiles.length - 1] ?? null;

  const activeMcHoverRow =
    mcHoveredIdx !== null && monteCarlo.yearlyPercentiles[mcHoveredIdx]
      ? monteCarlo.yearlyPercentiles[mcHoveredIdx]
      : null;

  const activeHistHoverRow =
    histHoveredIdx !== null && historical.yearlyPercentiles[histHoveredIdx]
      ? historical.yearlyPercentiles[histHoveredIdx]
      : null;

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
              Add portfolio balances, income, and annual expenses to generate meaningful sequence-of-returns probabilities.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onGoToPortfolio}
              className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
            >
              Manage Portfolio
            </button>
            {onGoToIncome && (
              <button
                type="button"
                onClick={onGoToIncome}
                className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
              >
                Manage Income
              </button>
            )}
            {onGoToExpenses && (
              <button
                type="button"
                onClick={onGoToExpenses}
                className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
              >
                Manage Expenses
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Outcome Highlight Strip: Success Rate through Horizon Age + FI Year Range */}
      {mode === 'montecarlo' ? (
        <div className="bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-2 md:grid-cols-3 gap-px">
          {/* Card 1: Success Rate through Horizon Age */}
          <div className="col-span-2 md:col-span-1 bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                <span className="sm:hidden">
                  Success (Age {monteCarlo.horizonAge})
                </span>
                <span className="hidden sm:inline">
                  Success Rate through Age {monteCarlo.horizonAge} ({monteCarlo.horizonYear})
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
                      ? 'text-slate-400 dark:text-slate-500'
                      : successToneClass(monteCarlo.successRatePct)
                  }`}
                >
                  {isEmptyPlan ? '-' : `${monteCarlo.successRatePct.toFixed(1)}%`}
                </p>
                <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums self-baseline">
                  Monte Carlo
                </span>
              </div>
              <p className="md:hidden text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {effectiveAssumptions.safeWithdrawalRatePct}% SWR:{' '}
                <span
                  className={
                    isEmptyPlan
                      ? 'text-slate-400 dark:text-slate-500'
                      : baselineFundedToHorizon
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {isEmptyPlan
                    ? '-'
                    : baselineFundedToHorizon
                    ? 'Funded'
                    : `Depl. ${deterministicProjection.depletionAge}`}
                </span>
              </p>
            </div>
            <p className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {effectiveAssumptions.safeWithdrawalRatePct}% SWR baseline:{' '}
              <span
                className={
                  isEmptyPlan
                    ? 'text-slate-400 dark:text-slate-500'
                    : baselineFundedToHorizon
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {isEmptyPlan
                  ? '-'
                  : baselineFundedToHorizon
                  ? 'Funded to horizon'
                  : `Depletes Age ${deterministicProjection.depletionAge}`}
              </span>
            </p>
          </div>

          {/* Card 2: Projected FI Year Range */}
          <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                <span className="sm:hidden">FI Year</span>
                <span className="hidden sm:inline">FI Year Range (10th – 90th Pct)</span>
              </p>
              <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur shrink-0">
                Target {formatCompactAxis(deterministicProjection.fiTargetToday, currency)}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5 sm:gap-2.5 min-w-0">
              <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate">
                {mcFiSummary.headline}
              </p>
              {!monteCarlo.fiReachedNow && monteCarlo.fiAgeP10 !== null && monteCarlo.fiAgeP90 !== null && (
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                  Age {monteCarlo.fiAgeP10 === monteCarlo.fiAgeP90 ? monteCarlo.fiAgeP10 : `${monteCarlo.fiAgeP10}–${monteCarlo.fiAgeP90}`}
                </span>
              )}
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {mcFiSummary.detail}
            </p>
          </div>

          {/* Card 3: Portfolio at Horizon Age */}
          <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                <span className="sm:hidden">Median</span>
                <span className="hidden sm:inline">
                  Median Terminal Balance ({isReal ? "Today's $" : 'Nominal'})
                </span>
              </p>
              <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                Age {monteCarlo.horizonAge}
              </span>
            </div>
            <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
              {fmt(isReal ? monteCarlo.medianTerminalReal : monteCarlo.medianTerminalNominal)}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
              <span className="sm:hidden">
                P10:{' '}
                {formatCompactAxis(
                  isReal ? monteCarlo.p10TerminalReal : monteCarlo.p10TerminalNominal,
                  currency
                )}{' '}
                · P90:{' '}
                {formatCompactAxis(
                  isReal ? monteCarlo.p90TerminalReal : monteCarlo.p90TerminalNominal,
                  currency
                )}
              </span>
              <span className="hidden sm:inline">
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
              </span>
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-2 xl:grid-cols-4 gap-px">
          {/* Card 1: Historical Success Rate through Horizon Age */}
          <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  <span className="sm:hidden">Success (Age {historical.horizonAge})</span>
                  <span className="hidden sm:inline">
                    Historical Success (Age {historical.horizonAge})
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic('histKpiSuccess')}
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
                    ? 'text-slate-400 dark:text-slate-500'
                    : successToneClass(historical.successRatePct)
                }`}
              >
                {isEmptyPlan ? '-' : `${historical.successRatePct.toFixed(1)}%`}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate self-baseline">
                {isEmptyPlan ? (
                  '-'
                ) : (
                  <>
                    {historical.survivedCount}/{historical.totalCohorts}
                    <span className="hidden sm:inline"> survived</span>
                  </>
                )}
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {effectiveAssumptions.safeWithdrawalRatePct}% SWR:{' '}
              <span
                className={
                  isEmptyPlan
                    ? 'text-slate-400 dark:text-slate-500'
                    : baselineFundedToHorizon
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {isEmptyPlan
                  ? '-'
                  : baselineFundedToHorizon
                  ? 'Funded'
                  : `Depletes ${deterministicProjection.depletionAge}`}
              </span>
            </p>
          </div>

          {/* Card 2: Historical FI Year Range */}
          <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  <span className="sm:hidden">FI Year</span>
                  <span className="hidden sm:inline">Historical FI Year (P10–P90)</span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic('histKpiFiYear')}
                  aria-label="About Historical FI Year"
                  title="About Historical FI Year"
                  className="p-0.5 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
              <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur shrink-0">
                Target {formatCompactAxis(deterministicProjection.fiTargetToday, currency)}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5 sm:gap-2.5 min-w-0">
              <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate">
                {histFiSummary.headline}
              </p>
              {!historical.fiReachedNow && histFiAgeP10 !== null && histFiAgeP90 !== null && (
                <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                  Age {histFiAgeP10 === histFiAgeP90 ? histFiAgeP10 : `${histFiAgeP10}–${histFiAgeP90}`}
                </span>
              )}
            </div>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {histFiSummary.detail}
            </p>
          </div>

          {/* Card 3: Historical Terminal Balance */}
          <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  <span className="sm:hidden">Median</span>
                  <span className="hidden sm:inline">
                    Median Terminal ({isReal ? "Today's $" : 'Nominal'})
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic('histKpiMedian')}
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
              {fmt(
                histTerminalRow
                  ? isReal
                    ? histTerminalRow.p50Real
                    : histTerminalRow.p50Nominal
                  : historical.medianEndingReal
              )}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
              P10:{' '}
              {formatCompactAxis(
                histTerminalRow
                  ? isReal
                    ? histTerminalRow.p10Real
                    : histTerminalRow.p10Nominal
                  : historical.p10EndingReal,
                currency
              )}{' '}
              · P90:{' '}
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

          {/* Card 4: Worst Case Balance */}
          <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors min-w-0">
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  <span className="sm:hidden">Worst Case</span>
                  <span className="hidden sm:inline">
                    Worst Case Balance ({isReal ? "Today's $" : 'Nominal'})
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic('histKpiWorst')}
                  aria-label="About Worst Case Balance"
                  title="About Worst Case Balance"
                  className="p-0.5 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
              <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                {historical.worstCohort ? (
                  <>
                    <span className="sm:hidden">{historical.worstCohort.startYear}</span>
                    <span className="hidden sm:inline">
                      {historical.worstCohort.startYear} cohort
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <button
              type="button"
              disabled={!historical.worstCohort}
              onClick={() =>
                historical.worstCohort && setSelectedCohortYear(historical.worstCohort.startYear)
              }
              className="w-full text-left space-y-0.5 sm:space-y-1 disabled:cursor-default cursor-pointer min-w-0"
            >
              <p
                className={`font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight truncate privacy-blur ${
                  historical.worstCohort && !historical.worstCohort.survived
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {historical.worstCohort
                  ? fmt(
                      isReal
                        ? historical.worstCohort.endingReal
                        : historical.worstCohort.endingNominal
                    )
                  : '—'}
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {historical.worstCohort ? (
                  !historical.worstCohort.survived && historical.worstCohort.depletionAge !== null ? (
                    <>
                      <span className="sm:hidden">
                        Depl. Age {historical.worstCohort.depletionAge}
                      </span>
                      <span className="hidden sm:inline">
                        Depleted Age {historical.worstCohort.depletionAge} (
                        {historical.worstCohort.depletionYear})
                        {historical.worstCohort.notableEventShort
                          ? ` · ${historical.worstCohort.notableEventShort}`
                          : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="sm:hidden">
                        Survived · {historical.worstCohort.first5YrRealCagrPct.toFixed(1)}%/yr
                      </span>
                      <span className="hidden sm:inline">
                        Survived · 1st 5yr {historical.worstCohort.first5YrRealCagrPct.toFixed(1)}
                        %/yr
                        {historical.worstCohort.notableEventShort
                          ? ` · ${historical.worstCohort.notableEventShort}`
                          : ''}
                      </span>
                    </>
                  )
                ) : (
                  'No cohorts evaluated'
                )}
              </p>
            </button>
          </div>
        </div>
      )}

      {/* Market Conditions & Trial Controls (Monte Carlo only; Asset Mix lives in Projection Parameters) */}
      {mode === 'montecarlo' && (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-3 py-2 sm:px-4 sm:py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-2.5 border-b border-slate-200 dark:border-slate-800">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <h2 className="font-display font-semibold text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                    Market Conditions &amp; Trials
                  </h2>
                  <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    E[r]: {monteCarlo.expectedNominalReturnPct.toFixed(1)}% nom /{' '}
                    {monteCarlo.expectedRealReturnPct.toFixed(1)}% real · σ:{' '}
                    {monteCarlo.estimatedPortfolioVolPct.toFixed(1)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowControls((v) => !v)}
                  className="sm:hidden min-h-[26px] px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  {showControls ? 'Hide' : 'Tune'}
                </button>
              </div>
              <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums leading-tight">
                <span className="sm:hidden">
                  E[r]: {monteCarlo.expectedNominalReturnPct.toFixed(1)}% nom /{' '}
                  {monteCarlo.expectedRealReturnPct.toFixed(1)}% real · σ:{' '}
                  {monteCarlo.estimatedPortfolioVolPct.toFixed(1)}% · Mix:{' '}
                  {effectiveWeights.equityPct.toFixed(0)}/{effectiveWeights.bondPct.toFixed(0)}/
                  {effectiveWeights.cashPct.toFixed(0)}
                </span>
                <span className="hidden sm:inline">
                  Mix from Life Horizon: {effectiveWeights.equityPct.toFixed(0)}% Equities ·{' '}
                  {effectiveWeights.bondPct.toFixed(0)}% Bonds ·{' '}
                  {effectiveWeights.cashPct.toFixed(0)}% Cash
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowControls((v) => !v)}
              className="hidden sm:inline-flex min-h-[30px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 items-center gap-1.5 cursor-pointer transition-colors shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showControls ? 'Hide Controls' : 'Tune Parameters'}
            </button>
          </div>

          {showControls && (
            <div className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-4 bg-slate-50/40 dark:bg-[#11161A]/60">
              {/* Expected Return & Volatility Sliders Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      <span className="sm:hidden">Equity Ret.</span>
                      <span className="hidden sm:inline">Equity Return</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                      {settings.equityMeanPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-5}
                    max={20}
                    step={0.1}
                    value={settings.equityMeanPct}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, equityMeanPct: Number(e.target.value) }),
                        'Adjust expected equity return'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-indigo-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>-5%</span>
                    <span>20%</span>
                  </div>
                </label>

                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      <span className="sm:hidden">Eq. Vol (σ)</span>
                      <span className="hidden sm:inline">Equity Vol (σ)</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                      {settings.equityStdDevPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    step={0.5}
                    value={settings.equityStdDevPct}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, equityStdDevPct: Math.max(0, Number(e.target.value)) }),
                        'Adjust equity volatility'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-indigo-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>0%</span>
                    <span>45%</span>
                  </div>
                </label>

                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      <span className="sm:hidden">Bond Ret.</span>
                      <span className="hidden sm:inline">Bond Return</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                      {settings.bondMeanPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-5}
                    max={15}
                    step={0.1}
                    value={settings.bondMeanPct}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, bondMeanPct: Number(e.target.value) }),
                        'Adjust expected bond return'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-teal-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>-5%</span>
                    <span>15%</span>
                  </div>
                </label>

                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      Bond Vol (σ)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                      {settings.bondStdDevPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={0.1}
                    value={settings.bondStdDevPct}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, bondStdDevPct: Math.max(0, Number(e.target.value)) }),
                        'Adjust bond volatility'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-teal-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>0%</span>
                    <span>30%</span>
                  </div>
                </label>

                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      <span className="sm:hidden">Cash Ret.</span>
                      <span className="hidden sm:inline">Cash Return</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                      {settings.cashMeanPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-2}
                    max={12}
                    step={0.1}
                    value={settings.cashMeanPct}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, cashMeanPct: Number(e.target.value) }),
                        'Adjust cash return'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-slate-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>-2%</span>
                    <span>12%</span>
                  </div>
                </label>

                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      <span className="sm:hidden">Infl. Vol (σ)</span>
                      <span className="hidden sm:inline">Inflation Vol (σ)</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                      {settings.inflationStdDevPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.1}
                    value={settings.inflationStdDevPct}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, inflationStdDevPct: Math.max(0, Number(e.target.value)) }),
                        'Adjust inflation volatility'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-amber-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>0%</span>
                    <span>10%</span>
                  </div>
                </label>

                <label className="space-y-0.5 sm:space-y-1 block bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      Eq–Bond Corr
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                      {settings.equityBondCorr >= 0 ? '+' : ''}
                      {settings.equityBondCorr.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.9}
                    max={0.9}
                    step={0.05}
                    value={settings.equityBondCorr}
                    onChange={(e) =>
                      updateSettings(
                        (p) => ({ ...p, equityBondCorr: Number(e.target.value) }),
                        'Adjust equity-bond correlation'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-indigo-600 cursor-pointer"
                  />
                  <div className="hidden sm:flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    <span>-0.9</span>
                    <span>+0.9</span>
                  </div>
                </label>

                <label className="space-y-1 sm:space-y-1.5 flex flex-col justify-between bg-white dark:bg-[#161D22] border border-slate-200/80 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2.5 min-w-0">
                  <span className="block text-[10.5px] sm:text-[11px] font-medium text-slate-700 dark:text-slate-300">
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

              {/* Regime Presets & Action Row */}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-1.5 overflow-x-auto thin-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 min-w-0">
                  <span className="inline-flex items-center gap-0.5 sm:gap-1 mr-0.5 sm:mr-1 shrink-0 whitespace-nowrap">
                    <span className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <span className="sm:hidden">Regime:</span>
                      <span className="hidden sm:inline">Market Regime:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveInfoTopic('marketRegime')}
                      aria-label="About Market Regime presets"
                      title="About Market Regime presets"
                      className="p-0.5 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </span>
                  {MODELING_REGIME_PRESETS.map((preset) => {
                    const isActive =
                      Math.abs(settings.equityMeanPct - preset.patch.equityMeanPct) < 0.05 &&
                      Math.abs(settings.equityStdDevPct - preset.patch.equityStdDevPct) < 0.1 &&
                      Math.abs(settings.bondMeanPct - preset.patch.bondMeanPct) < 0.05 &&
                      Math.abs(settings.bondStdDevPct - preset.patch.bondStdDevPct) < 0.1 &&
                      Math.abs(settings.cashMeanPct - preset.patch.cashMeanPct) < 0.05 &&
                      Math.abs(settings.inflationStdDevPct - preset.patch.inflationStdDevPct) < 0.05 &&
                      Math.abs(settings.equityBondCorr - preset.patch.equityBondCorr) < 0.03;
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
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[10.5px] sm:text-[11px] font-medium border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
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

                <div className="flex items-center justify-end gap-1.5 sm:gap-2 sm:ml-auto shrink-0">
                  <button
                    type="button"
                    onClick={handleRerunTrials}
                    className="min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    Re-run Trials
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    Reset
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 1: MONTE CARLO PERCENTILE BANDS */}
      {mode === 'montecarlo' && mcChart && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                    Monte Carlo Portfolio Percentile Fan ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveInfoTopic('fanChart')}
                    aria-label="About the Monte Carlo Percentile Fan chart"
                    title="About this chart"
                    className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums privacy-blur">
                  {activeMcHoverRow
                    ? `${activeMcHoverRow.year} (Age ${activeMcHoverRow.age}) · P10: ${fmt(
                        isReal ? activeMcHoverRow.p10Real : activeMcHoverRow.p10Nominal
                      )} · Median (P50): ${fmt(
                        isReal ? activeMcHoverRow.p50Real : activeMcHoverRow.p50Nominal
                      )} · P90: ${fmt(
                        isReal ? activeMcHoverRow.p90Real : activeMcHoverRow.p90Nominal
                      )} · Survival: ${
                        isEmptyPlan ? '-' : `${activeMcHoverRow.survivalPct.toFixed(1)}%`
                      }`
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
                className="w-full min-w-[560px] h-auto block select-none"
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
                      y={tick.y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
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
                      strokeWidth="0.85"
                    />
                  ))}

                {/* FI Target Line */}
                <path
                  d={mcChart.targetPath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />

                {/* Deterministic Baseline Overlay */}
                {mcChart.baselinePath && (
                  <path
                    d={mcChart.baselinePath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="1.35"
                    strokeDasharray="4 3"
                  />
                )}

                {/* Median P50 Trajectory */}
                <path
                  d={mcChart.medianPath}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth="1.75"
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
                      strokeWidth="1.25"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={
                        mcChart.fiMedianIdx > monteCarlo.yearlyPercentiles.length * 0.72
                          ? mcChart.xAt(mcChart.fiMedianIdx) - 5
                          : mcChart.xAt(mcChart.fiMedianIdx) + 5
                      }
                      y={mcChart.padT + 11}
                      textAnchor={
                        mcChart.fiMedianIdx > monteCarlo.yearlyPercentiles.length * 0.72
                          ? 'end'
                          : 'start'
                      }
                      className="fill-red-600 dark:fill-red-400 text-[10px] font-semibold"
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

          {/* Percentile Milestone Normal Curve Breakdown */}
          {retirementMilestoneRow && horizonMilestoneRow && (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Distribution Milestones ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveInfoTopic('milestoneCurve')}
                    aria-label="About the Distribution Milestones normal curve chart"
                    title="Explain the normal curve chart"
                    className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveInfoTopic('percentiles')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>About percentiles</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                {[
                  {
                    curveKey: 'mc-retirement' as NormalCurveKey,
                    infoTopic: 'milestoneTargetRetirement' as ModelingInfoTopic,
                    title: 'Target Retirement',
                    subtitle: `Age ${retirementMilestoneRow.age} · ${retirementMilestoneRow.year}`,
                    row: retirementMilestoneRow,
                  },
                  {
                    curveKey: 'mc-horizon' as NormalCurveKey,
                    infoTopic: 'milestoneHorizonAge' as ModelingInfoTopic,
                    title: 'Horizon Age',
                    subtitle: `Age ${horizonMilestoneRow.age} · ${horizonMilestoneRow.year}`,
                    row: horizonMilestoneRow,
                  },
                ].map((item) => {
                  const p10 = isReal ? item.row.p10Real : item.row.p10Nominal;
                  const p25 = isReal ? item.row.p25Real : item.row.p25Nominal;
                  const p50 = isReal ? item.row.p50Real : item.row.p50Nominal;
                  const p75 = isReal ? item.row.p75Real : item.row.p75Nominal;
                  const p90 = isReal ? item.row.p90Real : item.row.p90Nominal;
                  const inflationFactor = isReal
                    ? 1
                    : Math.pow(
                        1 + Math.max(0, effectiveAssumptions.inflationRatePct) / 100,
                        Math.max(0, item.row.yearIndex)
                      );
                  const fiTargetForMilestone =
                    deterministicProjection.fiTargetToday > 0
                      ? deterministicProjection.fiTargetToday * inflationFactor
                      : null;

                  const curve = buildMilestoneCurveData(
                    p10,
                    p25,
                    p50,
                    p75,
                    p90,
                    fiTargetForMilestone
                  );
                  const hoveredPoint =
                    curveHover?.key === item.curveKey
                      ? curve.evalAtRatio(curveHover.ratio)
                      : null;
                  const hoveredZone = hoveredPoint
                    ? hoveredPoint.val < curve.v10
                      ? 'Bottom 10%'
                      : hoveredPoint.val < curve.v25
                      ? 'P10–P25'
                      : hoveredPoint.val <= curve.v75
                      ? 'Middle 50%'
                      : hoveredPoint.val <= curve.v90
                      ? 'P75–P90'
                      : 'Top 10%'
                    : null;

                  const percentileCells = [
                    {
                      label: '10th Pct',
                      sub: 'Downside',
                      val: p10,
                      tone: 'text-rose-700 dark:text-rose-400',
                    },
                    {
                      label: '25th Pct',
                      sub: 'Below avg',
                      val: p25,
                      tone: 'text-slate-700 dark:text-slate-300',
                    },
                    {
                      label: 'Median (50th)',
                      sub: 'Typical',
                      val: p50,
                      tone: 'text-indigo-600 dark:text-indigo-400 font-bold',
                      highlight: true,
                    },
                    {
                      label: '75th Pct',
                      sub: 'Above avg',
                      val: p75,
                      tone: 'text-slate-700 dark:text-slate-300',
                    },
                    {
                      label: '90th Pct',
                      sub: 'Upside',
                      val: p90,
                      tone: 'text-emerald-700 dark:text-emerald-400',
                    },
                  ];

                  return (
                    <div key={item.title} className="p-4 space-y-3 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </h4>
                            <button
                              type="button"
                              onClick={() => setActiveInfoTopic(item.infoTopic)}
                              aria-label={`Explain the ${item.title} milestone`}
                              title={`Explain ${item.title}`}
                              className="p-0.5 rounded-md text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {item.subtitle}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Funded Odds
                          </p>
                          <p
                            className={`text-sm font-mono font-semibold tabular-nums ${
                              isEmptyPlan
                                ? 'text-slate-400 dark:text-slate-500'
                                : successToneClass(item.row.survivalPct)
                            }`}
                          >
                            {isEmptyPlan ? '-' : `${item.row.survivalPct.toFixed(1)}%`}
                          </p>
                        </div>
                      </div>

                      {/* Normal / Bell Curve SVG */}
                      <div className="bg-slate-50/70 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 space-y-1.5">
                        <svg
                          viewBox={`0 0 ${curve.width} ${curve.height}`}
                          className="w-full h-auto block select-none cursor-crosshair"
                          role="img"
                          aria-label={`${item.title} portfolio outcome distribution curve showing 10th to 90th percentile balances`}
                          onMouseMove={(e) =>
                            handleCurvePointer(item.curveKey, e.clientX, e.currentTarget, curve)
                          }
                          onMouseLeave={() =>
                            setCurveHover((prev) => (prev?.key === item.curveKey ? null : prev))
                          }
                          onClick={(e) =>
                            handleCurvePointer(item.curveKey, e.clientX, e.currentTarget, curve)
                          }
                          onTouchStart={(e) => {
                            const touch = e.touches[0];
                            if (touch) {
                              handleCurvePointer(
                                item.curveKey,
                                touch.clientX,
                                e.currentTarget,
                                curve
                              );
                            }
                          }}
                          onTouchMove={(e) => {
                            const touch = e.touches[0];
                            if (touch) {
                              handleCurvePointer(
                                item.curveKey,
                                touch.clientX,
                                e.currentTarget,
                                curve
                              );
                            }
                          }}
                        >
                          {/* Shaded density regions */}
                          {!curve.degenerate && (
                            <>
                              {curve.areaLeftTail && (
                                <path d={curve.areaLeftTail} fill="#f43f5e" fillOpacity="0.14" />
                              )}
                              {curve.areaOuterBand && (
                                <path d={curve.areaOuterBand} fill="#4f46e5" fillOpacity="0.14" />
                              )}
                              {curve.areaInnerBand && (
                                <path d={curve.areaInnerBand} fill="#4f46e5" fillOpacity="0.28" />
                              )}
                              {curve.areaRightTail && (
                                <path d={curve.areaRightTail} fill="#10b981" fillOpacity="0.16" />
                              )}
                            </>
                          )}

                          {/* Optional FI Target vertical dashed marker */}
                          {curve.fiTargetX !== null && (
                            <g>
                              <line
                                x1={curve.fiTargetX}
                                x2={curve.fiTargetX}
                                y1={curve.padT - 6}
                                y2={curve.baseY}
                                stroke="#10b981"
                                strokeWidth="1.25"
                                strokeDasharray="3 3"
                              />
                              <text
                                x={curve.fiTargetX}
                                y={curve.padT - 10}
                                textAnchor={
                                  curve.fiTargetX < curve.padL + 42
                                    ? 'start'
                                    : curve.fiTargetX > curve.width - curve.padR - 42
                                    ? 'end'
                                    : 'middle'
                                }
                                className="fill-emerald-600 dark:fill-emerald-400 text-[9.5px] font-semibold"
                              >
                                FI Target
                              </text>
                            </g>
                          )}

                          {/* Baseline axis */}
                          <line
                            x1={curve.padL}
                            x2={curve.width - curve.padR}
                            y1={curve.baseY}
                            y2={curve.baseY}
                            stroke="currentColor"
                            className="text-slate-300 dark:text-slate-700"
                            strokeWidth="1"
                          />

                          {/* Bell curve stroke */}
                          <path
                            d={curve.fullOutline}
                            fill="none"
                            stroke="#4f46e5"
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />

                          {/* Vertical percentile marker lines & dots */}
                          {curve.markers.map((m) => {
                            const isMedian = m.key === 'p50';
                            const isDownside = m.key === 'p10';
                            const isUpside = m.key === 'p90';
                            const color = isMedian
                              ? '#4f46e5'
                              : isDownside
                              ? '#e11d48'
                              : isUpside
                              ? '#059669'
                              : '#6366f1';
                            return (
                              <g key={m.key}>
                                <line
                                  x1={m.x}
                                  x2={m.x}
                                  y1={m.y}
                                  y2={curve.baseY}
                                  stroke={color}
                                  strokeWidth={isMedian ? 1.5 : 1}
                                  strokeDasharray={isMedian ? undefined : '2.5 2.5'}
                                  strokeOpacity={isMedian ? 0.95 : 0.7}
                                />
                                <circle
                                  cx={m.x}
                                  cy={m.y}
                                  r={isMedian ? 3 : 2.25}
                                  fill={color}
                                  stroke="white"
                                  strokeWidth="1.1"
                                />
                                {(isMedian || isDownside || isUpside) && (
                                  <text
                                    x={m.x}
                                    y={Math.max(15, m.y - 6)}
                                    textAnchor={
                                      m.x < curve.padL + 22
                                        ? 'start'
                                        : m.x > curve.width - curve.padR - 22
                                        ? 'end'
                                        : 'middle'
                                    }
                                    className={`text-[9.5px] font-mono font-semibold ${
                                      isMedian
                                        ? 'fill-indigo-600 dark:fill-indigo-400'
                                        : isDownside
                                        ? 'fill-rose-600 dark:fill-rose-400'
                                        : 'fill-emerald-600 dark:fill-emerald-400'
                                    }`}
                                  >
                                    {m.label}
                                  </text>
                                )}
                              </g>
                            );
                          })}

                          {/* X-axis compact balance ticks */}
                          {curve.xTicks.map((tick, idx) => (
                            <text
                              key={idx}
                              x={tick.x}
                              y={curve.height - 8}
                              textAnchor={
                                idx === 0
                                  ? 'start'
                                  : idx === curve.xTicks.length - 1
                                  ? 'end'
                                  : 'middle'
                              }
                              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums privacy-blur"
                            >
                              {formatCompactAxis(tick.val, currency)}
                            </text>
                          ))}

                          {/* Interactive Hover Crosshair & Value Pill */}
                          {hoveredPoint && (() => {
                            const approxLabel = `~P${Math.max(
                              1,
                              Math.min(99, Math.round(hoveredPoint.approxPct))
                            )}`;
                            const pillText = `${fmt(hoveredPoint.val)} · ${approxLabel}`;
                            const pillW = Math.max(82, pillText.length * 5.6 + 14);
                            const pillX = Math.max(
                              curve.padL,
                              Math.min(curve.width - curve.padR - pillW, hoveredPoint.x - pillW / 2)
                            );
                            return (
                              <g className="pointer-events-none">
                                <line
                                  x1={hoveredPoint.x}
                                  x2={hoveredPoint.x}
                                  y1={20}
                                  y2={curve.baseY}
                                  stroke="#4f46e5"
                                  strokeWidth="1.2"
                                  strokeOpacity="0.8"
                                />
                                <circle
                                  cx={hoveredPoint.x}
                                  cy={hoveredPoint.y}
                                  r="3.75"
                                  fill="#4f46e5"
                                  stroke="white"
                                  strokeWidth="1.35"
                                />
                                <rect
                                  x={pillX}
                                  y={2}
                                  width={pillW}
                                  height={17}
                                  rx={4}
                                  className="fill-slate-900 dark:fill-slate-100"
                                />
                                <text
                                  x={pillX + pillW / 2}
                                  y={13.5}
                                  textAnchor="middle"
                                  className="fill-white dark:fill-slate-900 text-[9.5px] font-mono font-semibold tabular-nums privacy-blur"
                                >
                                  {pillText}
                                </text>
                              </g>
                            );
                          })()}
                        </svg>

                        <div className="flex items-center justify-between gap-2 px-1 pt-1 border-t border-slate-200/70 dark:border-slate-800/80 text-[10.5px] font-mono tabular-nums min-h-[20px]">
                          {hoveredPoint ? (
                            <>
                              <span className="text-indigo-700 dark:text-indigo-300 font-semibold truncate privacy-blur">
                                {fmt(hoveredPoint.val)}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                ~{Math.round(hoveredPoint.approxPct)}th pct · {hoveredZone}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 font-sans">
                              Hover or tap along the curve to inspect balance
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Clean Percentile Value Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {percentileCells.map((cell) => (
                          <div
                            key={cell.label}
                            className={`px-2 py-1.5 rounded-lg border text-center min-w-0 ${
                              cell.highlight
                                ? 'col-span-2 sm:col-span-1 bg-indigo-50/70 dark:bg-indigo-950/35 border-indigo-200 dark:border-indigo-900/70'
                                : 'bg-slate-50/60 dark:bg-[#13191D]/60 border-slate-100 dark:border-slate-800/80'
                            }`}
                          >
                            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                              {cell.label}
                            </p>
                            <p
                              className={`text-[11px] font-mono tabular-nums font-semibold truncate privacy-blur mt-0.5 ${cell.tone}`}
                            >
                              {fmt(cell.val)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Compact Visual Legend */}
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

      {/* VIEW 2: HISTORICAL MARKET BACKTESTING */}
      {mode === 'backtesting' && histChart && (
        <div className="space-y-4">
          {/* Historical Cohort Chart Card */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                    Rolling Historical Market Cohorts ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveInfoTopic('histChart')}
                    aria-label="About Rolling Historical Market Cohorts chart"
                    title="About this chart"
                    className="p-1 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </div>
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
                className="w-full min-w-[560px] h-auto block select-none"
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
                      y={tick.y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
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
                    strokeWidth={line.survived ? 0.75 : 1}
                  />
                ))}

                {/* FI Target Line */}
                <path
                  d={histChart.targetPath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />

                {/* Historical 10th Percentile & Median */}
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

                {/* Highlighted / Selected Historical Cohort */}
                {histChart.selectedPath && (
                  <path
                    d={histChart.selectedPath}
                    fill="none"
                    stroke={activeSelectedCohort?.survived ? '#d97706' : '#e11d48'}
                    strokeWidth="2"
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
                        fill={activeSelectedCohort?.survived ? '#d97706' : '#e11d48'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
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

          {/* Historical Outcome Normal Distribution Curves */}
          {histRetirementMilestoneRow && histHorizonMilestoneRow && (
            <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                    Historical Outcome Distribution ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveInfoTopic('milestoneCurve')}
                    aria-label="About the Historical Outcome Distribution curve chart"
                    title="Explain the normal curve chart"
                    className="p-1 rounded-md text-slate-400 hover:text-teal-600 dark:text-slate-500 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveInfoTopic('percentiles')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>About percentiles</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                {[
                  {
                    curveKey: 'hist-retirement' as NormalCurveKey,
                    title: 'Target Retirement',
                    subtitle: `Age ${histRetirementMilestoneRow.age} · ${histRetirementMilestoneRow.year}`,
                    row: histRetirementMilestoneRow,
                    selectedVal: activeSelectedCohort
                      ? isReal
                        ? activeSelectedCohort.realPath[histRetirementMilestoneRow.yearIndex] ?? null
                        : activeSelectedCohort.nominalPath[histRetirementMilestoneRow.yearIndex] ?? null
                      : null,
                  },
                  {
                    curveKey: 'hist-horizon' as NormalCurveKey,
                    title: 'Horizon Age',
                    subtitle: `Age ${histHorizonMilestoneRow.age} · ${histHorizonMilestoneRow.year}`,
                    row: histHorizonMilestoneRow,
                    selectedVal: activeSelectedCohort
                      ? isReal
                        ? activeSelectedCohort.endingReal
                        : activeSelectedCohort.endingNominal
                      : null,
                  },
                ].map((item) => {
                  const p10 = isReal ? item.row.p10Real : item.row.p10Nominal;
                  const p25 = isReal ? item.row.p25Real : item.row.p25Nominal;
                  const p50 = isReal ? item.row.p50Real : item.row.p50Nominal;
                  const p75 = isReal ? item.row.p75Real : item.row.p75Nominal;
                  const p90 = isReal ? item.row.p90Real : item.row.p90Nominal;
                  const inflationFactor = isReal
                    ? 1
                    : Math.pow(
                        1 + Math.max(0, effectiveAssumptions.inflationRatePct) / 100,
                        Math.max(0, item.row.yearIndex)
                      );
                  const fiTargetForMilestone =
                    deterministicProjection.fiTargetToday > 0
                      ? deterministicProjection.fiTargetToday * inflationFactor
                      : null;

                  const curve = buildMilestoneCurveData(
                    p10,
                    p25,
                    p50,
                    p75,
                    p90,
                    fiTargetForMilestone,
                    item.selectedVal
                  );
                  const hoveredPoint =
                    curveHover?.key === item.curveKey
                      ? curve.evalAtRatio(curveHover.ratio)
                      : null;
                  const hoveredZone = hoveredPoint
                    ? hoveredPoint.val < curve.v10
                      ? 'Bottom 10%'
                      : hoveredPoint.val < curve.v25
                      ? 'P10–P25'
                      : hoveredPoint.val <= curve.v75
                      ? 'Middle 50%'
                      : hoveredPoint.val <= curve.v90
                      ? 'P75–P90'
                      : 'Top 10%'
                    : null;

                  const percentileCells = [
                    {
                      label: '10th Pct',
                      val: p10,
                      tone: 'text-rose-700 dark:text-rose-400',
                    },
                    {
                      label: '25th Pct',
                      val: p25,
                      tone: 'text-slate-700 dark:text-slate-300',
                    },
                    {
                      label: 'Median (50th)',
                      val: p50,
                      tone: 'text-teal-700 dark:text-teal-400 font-bold',
                      highlight: true,
                    },
                    {
                      label: '75th Pct',
                      val: p75,
                      tone: 'text-slate-700 dark:text-slate-300',
                    },
                    {
                      label: '90th Pct',
                      val: p90,
                      tone: 'text-emerald-700 dark:text-emerald-400',
                    },
                  ];

                  return (
                    <div key={item.title} className="p-4 space-y-3 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {item.subtitle}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Funded Odds
                          </p>
                          <p
                            className={`text-sm font-mono font-semibold tabular-nums ${
                              isEmptyPlan
                                ? 'text-slate-400 dark:text-slate-500'
                                : successToneClass(item.row.survivalPct)
                            }`}
                          >
                            {isEmptyPlan ? '-' : `${item.row.survivalPct.toFixed(1)}%`}
                          </p>
                        </div>
                      </div>

                      <div className="bg-slate-50/70 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 space-y-1.5">
                        <svg
                          viewBox={`0 0 ${curve.width} ${curve.height}`}
                          className="w-full h-auto block select-none cursor-crosshair"
                          role="img"
                          aria-label={`${item.title} historical backtest distribution curve showing 10th to 90th percentile balances`}
                          onMouseMove={(e) =>
                            handleCurvePointer(item.curveKey, e.clientX, e.currentTarget, curve)
                          }
                          onMouseLeave={() =>
                            setCurveHover((prev) => (prev?.key === item.curveKey ? null : prev))
                          }
                          onClick={(e) =>
                            handleCurvePointer(item.curveKey, e.clientX, e.currentTarget, curve)
                          }
                          onTouchStart={(e) => {
                            const touch = e.touches[0];
                            if (touch) {
                              handleCurvePointer(
                                item.curveKey,
                                touch.clientX,
                                e.currentTarget,
                                curve
                              );
                            }
                          }}
                          onTouchMove={(e) => {
                            const touch = e.touches[0];
                            if (touch) {
                              handleCurvePointer(
                                item.curveKey,
                                touch.clientX,
                                e.currentTarget,
                                curve
                              );
                            }
                          }}
                        >
                          {!curve.degenerate && (
                            <>
                              {curve.areaLeftTail && (
                                <path d={curve.areaLeftTail} fill="#f43f5e" fillOpacity="0.14" />
                              )}
                              {curve.areaOuterBand && (
                                <path d={curve.areaOuterBand} fill="#0f766e" fillOpacity="0.14" />
                              )}
                              {curve.areaInnerBand && (
                                <path d={curve.areaInnerBand} fill="#0f766e" fillOpacity="0.28" />
                              )}
                              {curve.areaRightTail && (
                                <path d={curve.areaRightTail} fill="#10b981" fillOpacity="0.16" />
                              )}
                            </>
                          )}

                          {curve.fiTargetX !== null && (
                            <g>
                              <line
                                x1={curve.fiTargetX}
                                x2={curve.fiTargetX}
                                y1={curve.padT - 6}
                                y2={curve.baseY}
                                stroke="#10b981"
                                strokeWidth="1.25"
                                strokeDasharray="3 3"
                              />
                              <text
                                x={curve.fiTargetX}
                                y={curve.padT - 10}
                                textAnchor={
                                  curve.fiTargetX < curve.padL + 42
                                    ? 'start'
                                    : curve.fiTargetX > curve.width - curve.padR - 42
                                    ? 'end'
                                    : 'middle'
                                }
                                className="fill-emerald-600 dark:fill-emerald-400 text-[9.5px] font-semibold"
                              >
                                FI Target
                              </text>
                            </g>
                          )}

                          <line
                            x1={curve.padL}
                            x2={curve.width - curve.padR}
                            y1={curve.baseY}
                            y2={curve.baseY}
                            stroke="currentColor"
                            className="text-slate-300 dark:text-slate-700"
                            strokeWidth="1"
                          />

                          <path
                            d={curve.fullOutline}
                            fill="none"
                            stroke="#0f766e"
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />

                          {curve.markers.map((m) => {
                            const isMedian = m.key === 'p50';
                            const isDownside = m.key === 'p10';
                            const isUpside = m.key === 'p90';
                            const color = isMedian
                              ? '#0f766e'
                              : isDownside
                              ? '#e11d48'
                              : isUpside
                              ? '#059669'
                              : '#14b8a6';
                            return (
                              <g key={m.key}>
                                <line
                                  x1={m.x}
                                  x2={m.x}
                                  y1={m.y}
                                  y2={curve.baseY}
                                  stroke={color}
                                  strokeWidth={isMedian ? 1.5 : 1}
                                  strokeDasharray={isMedian ? undefined : '2.5 2.5'}
                                  strokeOpacity={isMedian ? 0.95 : 0.7}
                                />
                                <circle
                                  cx={m.x}
                                  cy={m.y}
                                  r={isMedian ? 3 : 2.25}
                                  fill={color}
                                  stroke="white"
                                  strokeWidth="1.1"
                                />
                                {(isMedian || isDownside || isUpside) && (
                                  <text
                                    x={m.x}
                                    y={Math.max(15, m.y - 6)}
                                    textAnchor={
                                      m.x < curve.padL + 22
                                        ? 'start'
                                        : m.x > curve.width - curve.padR - 22
                                        ? 'end'
                                        : 'middle'
                                    }
                                    className={`text-[9.5px] font-mono font-semibold ${
                                      isMedian
                                        ? 'fill-teal-700 dark:fill-teal-400'
                                        : isDownside
                                        ? 'fill-rose-600 dark:fill-rose-400'
                                        : 'fill-emerald-600 dark:fill-emerald-400'
                                    }`}
                                  >
                                    {m.label}
                                  </text>
                                )}
                              </g>
                            );
                          })}

                          {/* Selected Cohort Marker */}
                          {activeSelectedCohort &&
                            curve.highlightX !== null &&
                            curve.highlightY !== null && (
                              <g>
                                <line
                                  x1={curve.highlightX}
                                  x2={curve.highlightX}
                                  y1={curve.padT - 2}
                                  y2={curve.baseY}
                                  stroke={activeSelectedCohort.survived ? '#d97706' : '#e11d48'}
                                  strokeWidth="1.25"
                                />
                                <circle
                                  cx={curve.highlightX}
                                  cy={curve.highlightY}
                                  r="3.5"
                                  fill={activeSelectedCohort.survived ? '#d97706' : '#e11d48'}
                                  stroke="white"
                                  strokeWidth="1.25"
                                />
                              </g>
                            )}

                          {curve.xTicks.map((tick, idx) => (
                            <text
                              key={idx}
                              x={tick.x}
                              y={curve.height - 8}
                              textAnchor={
                                idx === 0
                                  ? 'start'
                                  : idx === curve.xTicks.length - 1
                                  ? 'end'
                                  : 'middle'
                              }
                              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums privacy-blur"
                            >
                              {formatCompactAxis(tick.val, currency)}
                            </text>
                          ))}

                          {/* Interactive Hover Crosshair & Value Pill */}
                          {hoveredPoint && (() => {
                            const approxLabel = `~P${Math.max(
                              1,
                              Math.min(99, Math.round(hoveredPoint.approxPct))
                            )}`;
                            const pillText = `${fmt(hoveredPoint.val)} · ${approxLabel}`;
                            const pillW = Math.max(82, pillText.length * 5.6 + 14);
                            const pillX = Math.max(
                              curve.padL,
                              Math.min(curve.width - curve.padR - pillW, hoveredPoint.x - pillW / 2)
                            );
                            return (
                              <g className="pointer-events-none">
                                <line
                                  x1={hoveredPoint.x}
                                  x2={hoveredPoint.x}
                                  y1={20}
                                  y2={curve.baseY}
                                  stroke="#0f766e"
                                  strokeWidth="1.2"
                                  strokeOpacity="0.8"
                                />
                                <circle
                                  cx={hoveredPoint.x}
                                  cy={hoveredPoint.y}
                                  r="3.75"
                                  fill="#0f766e"
                                  stroke="white"
                                  strokeWidth="1.35"
                                />
                                <rect
                                  x={pillX}
                                  y={2}
                                  width={pillW}
                                  height={17}
                                  rx={4}
                                  className="fill-slate-900 dark:fill-slate-100"
                                />
                                <text
                                  x={pillX + pillW / 2}
                                  y={13.5}
                                  textAnchor="middle"
                                  className="fill-white dark:fill-slate-900 text-[9.5px] font-mono font-semibold tabular-nums privacy-blur"
                                >
                                  {pillText}
                                </text>
                              </g>
                            );
                          })()}
                        </svg>

                        <div className="flex items-center justify-between gap-2 px-1 pt-1 border-t border-slate-200/70 dark:border-slate-800/80 text-[10.5px] font-mono tabular-nums min-h-[20px]">
                          {hoveredPoint ? (
                            <>
                              <span className="text-teal-700 dark:text-teal-300 font-semibold truncate privacy-blur">
                                {fmt(hoveredPoint.val)}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                ~{Math.round(hoveredPoint.approxPct)}th pct · {hoveredZone}
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 font-sans">
                              Hover or tap along the curve to inspect balance
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {percentileCells.map((cell) => (
                          <div
                            key={cell.label}
                            className={`px-2 py-1.5 rounded-lg border text-center min-w-0 ${
                              cell.highlight
                                ? 'col-span-2 sm:col-span-1 bg-teal-50/70 dark:bg-teal-950/35 border-teal-200 dark:border-teal-900/70'
                                : 'bg-slate-50/60 dark:bg-[#13191D]/60 border-slate-100 dark:border-slate-800/80'
                            }`}
                          >
                            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                              {cell.label}
                            </p>
                            <p
                              className={`text-[11px] font-mono tabular-nums font-semibold truncate privacy-blur mt-0.5 ${cell.tone}`}
                            >
                              {fmt(cell.val)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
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
                        activeSelectedCohort.survived ? 'bg-amber-600' : 'bg-rose-600'
                      }`}
                    />
                    <span>Selected: {activeSelectedCohort.startYear} cohort</span>
                  </span>
                )}
              </div>
            </div>
          )}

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
                        Start / Period {cohortSortField === 'startYear' ? (cohortSortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th className="text-right font-medium px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCohortSort('first5')}
                        className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        1st 5-Yr Real {cohortSortField === 'first5' ? (cohortSortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th className="text-left font-medium px-3 py-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCohortSort('fiYear')}
                        className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        Years to FI {cohortSortField === 'fiYear' ? (cohortSortAsc ? '↑' : '↓') : ''}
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
                    const yearsToFi = c.fiYear !== null ? Math.max(0, c.fiYear - baseYear) : null;
                    const fiPrimaryAge =
                      yearsToFi !== null
                        ? c.fiAge ?? householdPartners.primaryAgeNow + yearsToFi
                        : null;
                    const fiSpouseAge =
                      yearsToFi !== null && householdPartners.spouseAgeNow !== null
                        ? householdPartners.spouseAgeNow + yearsToFi
                        : null;

                    const fiToneClass =
                      yearsToFi === null
                        ? 'text-slate-400 dark:text-slate-500'
                        : yearsToFi <= householdPartners.targetYearsToRetire
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : yearsToFi <= householdPartners.targetYearsToRetire + 5
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400';

                    const partnerAgeSummary =
                      c.fiYear !== null && fiPrimaryAge !== null
                        ? fiSpouseAge !== null && householdPartners.spouseShort
                          ? `${c.fiYear} · ${householdPartners.primaryShort} ${fiPrimaryAge}, ${householdPartners.spouseShort} ${fiSpouseAge}`
                          : `${c.fiYear} · Age ${fiPrimaryAge}`
                        : null;

                    const partnerAgeTitle =
                      c.fiYear !== null && fiPrimaryAge !== null
                        ? fiSpouseAge !== null && householdPartners.spouseFull
                          ? `FI reached in ${c.fiYear}: ${householdPartners.primaryFull} age ${fiPrimaryAge}, ${householdPartners.spouseFull} age ${fiSpouseAge}`
                          : `FI reached in ${c.fiYear}: ${householdPartners.primaryFull} age ${fiPrimaryAge}`
                        : 'FI target not reached before Horizon Age';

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
                        <td className="px-4 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            <span>{c.startYear}</span>
                            {c.notableEventShort && (
                              <span className="text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                · {c.notableEventLabel}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {c.isWrapped ? 'Wrapped (2024→1928)' : `${c.startYear}–${c.endCalendarYear}`}
                          </div>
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
                        <td className="px-3 py-2 whitespace-nowrap" title={partnerAgeTitle}>
                          {yearsToFi !== null ? (
                            <div>
                              <div className={`font-mono tabular-nums font-semibold ${fiToneClass}`}>
                                {yearsToFi === 0
                                  ? 'Now (0 yrs)'
                                  : `${yearsToFi} ${yearsToFi === 1 ? 'yr' : 'yrs'}`}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {partnerAgeSummary}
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
                            <span className="text-slate-400 dark:text-slate-500 font-mono">-</span>
                          ) : c.survived ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                              <span aria-hidden="true">✅</span>
                              <span>Funded to {historical.horizonAge}</span>
                            </span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400 font-medium inline-flex items-center gap-1">
                              <span aria-hidden="true">❌</span>
                              <span>Depleted Age {c.depletionAge}</span>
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
                      Your portfolio&apos;s Equities, Bonds, and Cash weights ({effectiveWeights.equityPct.toFixed(0)}% /{' '}
                      {effectiveWeights.bondPct.toFixed(0)}% / {effectiveWeights.cashPct.toFixed(0)}%) set the blended expected return and volatility. Asset shocks preserve cross-asset behavior: equities carry the largest volatility, bonds cushion downturns with partial correlation, and inflation shocks lightly pressure real bond yields.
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
                      cohort ({historical.totalCohorts} cohorts total). Each cohort applies actual year-by-year S&amp;P 500 equity total returns, US Treasury bond returns, 3-month T-bill cash yields, and CPI-U inflation in exact chronological order weighted by your Equities / Bonds / Cash split ({effectiveWeights.equityPct.toFixed(0)}% / {effectiveWeights.bondPct.toFixed(0)}% / {effectiveWeights.cashPct.toFixed(0)}%).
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
      {/* Contextual Chart & Percentile Info Popover */}
      {activeInfoTopic && (() => {
        const topics: Record<
          ModelingInfoTopic,
          { title: string; subtitle: string; items: Array<{ heading: string; body: string }> }
        > = {
          marketRegime: {
            title: 'Market Regime Presets',
            subtitle: 'How return, volatility, and correlation assumptions shape Monte Carlo trials',
            items: [
              {
                heading: 'What a market regime controls',
                body: 'Each preset fills expected annual nominal returns (Equities, Bonds, Cash), annual volatility (σ%), inflation swings, and equity–bond correlation in one click while keeping your asset mix and trial count unchanged.',
              },
              {
                heading: 'Pessimistic, Moderate & Optimistic',
                body: 'Pessimistic (5.5% eq / 21% vol, 3.0% bond) stress-tests sluggish growth, deeper drawdowns, and higher inflation swings. Moderate (7.5% eq / 16% vol, 4.0% bond) reflects balanced forward expectations. Optimistic (10.0% eq / 14.5% vol, 5.0% bond) models strong market tailwinds with calmer volatility.',
              },
              {
                heading: 'Historical & stress benchmarks',
                body: 'Long-Term Average mirrors 20th-century nominal averages (8.5% eq / 4.2% bond), Moderated Forward pairs slightly lower equity returns with steadier bonds (7.2% / 4.5%), and High-Vol Stress models stagflation-style turbulence (6.5% / 3.5% with 2.5% inflation swings). You can fine-tune any field above after selecting a preset.',
              },
            ],
          },
          fanChart: {
            title: 'Monte Carlo Percentile Fan Chart',
            subtitle: `How to read the ${monteCarlo.trialCount.toLocaleString()} simulated paths`,
            items: [
              {
                heading: 'Shaded outcome cones',
                body: 'The dark inner band (P25–P75) holds the middle 50% of simulated outcomes. The lighter outer band (P10–P90) captures 80% of all trials—leaving only the worst 10% below and best 10% above.',
              },
              {
                heading: 'Median line & sample trials',
                body: 'The bold line tracks the median (50th percentile) portfolio each year. Toggle "Show sample trial paths" to see individual bumpy market sequences instead of smooth averages.',
              },
              {
                heading: 'FI Target & survival odds',
                body: 'The dashed green line marks your FI target. Hover or tap any year along the chart to inspect exact P10, P50, and P90 balances plus the percentage of trials still above $0.',
              },
            ],
          },
          milestoneCurve: {
            title: 'Distribution Milestone Curves',
            subtitle: 'Visualizing the range of possible balances at key ages',
            items: [
              {
                heading: 'What the bell shape shows',
                body: 'Each curve turns the simulated outcomes at Target Retirement and Horizon Age into a probability shape. Taller regions near the center represent the most likely balances, while lower tails show rarer downside or upside outcomes.',
              },
              {
                heading: 'Why it can look skewed',
                body: 'Compound returns naturally stretch upside tails further to the right while portfolio balances cannot drop below $0. The curve is anchored directly to your real P10, P25, P50, P75, and P90 values so its shape reflects that asymmetry.',
              },
              {
                heading: 'Reading the shaded bands',
                body: 'The dark center covers P25–P75 (middle 50%), the lighter band spans P10–P90 (80% of outcomes), rose marks the bottom 10% tail, and green marks the top 10% tail. Hover or tap anywhere along a curve to inspect the exact dollar balance and approximate percentile.',
              },
            ],
          },
          milestoneTargetRetirement: {
            title: 'Target Retirement Milestone',
            subtitle: retirementMilestoneRow
              ? `Age ${retirementMilestoneRow.age} (${retirementMilestoneRow.year}) · Transition from accumulation to drawdown`
              : 'Transition from accumulation to retirement drawdown',
            items: [
              {
                heading: 'What this milestone measures',
                body: retirementMilestoneRow
                  ? `Snapshots your projected portfolio across all ${monteCarlo.trialCount.toLocaleString()} trials in ${retirementMilestoneRow.year} (Age ${retirementMilestoneRow.age}), right as you reach your target retirement age after pre-retirement savings, investment growth, and early cashflows.`
                  : 'Snapshots your projected portfolio in the year you reach your target retirement age.',
              },
              {
                heading: 'Why it matters (sequence-of-returns risk)',
                body: retirementMilestoneRow
                  ? `Your balance entering retirement determines how well your plan can absorb early market downturns once regular withdrawals begin. Your median entering balance is ${fmt(
                      isReal ? retirementMilestoneRow.p50Real : retirementMilestoneRow.p50Nominal
                    )} (with a 10th-percentile downside of ${fmt(
                      isReal ? retirementMilestoneRow.p10Real : retirementMilestoneRow.p10Nominal
                    )}).`
                  : 'Your balance entering retirement determines how well your plan absorbs early market downturns once withdrawals start.',
              },
              {
                heading: 'Funded Odds at Target Retirement',
                body: retirementMilestoneRow
                  ? `${retirementMilestoneRow.survivalPct.toFixed(1)}% of simulated trials kept a positive balance through Age ${retirementMilestoneRow.age}. Any shortfall before this age reflects pre-retirement spending or lumpy expenses exceeding savings.`
                  : 'Percentage of simulated trials that still hold a positive balance when reaching target retirement age.',
              },
            ],
          },
          milestoneHorizonAge: {
            title: 'Horizon Age Milestone',
            subtitle: horizonMilestoneRow
              ? `Age ${horizonMilestoneRow.age} (${horizonMilestoneRow.year}) · End-of-plan legacy & longevity check`
              : 'End-of-plan portfolio longevity check',
            items: [
              {
                heading: 'What this milestone measures',
                body: horizonMilestoneRow
                  ? `Shows the spread of ending balances in ${horizonMilestoneRow.year} (Age ${horizonMilestoneRow.age}), the final year of your Life Horizon plan after funding all retirement living expenses, infrequent costs, and pension/income offsets.`
                  : 'Shows the spread of ending balances in the final year of your Life Horizon plan.',
              },
              {
                heading: 'Interpreting the ending range',
                body: horizonMilestoneRow
                  ? `Multi-decade compounding creates a wide spread between tough markets (10th Pct: ${fmt(
                      isReal ? horizonMilestoneRow.p10Real : horizonMilestoneRow.p10Nominal
                    )}), typical markets (Median: ${fmt(
                      isReal ? horizonMilestoneRow.p50Real : horizonMilestoneRow.p50Nominal
                    )}), and strong markets (90th Pct: ${fmt(
                      isReal ? horizonMilestoneRow.p90Real : horizonMilestoneRow.p90Nominal
                    )}).`
                  : 'Shows how multi-decade compounding widens the range between downside, median, and upside ending wealth.',
              },
              {
                heading: 'Funded Odds at Horizon Age',
                body: horizonMilestoneRow
                  ? `${horizonMilestoneRow.survivalPct.toFixed(1)}% of trials finished Age ${horizonMilestoneRow.age} above $0—matching your overall Monte Carlo success rate. Anything above $0 here means your portfolio never depleted during your lifetime horizon.`
                  : 'Percentage of simulated trials that stayed above $0 through your full horizon age.',
              },
            ],
          },
          percentiles: {
            title: 'Milestone Distribution Percentiles',
            subtitle: 'What P10, P25, P50, P75, and P90 mean for your plan',
            items: [
              {
                heading: '10th Pct (Downside)',
                body: '90% of simulated outcomes ended higher than this value, and only 10% ended lower. Think of it as a stressful market sequence.',
              },
              {
                heading: '25th Pct & 75th Pct',
                body: 'Together they frame the middle half of outcomes—25% finished below P25, 50% finished between P25 and P75, and 25% finished above P75.',
              },
              {
                heading: 'Median (50th Pct)',
                body: 'The exact midpoint: half of all simulations finished above this balance and half finished below. Unlike a simple average, the median is not skewed by extreme outlier booms.',
              },
              {
                heading: '90th Pct (Upside)',
                body: 'Only 10% of simulated outcomes finished higher than this balance—representing unusually favorable multi-decade market returns.',
              },
            ],
          },
          histKpiSuccess: {
            title: 'Historical Success Rate',
            subtitle: `Share of historical market eras funded through Age ${historical.horizonAge}`,
            items: [
              {
                heading: 'What it measures',
                body: `Replays your plan starting in ${historical.totalCohorts} historical market years from 1928–2024. The percentage shows how many of those eras kept your portfolio above $0 through your Horizon Age (${historical.survivedCount}/${historical.totalCohorts} survived).`,
              },
              {
                heading: 'Comparing to your SWR baseline',
                body: `The subtitle shows whether your steady-return baseline at ${effectiveAssumptions.safeWithdrawalRatePct}% SWR remains funded over the same horizon, so you can quickly compare steady expectations against real market history.`,
              },
            ],
          },
          histKpiFiYear: {
            title: 'Historical FI Year Range (P10–P90)',
            subtitle: 'When your portfolio reached Financial Independence across history',
            items: [
              {
                heading: 'Range across historical starts',
                body: `Shows the 10th to 90th percentile calendar year (and ages) when cohorts crossed your FI Target (${fmt(deterministicProjection.fiTargetToday)}). Early years reflect strong bull markets; later years reflect early downturns or high inflation.`,
              },
              {
                heading: 'Why cohorts differ',
                body: 'Even with identical savings and spending, the sequence of early market returns shifts when your portfolio first crosses the FI threshold.',
              },
            ],
          },
          histKpiMedian: {
            title: 'Median Terminal Balance',
            subtitle: `Middle historical outcome at Horizon Age ${historical.horizonAge}`,
            items: [
              {
                heading: 'Half above, half below',
                body: 'The median (50th percentile) is the middle ending balance across all tested historical start years—avoiding distortion from extreme historical boom decades.',
              },
              {
                heading: 'P10 and P90 range',
                body: 'P10 highlights a tough historical outcome (only 10% ended lower), while P90 highlights a strong historical outcome (only 10% ended higher).',
              },
            ],
          },
          histKpiWorst: {
            title: 'Worst Case Balance',
            subtitle: 'Lowest ending outcome across all tested historical eras',
            items: [
              {
                heading: 'Stress-test floor',
                body: historical.worstCohort
                  ? `Highlights the ${historical.worstCohort.startYear} cohort—the single hardest historical sequence for your plan.${
                      !historical.worstCohort.survived && historical.worstCohort.depletionAge !== null
                        ? ` In that era, the portfolio depleted at Age ${historical.worstCohort.depletionAge}.`
                        : ' Even in that toughest historical era, your plan remained funded.'
                    }`
                  : 'Highlights the single toughest historical sequence tested for your plan.',
              },
              {
                heading: 'Interactive highlight',
                body: 'Click the balance on this card to jump straight to that worst-case cohort on both the fan chart and distribution curves.',
              },
            ],
          },
          histChart: {
            title: 'Rolling Historical Market Cohorts',
            subtitle: `How to read the ${historical.totalCohorts} historical market paths`,
            items: [
              {
                heading: 'Historical percentile bands',
                body: 'Each vertical slice shows the spread of portfolio balances across real historical start years (1928–2024). The darker band covers P25–P75 (middle 50%), the lighter band covers P10–P90 (80%), and the solid teal line marks the median.',
              },
              {
                heading: 'Highlighting a specific era',
                body: 'Use the crisis buttons above the chart (like 1929, 1966, or 2008) or click any row in the cohorts table below to trace that exact historical path against the overall envelope.',
              },
              {
                heading: 'Include recent cohorts (wrap)',
                body: 'When checked, recent start years (such as 2000 or 2010) continue past 2024 by wrapping back into 1928 so they still run for your full horizon span. Uncheck it to inspect only uninterrupted sequential periods.',
              },
            ],
          },
        };
        const content = topics[activeInfoTopic];

        return (
          <div
            className={MODAL_BACKDROP}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modeling-info-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveInfoTopic(null);
            }}
          >
            <div className={`${MODAL_PANEL_BASE} max-w-lg`}>
              <div className={MODAL_HEADER}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={MODAL_ICON_BLUE}>
                    <Info className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 id="modeling-info-modal-title" className={MODAL_TITLE}>
                      {content.title}
                    </h3>
                    <p className={MODAL_SUBTITLE}>{content.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic(null)}
                  aria-label="Close explanation"
                  className={MODAL_CLOSE_BTN}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className={`${MODAL_BODY} space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
                {content.items.map((item) => (
                  <div
                    key={item.heading}
                    className="bg-slate-50/70 dark:bg-[#13191D] border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 space-y-1"
                  >
                    <h4 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                      {item.heading}
                    </h4>
                    <p>{item.body}</p>
                  </div>
                ))}
              </div>

              <div className={MODAL_FOOTER}>
                <span />
                <button
                  type="button"
                  onClick={() => setActiveInfoTopic(null)}
                  className={MODAL_PRIMARY_BTN}
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
