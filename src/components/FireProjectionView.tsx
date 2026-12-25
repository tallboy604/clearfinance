import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  Edit3,
  Flame,
  HelpCircle,
  History,
  Hourglass,
  Minus,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Table2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  FireAssumptions,
  FireDocument,
  FireIncomeWorksheet,
  FireLifeEvent,
  FireModelingSettings,
  FireYearOverride,
} from '../types/fire';
import { formatCompactAxis, niceCeiling } from '../utils/chartHelpers';
import { formatCurrency } from '../utils/defaults';
import { calculateAgeFromBirthYear } from '../utils/fireIncomeWorksheet';
import {
  computeTrinitySummary,
  DEFAULT_FIRE_MODELING_SETTINGS,
  derivePortfolioAssetMix,
  resolveEffectiveWeights,
  runHistoricalBacktest,
  runMonteCarloSimulation,
} from '../utils/fireModeling';
import {
  buildProjectionYearBreakdown,
  computeFireProjection,
  computeIncomeByPersonForHorizon,
  FireProjectionRow,
  resolveProjectionInputs,
} from '../utils/fireProjection';
import { downloadCsvRows } from '../utils/tabularExport';
import { FirePageTodoTarget } from '../utils/fireChecklist';
import {
  FireIncomeSubTab,
  FirePeopleAccountsSubTab,
  FireProjectionSubTab,
} from '../utils/urlRouting';
import { FiCelebration } from './FiCelebration';
import {
  FireProjectionDrillDownSheet,
  ProjectionDrillDownMetric,
} from './FireProjectionDrillDownSheet';
import { FireModelingTab } from './FireModelingTab';
import { FireWorldAssumptionsSection } from './FireWorldAssumptionsSection';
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
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { TodoBadge } from './TodoMarker';

const PROJECTION_TABS: ReadonlyArray<SubpageTabItem<FireProjectionSubTab>> = [
  { id: 'overview', label: 'Overview', icon: TrendingUp },
  { id: 'basic', label: 'Basic', icon: Table2 },
  { id: 'montecarlo', label: 'Monte Carlo', icon: Activity },
  { id: 'backtesting', label: 'Back Testing', shortLabel: 'Backtest', icon: History },
];

interface FireProjectionViewProps {
  fireDoc: FireDocument;
  portfolioBalance: number;
  portfolioAssetCount: number;
  portfolioAsOfDate: string;
  cashflowAnnualSummary: {
    year: number;
    expenses: number;
    income: number;
    txCount: number;
  } | null;
  onUpdateAssumptions: (updater: (prev: FireAssumptions) => FireAssumptions, label?: string) => void;
  onUpdateModelingSettings?: (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label?: string
  ) => void;
  onUpdateIncomeWorksheet?: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string
  ) => void;
  onUpdateLifeEvents: (events: FireLifeEvent[], label?: string) => void;
  onUpdateYearOverride: (year: number, override: FireYearOverride | null) => void;
  onLoadSamplePortfolio: () => void;
  onGoToPortfolio: (subTab?: 'overview' | 'assets' | 'valuations') => void;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
  onGoToExpenses?: () => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  checklistProgress?: { completed: number; total: number; isCoreComplete: boolean };
  onOpenChecklist?: () => void;
  onDismissChecklistBanner?: () => void;
  todoTargets?: FirePageTodoTarget[];
  onNavigateTodoTarget?: (target: FirePageTodoTarget) => void;
  subTab?: FireProjectionSubTab;
  onSelectSubTab?: (tab: FireProjectionSubTab) => void;
}

export function FireProjectionView({
  fireDoc,
  portfolioBalance,
  portfolioAssetCount,
  portfolioAsOfDate,
  cashflowAnnualSummary,
  onUpdateAssumptions,
  onUpdateModelingSettings,
  onUpdateIncomeWorksheet,
  onUpdateYearOverride,
  onLoadSamplePortfolio,
  onGoToPortfolio,
  onGoToPeopleAccounts,
  onGoToExpenses,
  onGoToIncome,
  checklistProgress,
  onOpenChecklist,
  onDismissChecklistBanner,
  todoTargets,
  onNavigateTodoTarget,
  subTab,
  onSelectSubTab,
}: FireProjectionViewProps) {
  const { assumptions, yearOverrides, currency } = fireDoc;
  const [internalSubTab, setInternalSubTab] = useState<FireProjectionSubTab>('overview');
  const activeSubTab = subTab ?? internalSubTab;
  const handleSelectSubTab = (tab: FireProjectionSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showScenarioBand, setShowScenarioBand] = useState(true);
  const [capBarChartYAxis, setCapBarChartYAxis] = useState(true);
  const [editingYearRow, setEditingYearRow] = useState<FireProjectionRow | null>(null);
  const [drillDownTarget, setDrillDownTarget] = useState<{
    year: number;
    metric: ProjectionDrillDownMetric;
  } | null>(null);
  const [ovIncome, setOvIncome] = useState('');
  const [ovExpenses, setOvExpenses] = useState('');
  const [ovNote, setOvNote] = useState('');

  const currentYear = new Date().getFullYear();

  const resolved = useMemo(
    () => resolveProjectionInputs(fireDoc, currentYear),
    [currentYear, fireDoc]
  );
  const {
    effectiveAssumptions,
    effectiveLifeEvents,
    employmentStreams,
    expenseConfig,
    sources,
  } = resolved;

  const effectiveStartingPortfolio =
    effectiveAssumptions.startingPortfolioOverride !== null
      ? effectiveAssumptions.startingPortfolioOverride
      : portfolioBalance;

  const projection = useMemo(
    () =>
      computeFireProjection(
        effectiveAssumptions,
        effectiveStartingPortfolio,
        effectiveLifeEvents,
        yearOverrides,
        currentYear,
        employmentStreams,
        sources.spouseBirthYear,
        expenseConfig
      ),
    [
      currentYear,
      effectiveAssumptions,
      effectiveLifeEvents,
      effectiveStartingPortfolio,
      employmentStreams,
      expenseConfig,
      sources.spouseBirthYear,
      yearOverrides,
    ]
  );

  const isReal = effectiveAssumptions.displayInRealDollars;
  const fmt = (val: number) => formatCurrency(val, currency, { wholeDollars: true });
  const fmtNum = (val: number) => Math.round(val).toLocaleString('en-CA');

  const isFiReachedNow =
    projection.fiTargetToday > 0 && effectiveStartingPortfolio >= projection.fiTargetToday;
  const yearsUntilFi =
    isFiReachedNow
      ? 0
      : projection.projectedFiYear !== null
      ? Math.max(0, projection.projectedFiYear - currentYear)
      : null;
  const horizonYear =
    projection.rows.length > 0
      ? projection.rows[projection.rows.length - 1].year
      : currentYear + Math.max(0, effectiveAssumptions.lifeExpectancyAge - effectiveAssumptions.currentAge);
  const depletionYear =
    projection.depletionAge !== null
      ? currentYear + Math.max(0, projection.depletionAge - effectiveAssumptions.currentAge)
      : null;

  const swrRateDecimal = Math.max(0.5, effectiveAssumptions.safeWithdrawalRatePct) / 100;
  const currentMaxWithdrawal = Math.max(0, effectiveStartingPortfolio) * swrRateDecimal;

  const modelingSettings: FireModelingSettings = useMemo(
    () => ({
      ...DEFAULT_FIRE_MODELING_SETTINGS,
      ...(fireDoc.modelingSettings ?? {}),
    }),
    [fireDoc.modelingSettings]
  );

  const derivedMix = useMemo(
    () => derivePortfolioAssetMix(fireDoc.portfolio),
    [fireDoc.portfolio]
  );

  const effectiveWeights = useMemo(
    () => resolveEffectiveWeights(modelingSettings, derivedMix),
    [derivedMix, modelingSettings]
  );

  const monteCarlo = useMemo(
    () =>
      runMonteCarloSimulation(
        fireDoc,
        effectiveStartingPortfolio,
        modelingSettings,
        derivedMix,
        currentYear
      ),
    [currentYear, derivedMix, effectiveStartingPortfolio, fireDoc, modelingSettings]
  );

  const historical = useMemo(
    () =>
      runHistoricalBacktest(
        fireDoc,
        effectiveStartingPortfolio,
        modelingSettings,
        derivedMix,
        currentYear
      ),
    [currentYear, derivedMix, effectiveStartingPortfolio, fireDoc, modelingSettings]
  );

  const retirementPortfolioReal = useMemo(() => {
    const targetAge = Math.round(effectiveAssumptions.targetRetirementAge);
    const match = projection.rows.find((r) => r.age >= targetAge);
    const fallback = projection.rows[projection.rows.length - 1];
    return match ? match.endingPortfolioReal : fallback ? fallback.endingPortfolioReal : effectiveStartingPortfolio;
  }, [effectiveAssumptions.targetRetirementAge, effectiveStartingPortfolio, projection.rows]);

  const trinity = useMemo(
    () =>
      computeTrinitySummary(
        effectiveAssumptions,
        effectiveStartingPortfolio,
        retirementPortfolioReal,
        projection.fiTargetToday,
        modelingSettings,
        derivedMix
      ),
    [
      derivedMix,
      effectiveAssumptions,
      effectiveStartingPortfolio,
      modelingSettings,
      projection.fiTargetToday,
      retirementPortfolioReal,
    ]
  );

  const minHorizonAge = Math.max(1, Math.round(effectiveAssumptions.targetRetirementAge));
  const displayedHorizonAge = Math.max(
    minHorizonAge,
    Math.round(effectiveAssumptions.lifeExpectancyAge)
  );
  const horizonSpanYears = Math.max(
    1,
    displayedHorizonAge - Math.round(effectiveAssumptions.currentAge) + 1
  );
  const [isControlsExpanded, setIsControlsExpanded] = useState(false);
  const [showHorizonHelp, setShowHorizonHelp] = useState(false);
  const [horizonDraftInput, setHorizonDraftInput] = useState<string>(String(displayedHorizonAge));
  const [draftSwr, setDraftSwr] = useState(effectiveAssumptions.safeWithdrawalRatePct);

  useEffect(() => {
    setHorizonDraftInput(String(displayedHorizonAge));
  }, [displayedHorizonAge]);

  useEffect(() => {
    setDraftSwr(effectiveAssumptions.safeWithdrawalRatePct);
  }, [effectiveAssumptions.safeWithdrawalRatePct]);

  useEffect(() => {
    if (!showHorizonHelp) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowHorizonHelp(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showHorizonHelp]);

  const updateHorizonAge = (nextAge: number) => {
    if (!Number.isFinite(nextAge)) return;
    const clamped = Math.max(minHorizonAge, Math.min(120, Math.round(nextAge)));
    setHorizonDraftInput(String(clamped));
    if (clamped === Math.round(assumptions.lifeExpectancyAge)) return;
    onUpdateAssumptions(
      (prev) => ({ ...prev, lifeExpectancyAge: clamped }),
      `Set Horizon Age to ${clamped}`
    );
  };

  const commitSwr = (val: number) => {
    if (!Number.isFinite(val)) return;
    const rounded = Math.round(val * 10) / 10;
    const clamped = Math.max(1.0, Math.min(10.0, rounded));
    setDraftSwr(clamped);
    if (Math.abs(clamped - effectiveAssumptions.safeWithdrawalRatePct) > 0.01) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, safeWithdrawalRatePct: clamped }),
        `Set Safe Withdrawal Rate to ${clamped}%`
      );
    }
  };

  const basicLastRow = projection.rows[projection.rows.length - 1] ?? null;
  const basicHorizonEnding = basicLastRow
    ? isReal
      ? basicLastRow.endingPortfolioReal
      : basicLastRow.endingPortfolioNominal
    : effectiveStartingPortfolio;
  const basicFundedPct =
    depletionYear === null
      ? 100
      : Math.max(
          0,
          Math.min(
            99,
            Math.round(
              ((Math.max(0, (projection.depletionAge ?? effectiveAssumptions.currentAge) - effectiveAssumptions.currentAge)) /
                horizonSpanYears) *
                100
            )
          )
        );

  const hasCelebratedRef = useRef(false);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);

  const triggerCelebration = () => {
    setCelebrationKey((k) => k + 1);
    setShowCelebration(true);
  };

  useEffect(() => {
    if (hasCelebratedRef.current) return;
    if (isFiReachedNow) {
      hasCelebratedRef.current = true;
      setCelebrationKey((k) => k + 1);
      setShowCelebration(true);
    }
  }, [isFiReachedNow]);

  const incomeByPerson = useMemo(
    () => computeIncomeByPersonForHorizon(fireDoc, projection.rows, currentYear, isReal),
    [currentYear, fireDoc, isReal, projection.rows]
  );

  const currentYearPeopleAges = useMemo(() => {
    const rawPeople = fireDoc.incomeWorksheet?.people ?? [];
    if (rawPeople.length === 0) {
      return [
        {
          id: 'primary_fallback',
          name: sources.primaryName || 'Primary',
          age: effectiveAssumptions.currentAge,
          role: 'primary' as const,
        },
      ];
    }
    const roleRank = (role: string) => (role === 'primary' ? 0 : role === 'spouse' ? 1 : 2);
    return [...rawPeople]
      .sort((a, b) => {
        const diff = roleRank(a.role) - roleRank(b.role);
        return diff !== 0 ? diff : a.birthYear - b.birthYear;
      })
      .map((p) => {
        const fallback =
          p.role === 'primary' ? 'Primary' : p.role === 'spouse' ? 'Spouse' : 'Member';
        return {
          id: p.id,
          name: p.name.trim() || fallback,
          age: calculateAgeFromBirthYear(p.birthYear, currentYear),
          role: p.role,
        };
      });
  }, [currentYear, effectiveAssumptions.currentAge, fireDoc.incomeWorksheet?.people, sources.primaryName]);

  const currentYearSnapshot = useMemo(() => {
    const firstRow = projection.rows[0];
    if (!firstRow) return null;
    const breakdown = buildProjectionYearBreakdown(fireDoc, firstRow, currentYear);

    const INCOME_COLORS = [
      '#059669', // emerald-600
      '#10b981', // emerald-500
      '#0d9488', // teal-600
      '#0ea5e9', // sky-500
      '#65a30d', // lime-600
      '#14b8a6', // teal-500
      '#22c55e', // green-500
    ];
    const EXPENSE_COLORS = [
      '#e11d48', // rose-600
      '#f97316', // orange-500
      '#f43f5e', // rose-500
      '#d97706', // amber-600
      '#fb923c', // orange-400
      '#db2777', // pink-600
      '#f59e0b', // amber-500
    ];

    const rawIncomeLines = [
      ...breakdown.income.baseLines,
      ...breakdown.income.eventLines,
    ]
      .map((line) => ({
        key: line.id,
        label: line.label,
        value: Math.max(0, isReal ? line.realAmount : line.nominalAmount),
      }))
      .filter((seg) => seg.value > 0)
      .sort((a, b) => b.value - a.value);

    const incomeSegments = rawIncomeLines.map((seg, idx) => ({
      ...seg,
      color: INCOME_COLORS[idx % INCOME_COLORS.length],
    }));

    const portfolioGrowthRaw = isReal
      ? firstRow.investmentGrowthReal
      : firstRow.investmentGrowthNominal;
    const portfolioGrowth = Math.max(0, portfolioGrowthRaw);

    if (portfolioGrowth > 0) {
      incomeSegments.push({
        key: '__portfolio_growth__',
        label: 'Portfolio Growth',
        color: '#2563eb', // blue-600
        value: portfolioGrowth,
      });
    }

    const totalIncomeEarned = rawIncomeLines.reduce((sum, s) => sum + s.value, 0);
    const totalIncomeWithGrowth = totalIncomeEarned + portfolioGrowth;

    const rawExpenseLines = [
      ...breakdown.expenses.baseLines,
      ...breakdown.expenses.eventLines,
    ]
      .map((line) => ({
        key: line.id,
        label: line.label,
        value: Math.max(0, isReal ? line.realAmount : line.nominalAmount),
      }))
      .filter((seg) => seg.value > 0)
      .sort((a, b) => b.value - a.value);

    const expenseSegments = rawExpenseLines.map((seg, idx) => ({
      ...seg,
      color: EXPENSE_COLORS[idx % EXPENSE_COLORS.length],
    }));

    const tax = Math.max(0, isReal ? breakdown.expenses.taxReal : breakdown.expenses.taxNominal);
    if (tax > 0) {
      expenseSegments.push({
        key: '__tax__',
        label: 'Tax',
        color: '#64748b', // slate-500
        value: tax,
      });
    }

    const totalExpenses = expenseSegments.reduce((sum, s) => sum + s.value, 0);
    const startBalance = Math.max(
      0,
      isReal ? firstRow.startingPortfolioReal : firstRow.startingPortfolioNominal
    );
    const swrAmount = startBalance * swrRateDecimal;
    const maxBar = Math.max(1, totalIncomeWithGrowth, totalExpenses, swrAmount);
    const netChange = totalIncomeWithGrowth - totalExpenses;

    const buildCompactLegend = (
      segs: Array<{ key: string; label: string; color: string; value: number }>,
      pinnedKey: string,
      maxMainItems = 5
    ) => {
      const pinned = segs.find((s) => s.key === pinnedKey) ?? null;
      const regular = segs.filter((s) => s.key !== pinnedKey);
      const main = regular.slice(0, maxMainItems);
      const rest = regular.slice(maxMainItems);
      const legend = [...main];
      if (rest.length > 0) {
        legend.push({
          key: '__other__',
          label: `Other (${rest.length})`,
          color: '#94a3b8',
          value: rest.reduce((sum, r) => sum + r.value, 0),
        });
      }
      if (pinned) legend.push(pinned);
      return legend;
    };

    return {
      year: firstRow.year,
      totalIncomeWithGrowth,
      totalExpenses,
      startBalance,
      swrAmount,
      swrPct: effectiveAssumptions.safeWithdrawalRatePct,
      incomeSegments,
      incomeLegend: buildCompactLegend(incomeSegments, '__portfolio_growth__', 5),
      expenseSegments,
      expenseLegend: buildCompactLegend(expenseSegments, '__tax__', 5),
      maxBar,
      netChange,
    };
  }, [currentYear, effectiveAssumptions.safeWithdrawalRatePct, fireDoc, isReal, projection.rows, swrRateDecimal]);

  const formatYearOffsetLabel = (yearIndex: number) =>
    yearIndex === 0 ? 'Now' : `In ${yearIndex} ${yearIndex === 1 ? 'yr' : 'yrs'}`;

  const drillDownIdx = useMemo(() => {
    if (!drillDownTarget) return -1;
    return projection.rows.findIndex((r) => r.year === drillDownTarget.year);
  }, [drillDownTarget, projection.rows]);

  const drillDownRow = drillDownIdx >= 0 ? projection.rows[drillDownIdx] : null;

  const drillDownBreakdown = useMemo(() => {
    if (!drillDownRow) return null;
    return buildProjectionYearBreakdown(fireDoc, drillDownRow, currentYear);
  }, [currentYear, drillDownRow, fireDoc]);

  const xTickIndices = useMemo(() => {
    const n = projection.rows.length;
    if (n === 0) return [];
    const step = Math.max(1, Math.ceil(n / 9));
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
      if (i === 0 || i === n - 1 || (i % step === 0 && n - 1 - i >= Math.ceil(step * 0.55))) {
        out.push(i);
      }
    }
    return out;
  }, [projection.rows.length]);

  const chartData = useMemo(() => {
    const rows = projection.rows;
    if (rows.length === 0) return null;
    const width = 680;
    const height = 256;
    const padL = 52;
    const padR = 14;
    const padT = 18;
    const padB = 38;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const mainValues = rows.map((r) =>
      isReal ? r.endingPortfolioReal : r.endingPortfolioNominal
    );
    const targetValues = rows.map((r) => (isReal ? r.fiTargetReal : r.fiTargetNominal));
    const optValues = isReal
      ? projection.optimisticEndingReal
      : projection.optimisticEndingNominal;
    const consValues = isReal
      ? projection.conservativeEndingReal
      : projection.conservativeEndingNominal;

    const rawMax = Math.max(
      10000,
      ...mainValues,
      ...targetValues,
      ...(showScenarioBand ? optValues : [])
    );
    const yMax = niceCeiling(rawMax * 1.05);

    const xAt = (idx: number) =>
      rows.length === 1 ? padL + innerW / 2 : padL + (idx / (rows.length - 1)) * innerW;
    const yAt = (val: number) =>
      padT + innerH - Math.min(1, Math.max(0, val / yMax)) * innerH;

    const mainPath = mainValues
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
      .join(' ');
    const areaPath = `${mainPath} L ${xAt(rows.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
    const targetPath = targetValues
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
      .join(' ');

    let bandPath = '';
    if (showScenarioBand && optValues.length === rows.length && consValues.length === rows.length) {
      const top = optValues
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
        .join(' ');
      const bottom = [...consValues]
        .reverse()
        .map(
          (v, revI) =>
            `L ${xAt(rows.length - 1 - revI).toFixed(1)} ${yAt(v).toFixed(1)}`
        )
        .join(' ');
      bandPath = `${top} ${bottom} Z`;
    }

    const fiIdx =
      projection.projectedFiYear !== null
        ? rows.findIndex((r) => r.year === projection.projectedFiYear)
        : rows.findIndex((r) => r.reachedFi);
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: yMax * t,
      y: yAt(yMax * t),
    }));

    const xStep = Math.max(1, Math.ceil(rows.length / 7));
    const xTicks: number[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      if (i === 0 || i === rows.length - 1 || (i % xStep === 0 && rows.length - 1 - i >= Math.ceil(xStep * 0.6))) {
        xTicks.push(i);
      }
    }

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      innerW,
      innerH,
      yMax,
      xAt,
      yAt,
      mainPath,
      areaPath,
      targetPath,
      bandPath,
      fiIdx,
      yTicks,
      xTicks,
      mainValues,
      targetValues,
      consValues,
      optValues,
    };
  }, [projection, isReal, showScenarioBand]);

  const barChartData = useMemo(() => {
    const rows = projection.rows;
    if (rows.length === 0) return null;
    const width = 920;
    const height = 292;
    const padL = 62;
    const padR = 20;
    const padT = 20;
    const padB = 46;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;
    const baseY = padT + innerH;

    const points = rows.map((r, idx) => {
      const income = Math.max(0, isReal ? r.incomeReal : r.incomeNominal);
      const expenses = Math.max(0, isReal ? r.expensesReal : r.expensesNominal);
      const startBalance = Math.max(
        0,
        isReal ? r.startingPortfolioReal : r.startingPortfolioNominal
      );
      const maxWithdrawal = startBalance * swrRateDecimal;
      const rawBucket = incomeByPerson.rows[idx] ?? {};
      let sumSegs = 0;
      const incomeSegments = incomeByPerson.series
        .map((s) => {
          const val = Math.max(0, rawBucket[s.key] ?? 0);
          sumSegs += val;
          return { key: s.key, label: s.label, color: s.color, value: val };
        })
        .filter((seg) => seg.value > 0);

      // Reconcile any minor floating-point delta so stacked bars equal total income exactly
      const delta = income - sumSegs;
      if (Math.abs(delta) > 0.5 && incomeSegments.length > 0) {
        const last = incomeSegments[incomeSegments.length - 1];
        last.value = Math.max(0, last.value + delta);
      }

      return { row: r, income, expenses, maxWithdrawal, incomeSegments };
    });

    const maxIncomeOrExpense = Math.max(
      10000,
      ...points.map((p) => Math.max(p.income, p.expenses))
    );
    const fullRawMax = Math.max(
      maxIncomeOrExpense,
      ...points.map((p) => p.maxWithdrawal)
    );
    const yMax = capBarChartYAxis
      ? niceCeiling(maxIncomeOrExpense * 1.25)
      : niceCeiling(fullRawMax * 1.08);
    const hasClippedWithdrawal = points.some((p) => p.maxWithdrawal > yMax);

    const groupSlotW = innerW / rows.length;
    const groupPad = Math.min(8, Math.max(1.5, groupSlotW * 0.18));
    const usableGroupW = Math.max(4.5, groupSlotW - groupPad);
    const barGap = usableGroupW >= 12 ? 1.2 : usableGroupW >= 7 ? 0.6 : 0.25;
    const barW = Math.max(1.2, (usableGroupW - barGap * 2) / 3);

    const groupLeft = (idx: number) => padL + idx * groupSlotW + (groupSlotW - usableGroupW) / 2;
    const groupCenter = (idx: number) => padL + (idx + 0.5) * groupSlotW;
    const barHeight = (val: number) =>
      val <= 0 ? 0 : Math.min(innerH, Math.max(1.5, (val / yMax) * innerH));
    const barY = (val: number) => baseY - barHeight(val);

    const fiIdx =
      projection.projectedFiYear !== null
        ? rows.findIndex((r) => r.year === projection.projectedFiYear)
        : rows.findIndex((r) => r.reachedFi);
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: yMax * t,
      y: padT + innerH - t * innerH,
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
      baseY,
      yMax,
      hasClippedWithdrawal,
      groupSlotW,
      barW,
      barGap,
      groupLeft,
      groupCenter,
      barHeight,
      barY,
      fiIdx,
      yTicks,
      points,
      incomeSeries: incomeByPerson.series,
    };
  }, [capBarChartYAxis, incomeByPerson, projection, isReal, swrRateDecimal]);

  const activeRow =
    hoveredIdx !== null && projection.rows[hoveredIdx]
      ? projection.rows[hoveredIdx]
      : null;

  const handleOpenYearOverride = (row: FireProjectionRow) => {
    const existing = yearOverrides[row.year];
    setEditingYearRow(row);
    setOvIncome(
      existing?.annualIncome !== null && existing?.annualIncome !== undefined
        ? String(existing.annualIncome)
        : ''
    );
    setOvExpenses(
      existing?.annualExpenses !== null && existing?.annualExpenses !== undefined
        ? String(existing.annualExpenses)
        : ''
    );
    setOvNote(existing?.note ?? '');
  };

  const handleSaveYearOverride = () => {
    if (!editingYearRow) return;
    const inc = ovIncome.trim() === '' ? null : Math.max(0, Number(ovIncome));
    const exp = ovExpenses.trim() === '' ? null : Math.max(0, Number(ovExpenses));
    const note = ovNote.trim();
    if (
      (inc === null || !Number.isFinite(inc)) &&
      (exp === null || !Number.isFinite(exp)) &&
      !note
    ) {
      onUpdateYearOverride(editingYearRow.year, null);
    } else {
      onUpdateYearOverride(editingYearRow.year, {
        year: editingYearRow.year,
        annualIncome: inc !== null && Number.isFinite(inc) ? inc : null,
        annualExpenses: exp !== null && Number.isFinite(exp) ? exp : null,
        ...(note ? { note } : {}),
      });
    }
    setEditingYearRow(null);
  };

  const handleExportCsv = () => {
    const header = [
      'Year',
      'Age',
      ...(sources.spouseName ? ['Spouse Age'] : []),
      `Start (${isReal ? 'Real' : 'Nominal'})`,
      `Income (${isReal ? 'Real' : 'Nominal'})`,
      `Expenses (${isReal ? 'Real' : 'Nominal'})`,
      `Growth (${isReal ? 'Real' : 'Nominal'})`,
      `Ending Portfolio (${isReal ? 'Real' : 'Nominal'})`,
      `Annual Change (${isReal ? 'Real' : 'Nominal'})`,
      'Annual Change %',
      'Withdrawal Rate',
      `FI Target (${isReal ? 'Real' : 'Nominal'})`,
      'FI Progress %',
    ];
    const body = projection.rows.map((r, i) => {
      const prevBal =
        i === 0
          ? isReal
            ? r.startingPortfolioReal
            : r.startingPortfolioNominal
          : isReal
          ? projection.rows[i - 1].endingPortfolioReal
          : projection.rows[i - 1].endingPortfolioNominal;
      const endBal = isReal ? r.endingPortfolioReal : r.endingPortfolioNominal;
      const annualChange = endBal - prevBal;
      const annualChangePct = prevBal > 0 ? (annualChange / prevBal) * 100 : null;

      return [
        r.year,
        r.age,
        ...(sources.spouseName ? [r.spouseAge ?? ''] : []),
        Math.round(isReal ? r.startingPortfolioReal : r.startingPortfolioNominal),
        Math.round(isReal ? r.incomeReal : r.incomeNominal),
        Math.round(isReal ? r.expensesReal : r.expensesNominal),
        Math.round(isReal ? r.investmentGrowthReal : r.investmentGrowthNominal),
        Math.round(endBal),
        Math.round(annualChange),
        annualChangePct !== null ? Number(annualChangePct.toFixed(1)) : '',
        r.withdrawalPct !== null ? Number(r.withdrawalPct.toFixed(1)) : '',
        Math.round(isReal ? r.fiTargetReal : r.fiTargetNominal),
        Number(r.fiProgressPct.toFixed(1)),
      ];
    });
    downloadCsvRows([header, ...body], `clear-fire-projection-${isReal ? 'real' : 'nominal'}.csv`);
  };


  return (
    <div className="space-y-4">
      <FiCelebration
        active={showCelebration}
        triggerKey={celebrationKey}
        onComplete={() => setShowCelebration(false)}
      />

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div>
          <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
            Life Horizon Projection
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isFiReachedNow
              ? `Financial independence reached · ${currentYear}–${horizonYear}`
              : yearsUntilFi !== null
              ? `${yearsUntilFi} ${yearsUntilFi === 1 ? 'year' : 'years'} until FI (${projection.projectedFiYear}) · ${currentYear}–${horizonYear}`
              : `Horizon ${currentYear}–${horizonYear}`}{' '}
            ·{' '}
            {effectiveAssumptions.startingPortfolioOverride !== null
              ? 'Using custom starting portfolio'
              : portfolioAssetCount > 0
              ? `Seeded from Portfolio (${portfolioAsOfDate})`
              : 'No portfolio assets added yet'}
            {sources.householdSummaryLabel ? ` · Household: ${sources.householdSummaryLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {portfolioAssetCount === 0 && (
            <button
              type="button"
              onClick={onLoadSamplePortfolio}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load Sample Plan
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#161D22] hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Setup Checklist Banner (shown until core portfolio/income/expenses are entered or dismissed) */}
      {checklistProgress &&
        !checklistProgress.isCoreComplete &&
        !fireDoc.setupChecklist?.bannerDismissed &&
        onOpenChecklist && (
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <ClipboardCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Getting started?
                  </span>{' '}
                  Gather your T4s, bank/investment balances, and credit card statements, then follow the setup checklist (
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {checklistProgress.completed}/{checklistProgress.total}
                  </span>{' '}
                  steps).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenChecklist}
                  className="min-h-[30px] px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open Setup Checklist
                </button>
                {onDismissChecklistBanner && (
                  <button
                    type="button"
                    onClick={onDismissChecklistBanner}
                    aria-label="Dismiss setup checklist banner"
                    title="Dismiss"
                    className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {todoTargets && todoTargets.length > 0 && onNavigateTodoTarget && (
              <div className="pl-6 flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
                  Pages needing data:
                </span>
                {todoTargets.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => onNavigateTodoTarget(target)}
                    className="px-2 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <TodoBadge label="Todo" />
                    <span>{target.label}: {target.actionLabel}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

      {/* Cohesive Life Horizon Controls: Horizon Age, SWR with Slider, and Dollar Basis */}
      {!isControlsExpanded ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs min-w-0">
            {/* Metric 1: Horizon */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Hourglass className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Horizon: </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  Age {displayedHorizonAge}
                </span>
                <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums ml-1">
                  ({horizonYear} · {horizonSpanYears} yrs)
                </span>
              </div>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 2: SWR */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">SWR: </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}%
                </span>
                <span className="text-slate-400 dark:text-slate-500 font-mono tabular-nums ml-1 privacy-blur">
                  ({fmt(currentMaxWithdrawal)}/yr)
                </span>
              </div>
            </div>

            <span className="hidden md:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 3: Dollar Basis */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Basis: </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {isReal ? "Today's Dollars" : 'Future Nominal'}
                </span>
                <span className="text-slate-400 dark:text-slate-500 ml-1">
                  ({isReal ? 'real' : 'inflated'})
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsControlsExpanded(true)}
            aria-expanded={false}
            className="min-h-[32px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Adjust Settings</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161D22] border border-blue-200 dark:border-blue-900/60 rounded-2xl p-3.5 sm:p-4 space-y-3.5 shadow-sm transition-all">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                  Life Horizon Controls
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Shared assumptions governing your horizon span, withdrawal rate, and dollar basis
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowHorizonHelp(true)}
                className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer hidden sm:inline-flex"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>How Horizon works</span>
              </button>
              <button
                type="button"
                onClick={() => setIsControlsExpanded(false)}
                aria-expanded={true}
                className="min-h-[30px] px-3 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Done</span>
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Horizon Age Input Box */}
            <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="horizon-age-input" className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Hourglass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Horizon Age
                  </label>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    Min Age {minHorizonAge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Age portfolio must support through
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={displayedHorizonAge <= minHorizonAge}
                    onClick={() => updateHorizonAge(displayedHorizonAge - 1)}
                    aria-label="Decrease horizon age"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="horizon-age-input"
                    type="number"
                    min={minHorizonAge}
                    max={120}
                    value={horizonDraftInput}
                    onChange={(e) => {
                      setHorizonDraftInput(e.target.value);
                      const parsed = Number(e.target.value);
                      if (Number.isFinite(parsed) && parsed >= minHorizonAge && parsed <= 120) {
                        updateHorizonAge(parsed);
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(horizonDraftInput);
                      if (Number.isFinite(parsed) && horizonDraftInput.trim() !== '') {
                        updateHorizonAge(parsed);
                      } else {
                        setHorizonDraftInput(String(displayedHorizonAge));
                      }
                    }}
                    className="flex-1 min-w-[60px] h-9 text-center bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-xl font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                  <button
                    type="button"
                    disabled={displayedHorizonAge >= 120}
                    onClick={() => updateHorizonAge(displayedHorizonAge + 1)}
                    aria-label="Increase horizon age"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate">
                  Year {horizonYear} · {horizonSpanYears}-yr timeline
                </p>
              </div>
            </div>

            {/* 2. Safe Withdrawal Rate with Slider */}
            <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="swr-slider" className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Withdrawal Rate (SWR)
                  </label>
                  <span className="font-mono tabular-nums font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {draftSwr.toFixed(1)}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {(100 / Math.max(0.5, draftSwr)).toFixed(1)}× expenses target
                </p>
              </div>

              <div className="space-y-1.5">
                <input
                  id="swr-slider"
                  type="range"
                  min={2.0}
                  max={7.0}
                  step={0.1}
                  value={draftSwr}
                  onChange={(e) => commitSwr(parseFloat(e.target.value))}
                  className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600 dark:accent-emerald-400"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  <span>2.0%</span>
                  <button
                    type="button"
                    onClick={() => commitSwr(3.5)}
                    className={`hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer ${
                      Math.abs(draftSwr - 3.5) < 0.05 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : ''
                    }`}
                  >
                    3.5%
                  </button>
                  <button
                    type="button"
                    onClick={() => commitSwr(4.0)}
                    className={`hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer ${
                      Math.abs(draftSwr - 4.0) < 0.05 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : ''
                    }`}
                  >
                    4.0%
                  </button>
                  <button
                    type="button"
                    onClick={() => commitSwr(4.5)}
                    className={`hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer ${
                      Math.abs(draftSwr - 4.5) < 0.05 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : ''
                    }`}
                  >
                    4.5%
                  </button>
                  <span>7.0%</span>
                </div>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
                  {fmt(currentMaxWithdrawal)}/yr initial draw
                </p>
              </div>
            </div>

            {/* 3. Today / Future Selector */}
            <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex flex-col justify-between gap-2.5">
              <div>
                <label className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Dollar Basis
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Inflation view for charts and tables
                </p>
              </div>

              <div className="space-y-1.5">
                <div
                  role="group"
                  aria-label="Dollar basis"
                  className="grid grid-cols-2 gap-1 p-0.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAssumptions(
                        (p) => ({ ...p, displayInRealDollars: true }),
                        "View in today's dollars"
                      )
                    }
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors text-center cursor-pointer whitespace-nowrap ${
                      isReal
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Today&apos;s Dollars
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAssumptions(
                        (p) => ({ ...p, displayInRealDollars: false }),
                        'View in future nominal dollars'
                      )
                    }
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors text-center cursor-pointer whitespace-nowrap ${
                      !isReal
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Future Nominal
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center truncate">
                  {isReal ? "Real purchasing power" : 'Includes future inflation'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <SubpageTabs
        ariaLabel="Life Horizon sections"
        tabs={PROJECTION_TABS}
        activeId={activeSubTab}
        onSelect={handleSelectSubTab}
      />

      {activeSubTab === 'overview' && (
        <div className="space-y-4">
          {/* Overview Tab Intro Description */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Compare all four retirement projection models side by side across your shared horizon age—from your steady-return baseline and classic Safe Withdrawal Rate rule to randomized Monte Carlo trials and historical market backtests. Select any model card below to inspect detailed year-by-year numbers, percentile cones, or historical eras.
            </p>
          </div>

          {/* All-Models Success Summary Comparison */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Projection Model Comparison
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Success &amp; readiness through Age {displayedHorizonAge} ({horizonYear})
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {effectiveWeights.equityPct}% Eq · {effectiveWeights.bondPct}% Bd · {effectiveWeights.cashPct}% Cash · {isReal ? "Today's $" : 'Nominal'}
              </span>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800">
              {/* 1. Basic Model */}
              <div className="bg-white dark:bg-[#161D22] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Basic
                    </span>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Steady returns
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p
                      className={`font-mono tabular-nums font-bold text-2xl leading-tight ${
                        depletionYear === null
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {basicFundedPct}%
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      depletionYear === null
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {depletionYear === null ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {depletionYear === null
                        ? `Funded to Age ${displayedHorizonAge}`
                        : `Depletes Age ${projection.depletionAge}`}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">FI Timing</span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {isFiReachedNow
                        ? 'Reached now'
                        : projection.projectedFiYear !== null
                        ? `${projection.projectedFiYear} (Age ${projection.projectedFiAge})`
                        : 'Not reached'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Ending ({horizonYear})
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 privacy-blur">
                      {fmt(basicHorizonEnding)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSubTab('basic')}
                    className="pt-1 w-full inline-flex items-center justify-between text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Explore Basic</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 2. Trinity Rule */}
              <div className="bg-white dark:bg-[#161D22] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Trinity ({trinity.swrPct}% Rule)
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {trinity.retirementSpanYears}-yr study
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p
                      className={`font-mono tabular-nums font-bold text-2xl leading-tight ${
                        trinity.passesRuleAtRetirement
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : trinity.retirementCoveragePct >= 80
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {trinity.passesRuleAtRetirement
                        ? '100%'
                        : `${Math.min(99, Math.round(trinity.retirementCoveragePct))}%`}
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      trinity.passesRuleAtRetirement
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : trinity.retirementCoveragePct >= 80
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {trinity.passesRuleAtRetirement ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {trinity.passesRuleAtRetirement
                        ? `Meets ${trinity.swrPct}% target`
                        : `Of ${trinity.swrPct}% target at Age ${trinity.targetRetirementAge}`}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Historic @ {trinity.swrPct}% SWR
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {trinity.historicalBenchmarkSuccessPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Implied WR at Ret.
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {trinity.impliedSwrAtRetirementPct !== null
                        ? `${trinity.impliedSwrAtRetirementPct.toFixed(1)}%/yr`
                        : '—'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSubTab('basic')}
                    className="pt-1 w-full inline-flex items-center justify-between text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Adjust SWR</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 3. Monte Carlo */}
              <div className="bg-white dark:bg-[#161D22] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Monte Carlo
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {monteCarlo.trialCount.toLocaleString()} trials
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p
                      className={`font-mono tabular-nums font-bold text-2xl leading-tight ${
                        monteCarlo.successRatePct >= 85
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : monteCarlo.successRatePct >= 70
                          ? 'text-blue-600 dark:text-blue-400'
                          : monteCarlo.successRatePct >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {monteCarlo.successRatePct.toFixed(1)}%
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      monteCarlo.successRatePct >= 85
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : monteCarlo.successRatePct >= 70
                        ? 'text-blue-700 dark:text-blue-400'
                        : monteCarlo.successRatePct >= 50
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {monteCarlo.successRatePct >= 70 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {monteCarlo.successRatePct >= 85
                        ? 'High probability'
                        : monteCarlo.successRatePct >= 70
                        ? 'Solid odds'
                        : monteCarlo.successRatePct >= 50
                        ? 'Moderate risk'
                        : 'High depletion risk'}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">FI Year (P10–P90)</span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {monteCarlo.fiReachedNow
                        ? 'Reached now'
                        : monteCarlo.fiYearP10 !== null && monteCarlo.fiYearP90 !== null
                        ? monteCarlo.fiYearP10 === monteCarlo.fiYearP90
                          ? `${monteCarlo.fiYearP10}`
                          : `${monteCarlo.fiYearP10}–${monteCarlo.fiYearP90}`
                        : 'Uncertain'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Median ({monteCarlo.horizonYear})
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 privacy-blur">
                      {fmt(isReal ? monteCarlo.medianTerminalReal : monteCarlo.medianTerminalNominal)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSubTab('montecarlo')}
                    className="pt-1 w-full inline-flex items-center justify-between text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Explore Monte Carlo</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 4. Historical Back Testing */}
              <div className="bg-white dark:bg-[#161D22] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Back Testing
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {historical.totalCohorts} cohorts
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p
                      className={`font-mono tabular-nums font-bold text-2xl leading-tight ${
                        historical.successRatePct >= 85
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : historical.successRatePct >= 70
                          ? 'text-blue-600 dark:text-blue-400'
                          : historical.successRatePct >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {historical.successRatePct.toFixed(1)}%
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      historical.successRatePct >= 85
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : historical.successRatePct >= 70
                        ? 'text-blue-700 dark:text-blue-400'
                        : historical.successRatePct >= 50
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {historical.successRatePct >= 70 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {historical.survivedCount}/{historical.totalCohorts} eras survived
                    </span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">FI Year (Median)</span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {historical.fiReachedNow
                        ? 'Reached now'
                        : historical.fiYearMedian !== null
                        ? `${historical.fiYearMedian}`
                        : 'Not reached'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      Median ({historical.horizonYear})
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 privacy-blur">
                      {fmt(
                        isReal
                          ? historical.medianEndingReal
                          : historical.yearlyPercentiles[historical.yearlyPercentiles.length - 1]?.p50Nominal ??
                              historical.medianEndingReal
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSubTab('backtesting')}
                    className="pt-1 w-full inline-flex items-center justify-between text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Explore Back Testing</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Compact Unified KPI Summary Card */}
      <div
        className={`bg-white dark:bg-[#161D22] border rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 ${
          isFiReachedNow
            ? 'border-emerald-300/90 dark:border-emerald-800/80 shadow-xs'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div
          className={`px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-0.5 border-b lg:border-b-0 border-r border-slate-200 dark:border-slate-800 ${
            isFiReachedNow ? 'bg-emerald-50/45 dark:bg-emerald-950/20' : ''
          }`}
        >
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
            Years Until FI
          </p>
          <div className="flex items-center gap-1.5 min-w-0">
            {isFiReachedNow && (
              <button
                type="button"
                onClick={triggerCelebration}
                aria-label="Replay FI celebration"
                title="Celebrate!"
                className="shrink-0 p-0.5 -m-0.5 rounded-md hover:bg-orange-100/70 dark:hover:bg-orange-950/40 hover:scale-110 active:scale-95 transition-transform cursor-pointer"
              >
                <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-orange-500 fill-amber-400/40 animate-bounce" />
              </button>
            )}
            <p
              className={`font-mono tabular-nums font-bold text-base sm:text-xl leading-tight truncate ${
                isFiReachedNow
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : yearsUntilFi !== null
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {isFiReachedNow
                ? 'FI Reached!'
                : yearsUntilFi !== null
                ? `${yearsUntilFi} ${yearsUntilFi === 1 ? 'yr' : 'yrs'}`
                : 'Not Reached'}
            </p>
          </div>
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {isFiReachedNow
              ? depletionYear === null
                ? `Funded to ${horizonYear}`
                : `Depletes ${depletionYear}`
              : projection.projectedFiYear !== null
              ? `${projection.projectedFiYear}${
                  depletionYear === null ? ` · Funded to ${horizonYear}` : ` · Depletes ${depletionYear}`
                }`
              : `Below through ${horizonYear}`}
          </p>
        </div>

        <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-0.5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
            FI Target ({effectiveAssumptions.safeWithdrawalRatePct}% SWR)
          </p>
          <p className="font-mono tabular-nums font-bold text-base sm:text-xl leading-tight text-slate-900 dark:text-slate-50 truncate">
            {fmt(projection.fiTargetToday)}
          </p>
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            Coast: {fmt(projection.coastFireTargetToday)}
            {projection.isCoastFireReached ? ' ✓' : ''}
          </p>
        </div>

        <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-0.5 border-r border-slate-200 dark:border-slate-800">
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
            Current Portfolio
          </p>
          <p className="font-mono tabular-nums font-bold text-base sm:text-xl leading-tight text-slate-900 dark:text-slate-50 truncate">
            {fmt(effectiveStartingPortfolio)}
          </p>
          <div className="flex items-center justify-between gap-1.5 text-[11px] leading-tight text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums truncate">
              {projection.fiTargetToday > 0
                ? `${((effectiveStartingPortfolio / projection.fiTargetToday) * 100).toFixed(0)}% of FI`
                : '—'}
            </span>
            <button
              type="button"
              onClick={() => onGoToPortfolio()}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer shrink-0"
            >
              Manage
            </button>
          </div>
        </div>

        <div className="px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-0.5">
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
            Max Withdrawal ({effectiveAssumptions.safeWithdrawalRatePct}% SWR)
          </p>
          <p className="font-mono tabular-nums font-bold text-base sm:text-xl leading-tight text-slate-900 dark:text-slate-50 truncate">
            {fmt(currentMaxWithdrawal)}
            <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 ml-0.5">/yr</span>
          </p>
          <p className="text-[11px] leading-tight text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {fmt(currentMaxWithdrawal / 12)}/mo
          </p>
        </div>
      </div>

      {/* Current Year Snapshot Panel (Household Ages + Mini Stacked Income/Growth vs Expense Chart) */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4">
        {/* Left: This Year Header & Single-Line Household Ages */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100">
              {currentYear} Snapshot
            </span>
            <button
              type="button"
              onClick={() => onGoToIncome?.('investment')}
              className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              {effectiveAssumptions.preRetirementReturnPct.toFixed(1)}%/yr return
            </button>
          </div>

          <button
            type="button"
            onClick={() => onGoToPeopleAccounts?.('people')}
            className="text-left group cursor-pointer space-y-0.5 min-w-0"
          >
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              Household Ages
            </span>
            <div className="flex items-center gap-x-2 overflow-x-auto no-scrollbar whitespace-nowrap text-xs text-slate-800 dark:text-slate-200">
              {currentYearPeopleAges.map((person, idx) => (
                <span key={person.id} className="inline-flex items-center gap-1 shrink-0">
                  {idx > 0 && (
                    <span className="text-slate-300 dark:text-slate-600 mr-1" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span className="font-medium">{person.name}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {person.age}
                  </span>
                </span>
              ))}
            </div>
          </button>
        </div>

        {/* Right: Mini Horizontal Stacked Breakdown (Relative Bar Lengths) */}
        {currentYearSnapshot && (
          <div className="lg:col-span-8 lg:pl-4 lg:border-l border-t lg:border-t-0 pt-2.5 lg:pt-0 border-slate-100 dark:border-slate-800/80 space-y-2.5 min-w-0">
            {/* Income + Portfolio Growth Row */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDrillDownTarget({ year: currentYearSnapshot.year, metric: 'income' })}
                  className="font-medium text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  Income &amp; Growth
                </button>
                <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 privacy-blur">
                  {fmt(currentYearSnapshot.totalIncomeWithGrowth)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrillDownTarget({ year: currentYearSnapshot.year, metric: 'income' })}
                title="Click to inspect this year's income & growth breakdown"
                aria-label={`Inspect ${currentYearSnapshot.year} income and growth breakdown`}
                className="w-full h-3 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
              >
                {currentYearSnapshot.totalIncomeWithGrowth > 0 && (
                  <span
                    className="h-full flex overflow-hidden rounded-md transition-all duration-200"
                    style={{
                      width: `${(currentYearSnapshot.totalIncomeWithGrowth / currentYearSnapshot.maxBar) * 100}%`,
                    }}
                  >
                    {currentYearSnapshot.incomeSegments.map((seg) => (
                      <span
                        key={seg.key}
                        title={`${seg.label}: ${fmt(seg.value)}`}
                        style={{
                          width: `${(seg.value / currentYearSnapshot.totalIncomeWithGrowth) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                        className="h-full border-r border-white/60 dark:border-[#161D22]/80 last:border-r-0"
                      />
                    ))}
                  </span>
                )}
              </button>
              {currentYearSnapshot.incomeLegend.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {currentYearSnapshot.incomeLegend.map((seg) => (
                    <span key={seg.key} className="inline-flex items-center gap-1 min-w-0">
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

            {/* Expenses Row */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDrillDownTarget({ year: currentYearSnapshot.year, metric: 'expenses' })}
                  className="font-medium text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Expenses
                </button>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 privacy-blur hidden sm:inline">
                    Net {currentYearSnapshot.netChange >= 0 ? '+' : '-'}
                    {formatCompactAxis(Math.abs(currentYearSnapshot.netChange), currency)}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400 privacy-blur">
                    {fmt(currentYearSnapshot.totalExpenses)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrillDownTarget({ year: currentYearSnapshot.year, metric: 'expenses' })}
                title="Click to inspect this year's expense breakdown"
                aria-label={`Inspect ${currentYearSnapshot.year} expense breakdown`}
                className="w-full h-3 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
              >
                {currentYearSnapshot.totalExpenses > 0 && (
                  <span
                    className="h-full flex overflow-hidden rounded-md transition-all duration-200"
                    style={{
                      width: `${(currentYearSnapshot.totalExpenses / currentYearSnapshot.maxBar) * 100}%`,
                    }}
                  >
                    {currentYearSnapshot.expenseSegments.map((seg) => (
                      <span
                        key={seg.key}
                        title={`${seg.label}: ${fmt(seg.value)}`}
                        style={{
                          width: `${(seg.value / currentYearSnapshot.totalExpenses) * 100}%`,
                          backgroundColor: seg.color,
                        }}
                        className="h-full border-r border-white/60 dark:border-[#161D22]/80 last:border-r-0"
                      />
                    ))}
                  </span>
                )}
              </button>
              {currentYearSnapshot.expenseLegend.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {currentYearSnapshot.expenseLegend.map((seg) => (
                    <span key={seg.key} className="inline-flex items-center gap-1 min-w-0">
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

            {/* SWR Capacity Row */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  SWR ({currentYearSnapshot.swrPct}%)
                </span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 privacy-blur hidden sm:inline">
                    {fmt(currentYearSnapshot.swrAmount / 12)}/mo
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300 privacy-blur">
                    {fmt(currentYearSnapshot.swrAmount)}
                  </span>
                </div>
              </div>
              <div
                title={`${currentYearSnapshot.swrPct}% of ${fmt(currentYearSnapshot.startBalance)} starting portfolio = ${fmt(currentYearSnapshot.swrAmount)}/yr`}
                className="w-full h-3 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex"
              >
                {currentYearSnapshot.swrAmount > 0 && (
                  <span
                    className="h-full rounded-md bg-slate-400 dark:bg-slate-500 transition-all duration-200"
                    style={{
                      width: `${(currentYearSnapshot.swrAmount / currentYearSnapshot.maxBar) * 100}%`,
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
        </div>
      )}

      {activeSubTab === 'basic' && (
        <div className="space-y-4">
          {/* Basic Tab Intro Description */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              The Basic projection models your trajectory using steady expected investment returns, fixed inflation, and your Safe Withdrawal Rate through Horizon Age {displayedHorizonAge}. Adjust market assumptions below, compare conservative/optimistic return bands, or customize individual years in the projection table.
            </p>
          </div>

          {/* World Assumptions (Read-Only Summary + Edit Modal) */}
      <FireWorldAssumptionsSection
        fireDoc={fireDoc}
        effectiveAssumptions={effectiveAssumptions}
        portfolioBalance={portfolioBalance}
        sources={sources}
        onUpdateAssumptions={onUpdateAssumptions}
        onUpdateIncomeWorksheet={onUpdateIncomeWorksheet}
        onGoToIncome={onGoToIncome}
        onGoToExpenses={onGoToExpenses}
        headerExtra={
          cashflowAnnualSummary &&
          (!sources.hasExpenseWorksheet || !sources.hasEmploymentWorksheet) ? (
            <button
              type="button"
              onClick={() =>
                onUpdateAssumptions(
                  (prev) => ({
                    ...prev,
                    annualExpenses: Math.round(cashflowAnnualSummary.expenses),
                    annualIncome:
                      cashflowAnnualSummary.income > 0
                        ? Math.round(cashflowAnnualSummary.income)
                        : prev.annualIncome,
                  }),
                  `Sync income & expenses from ClearCashflow (${cashflowAnnualSummary.year})`
                )
              }
              title={`Apply ${cashflowAnnualSummary.year} ClearCashflow totals`}
              className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowDownToLine className="w-3 h-3" />
              Sync {cashflowAnnualSummary.year} Cashflow
            </button>
          ) : undefined
        }
      />

      {/* Full-Width Chart Card */}
      <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Portfolio Trajectory ({isReal ? "Today's Purchasing Power" : 'Nominal Dollars'})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {activeRow
                ? `${formatYearOffsetLabel(activeRow.yearIndex)} (${activeRow.year}) · Portfolio: ${fmt(
                    isReal ? activeRow.endingPortfolioReal : activeRow.endingPortfolioNominal
                  )} · FI Target: ${fmt(
                    isReal ? activeRow.fiTargetReal : activeRow.fiTargetNominal
                  )} (${activeRow.fiProgressPct.toFixed(0)}%)`
                : 'Hover any year to inspect portfolio, cashflow, and FI milestone'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showScenarioBand}
                onChange={(e) => setShowScenarioBand(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Conservative / Optimistic Band</span>
            </label>
          </div>
        </div>

          {chartData && (
            <div className="w-full">
              <svg
                viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                className="w-full h-auto block select-none"
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <defs>
                  <linearGradient id="fireAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Y Grid Lines */}
                {chartData.yTicks.map((tick, i) => (
                  <g key={i}>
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
                      x={chartData.padL - 7}
                      y={tick.y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[12px] font-mono tabular-nums"
                    >
                      {formatCompactAxis(tick.val, currency)}
                    </text>
                  </g>
                ))}

                {/* Scenario Band */}
                {showScenarioBand && chartData.bandPath && (
                  <path
                    d={chartData.bandPath}
                    fill="#2563eb"
                    fillOpacity="0.08"
                  />
                )}

                {/* Area Fill */}
                <path d={chartData.areaPath} fill="url(#fireAreaFill)" />

                {/* FI Target Line */}
                <path
                  d={chartData.targetPath}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="1.75"
                  strokeDasharray="5 4"
                />

                {/* FI Marker Vertical Line */}
                {chartData.fiIdx >= 0 && (
                  <g>
                    <line
                      x1={chartData.xAt(chartData.fiIdx)}
                      x2={chartData.xAt(chartData.fiIdx)}
                      y1={chartData.padT}
                      y2={chartData.padT + chartData.innerH}
                      stroke="#dc2626"
                      strokeWidth="1.75"
                      strokeDasharray="4 3"
                    />
                    <text
                      x={
                        chartData.fiIdx > projection.rows.length * 0.72
                          ? chartData.xAt(chartData.fiIdx) - 5
                          : chartData.xAt(chartData.fiIdx) + 5
                      }
                      y={chartData.padT + 12}
                      textAnchor={chartData.fiIdx > projection.rows.length * 0.72 ? 'end' : 'start'}
                      className="fill-red-600 dark:fill-red-400 text-[11px] font-semibold"
                    >
                      {isFiReachedNow || chartData.fiIdx === 0
                        ? `FI · Now (${projection.rows[chartData.fiIdx].year})`
                        : `FI · +${chartData.fiIdx} yrs (${projection.projectedFiYear ?? projection.rows[chartData.fiIdx].year})`}
                    </text>
                  </g>
                )}

                {/* Main Portfolio Line */}
                <path
                  d={chartData.mainPath}
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* FI Crossover Marker */}
                {chartData.fiIdx >= 0 && (
                  <circle
                    cx={chartData.xAt(chartData.fiIdx)}
                    cy={chartData.yAt(chartData.mainValues[chartData.fiIdx])}
                    r="5"
                    fill="#dc2626"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                )}

                {/* X-Axis Labels (Year + Timeline) */}
                {chartData.xTicks.map((i) => {
                  const r = projection.rows[i];
                  return (
                    <g key={r.year}>
                      <text
                        x={chartData.xAt(i)}
                        y={chartData.height - 19}
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 text-[12px] font-mono tabular-nums font-medium"
                      >
                        {r.year}
                      </text>
                      <text
                        x={chartData.xAt(i)}
                        y={chartData.height - 5}
                        textAnchor="middle"
                        className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                      >
                        {r.yearIndex === 0 ? 'Now' : `Yr ${r.yearIndex}`}
                      </text>
                    </g>
                  );
                })}

                {/* Hover Guide */}
                {hoveredIdx !== null && chartData.mainValues[hoveredIdx] !== undefined && (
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
                      r="5"
                      fill="#2563eb"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </g>
                )}

                {/* Invisible Hover Hit Targets */}
                {projection.rows.map((r, i) => {
                  const colW = chartData.innerW / Math.max(1, projection.rows.length);
                  return (
                    <rect
                      key={r.year}
                      x={chartData.xAt(i) - colW / 2}
                      y={chartData.padT}
                      width={Math.max(6, colW)}
                      height={chartData.innerH}
                      fill="transparent"
                      onMouseEnter={() => setHoveredIdx(i)}
                    />
                  );
                })}
              </svg>
            </div>
          )}

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-blue-600 inline-block" />
                <span>Projected Portfolio</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
                <span>FI Target ({assumptions.safeWithdrawalRatePct}% SWR)</span>
              </span>
              {chartData && chartData.fiIdx >= 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
                  <span>
                    {isFiReachedNow || chartData.fiIdx === 0
                      ? `FI · Now (${projection.rows[chartData.fiIdx].year})`
                      : `FI · +${chartData.fiIdx} yrs (${projection.projectedFiYear ?? projection.rows[chartData.fiIdx].year})`}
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

      {/* Grouped Bar Chart: Income, Expenses & Max Withdrawal (SWR) */}
      {barChartData && (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                Income, Expenses &amp; Max Withdrawal ({effectiveAssumptions.safeWithdrawalRatePct}% SWR)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {activeRow && hoveredIdx !== null && barChartData.points[hoveredIdx]
                  ? `${formatYearOffsetLabel(activeRow.yearIndex)} (${activeRow.year}) · Income: ${fmt(
                      barChartData.points[hoveredIdx].income
                    )}${
                      barChartData.points[hoveredIdx].incomeSegments.length > 1
                        ? ` (${barChartData.points[hoveredIdx].incomeSegments
                            .map((seg) => `${seg.label} ${fmt(seg.value)}`)
                            .join(', ')})`
                        : ''
                    } · Expenses: ${fmt(barChartData.points[hoveredIdx].expenses)} · Max Withdrawal (${
                      effectiveAssumptions.safeWithdrawalRatePct
                    }%): ${fmt(barChartData.points[hoveredIdx].maxWithdrawal)}`
                  : `Hover any year to compare income by person, expenses, and ${effectiveAssumptions.safeWithdrawalRatePct}% SWR capacity (${
                      isReal ? "today's dollars" : 'nominal dollars'
                    })`}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={capBarChartYAxis}
                onChange={(e) => setCapBarChartYAxis(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Cap Y-axis (125%)</span>
            </label>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${barChartData.width} ${barChartData.height}`}
              className="w-full min-w-[560px] h-auto select-none"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {/* Y Grid Lines */}
              {barChartData.yTicks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={barChartData.padL}
                    x2={barChartData.width - barChartData.padR}
                    y1={tick.y}
                    y2={tick.y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={barChartData.padL - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    {formatCompactAxis(tick.val, currency)}
                  </text>
                </g>
              ))}

              {/* FI Marker Vertical Line */}
              {barChartData.fiIdx >= 0 && (
                <g>
                  <line
                    x1={barChartData.groupCenter(barChartData.fiIdx)}
                    x2={barChartData.groupCenter(barChartData.fiIdx)}
                    y1={barChartData.padT}
                    y2={barChartData.baseY}
                    stroke="#dc2626"
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={barChartData.groupCenter(barChartData.fiIdx) + 5}
                    y={barChartData.padT + 12}
                    className="fill-red-600 dark:fill-red-400 text-[10px] font-semibold"
                  >
                    {isFiReachedNow || barChartData.fiIdx === 0
                      ? `FI · Now (${projection.rows[barChartData.fiIdx].year})`
                      : `FI · +${barChartData.fiIdx} yrs (${projection.projectedFiYear ?? projection.rows[barChartData.fiIdx].year})`}
                  </text>
                </g>
              )}

              {/* Grouped Bars per Year */}
              {barChartData.points.map((pt, i) => {
                const isHovered = hoveredIdx === i;
                const isDimmed = hoveredIdx !== null && !isHovered;
                const gx = barChartData.groupLeft(i);
                const xIncome = gx;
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
                    {pt.income > 0 && (() => {
                      let cursorY = barChartData.baseY;
                      const segs = pt.incomeSegments;
                      const scale = pt.income > barChartData.yMax ? barChartData.yMax / pt.income : 1;
                      return segs.map((seg, segIdx) => {
                        const rawH = (seg.value * scale / barChartData.yMax) * barChartData.innerH;
                        const segH = segIdx === 0 && segs.length === 1
                          ? barChartData.barHeight(seg.value)
                          : Math.max(0.75, rawH);
                        cursorY -= segH;
                        const clampedY = Math.max(barChartData.padT, cursorY);
                        const finalH = Math.max(0, clampedY === barChartData.padT ? cursorY + segH - barChartData.padT : segH);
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
                      });
                    })()}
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

              {/* X-Axis Labels (Year + Years from now) */}
              {xTickIndices.map((i) => {
                const r = projection.rows[i];
                return (
                  <g key={r.year}>
                    <text
                      x={barChartData.groupCenter(i)}
                      y={barChartData.height - 22}
                      textAnchor="middle"
                      className="fill-slate-600 dark:fill-slate-300 text-[11px] font-mono tabular-nums font-medium"
                    >
                      {r.year}
                    </text>
                    <text
                      x={barChartData.groupCenter(i)}
                      y={barChartData.height - 8}
                      textAnchor="middle"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                    >
                      {r.yearIndex === 0 ? 'Now' : `Yr ${r.yearIndex}`}
                    </text>
                  </g>
                );
              })}

              {/* Invisible Hover Hit Targets */}
              {barChartData.points.map((pt, i) => (
                <rect
                  key={pt.row.year}
                  x={barChartData.padL + i * barChartData.groupSlotW}
                  y={barChartData.padT}
                  width={Math.max(4, barChartData.groupSlotW)}
                  height={barChartData.innerH}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(i)}
                >
                  <title>
                    {`${formatYearOffsetLabel(pt.row.yearIndex)} (${pt.row.year}): Income ${fmt(
                      pt.income
                    )}${
                      pt.incomeSegments.length > 1
                        ? ` (${pt.incomeSegments.map((seg) => `${seg.label} ${fmt(seg.value)}`).join(', ')})`
                        : ''
                    }, Expenses ${fmt(pt.expenses)}, Max Withdrawal (${
                      effectiveAssumptions.safeWithdrawalRatePct
                    }% SWR) ${fmt(pt.maxWithdrawal)}`}
                  </title>
                </rect>
              ))}
            </svg>
          </div>

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              {barChartData.incomeSeries.length > 0 ? (
                barChartData.incomeSeries.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 inline-block rounded-xs"
                      style={{ backgroundColor: s.color }}
                    />
                    <span>{s.label} Income</span>
                  </span>
                ))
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
                <span>Max Withdrawal ({effectiveAssumptions.safeWithdrawalRatePct}% SWR)</span>
              </span>
              {barChartData.fiIdx >= 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
                  <span>
                    {isFiReachedNow || barChartData.fiIdx === 0
                      ? `FI · Now (${projection.rows[barChartData.fiIdx].year})`
                      : `FI · +${barChartData.fiIdx} yrs (${projection.projectedFiYear ?? projection.rows[barChartData.fiIdx].year})`}
                  </span>
                </span>
              )}
            </div>
            <span className="font-mono tabular-nums">
              {barChartData.hasClippedWithdrawal
                ? `Bars capped at ${formatCompactAxis(barChartData.yMax, currency)} · `
                : ''}
              X-axis: Year · Years from now
            </span>
          </div>
        </div>
      )}

        {/* Year-by-Year Financial Projection Table */}
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100">
              Year-by-Year Schedule ({isReal ? "Today's Dollars" : 'Nominal Dollars'})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click Income or Expenses values to inspect the calculation, or click a row to customize that year
            </p>
          </div>
          {projection.currentSavingsRatePct !== null && (
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
              Current savings rate: {projection.currentSavingsRatePct.toFixed(1)}%
            </span>
          )}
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
                const startVal = isReal ? r.startingPortfolioReal : r.startingPortfolioNominal;
                const incVal = isReal ? r.incomeReal : r.incomeNominal;
                const expVal = isReal ? r.expensesReal : r.expensesNominal;
                const growthVal = isReal ? r.investmentGrowthReal : r.investmentGrowthNominal;
                const endVal = isReal ? r.endingPortfolioReal : r.endingPortfolioNominal;
                const prevBal =
                  i === 0
                    ? isReal
                      ? r.startingPortfolioReal
                      : r.startingPortfolioNominal
                    : isReal
                    ? projection.rows[i - 1].endingPortfolioReal
                    : projection.rows[i - 1].endingPortfolioNominal;
                const changeAmount = endVal - prevBal;
                const changePct = prevBal > 0 ? (changeAmount / prevBal) * 100 : null;
                const isCurrentYear = r.year === currentYear;
                const isRetireYear = r.age === effectiveAssumptions.targetRetirementAge;
                const isFiYear = projection.projectedFiYear === r.year;

                return (
                  <tr
                    key={r.year}
                    onClick={() => handleOpenYearOverride(r)}
                    className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/40 cursor-pointer transition-colors ${
                      isCurrentYear
                        ? 'bg-blue-50/75 dark:bg-blue-950/35'
                        : isRetireYear
                        ? 'bg-emerald-50/45 dark:bg-emerald-950/20'
                        : isFiYear
                        ? 'bg-amber-50/45 dark:bg-amber-950/20'
                        : ''
                    }`}
                  >
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5 items-end">
                        <div className="flex items-center justify-end gap-1.5">
                          <span
                            className={
                              isCurrentYear
                                ? 'font-bold text-blue-700 dark:text-blue-300'
                                : 'font-semibold'
                            }
                          >
                            {r.year}
                          </span>
                          <span
                            className="text-slate-500 dark:text-slate-400"
                            title={
                              r.yearIndex === 0
                                ? 'Current year'
                                : `+${r.yearIndex} ${r.yearIndex === 1 ? 'year' : 'years'} from now`
                            }
                          >
                            · {r.spouseAge !== null ? `${r.age} / ${r.spouseAge}` : r.age}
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
                                <Flame className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0 fill-red-500/20" />
                                FI Reached
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap privacy-blur">
                      {fmtNum(startVal)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrillDownTarget({ year: r.year, metric: 'income' });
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
                          setDrillDownTarget({ year: r.year, metric: 'expenses' });
                        }}
                        aria-label={`Inspect ${r.year} expenses calculation (-${fmtNum(expVal)})`}
                        title={`Click to see how ${r.year} expenses were calculated`}
                        className="text-orange-600 dark:text-orange-400 font-medium hover:text-orange-700 dark:hover:text-orange-300 underline decoration-dotted decoration-orange-300 dark:decoration-orange-600 hover:decoration-orange-500 underline-offset-4 cursor-pointer font-mono tabular-nums"
                      >
                        -{fmtNum(expVal)}
                      </button>
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur ${
                        growthVal >= 0
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-rose-600 dark:text-rose-400 font-medium'
                      }`}
                    >
                      {growthVal >= 0 ? `+${fmtNum(growthVal)}` : `-${fmtNum(Math.abs(growthVal))}`}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap privacy-blur ${
                        r.shortfallNominal > 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {fmtNum(endVal)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur">
                      <div className="inline-flex items-center justify-end gap-1">
                        {changeAmount > 0 ? (
                          <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : changeAmount < 0 ? (
                          <ArrowDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                        ) : null}
                        <span
                          className={
                            changeAmount > 0
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : changeAmount < 0
                              ? 'text-rose-700 dark:text-rose-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {changeAmount > 0
                            ? `+${fmtNum(changeAmount)}`
                            : changeAmount < 0
                            ? `-${fmtNum(Math.abs(changeAmount))}`
                            : '0'}
                        </span>
                        {changePct !== null && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                            ({changePct >= 0 ? `+${changePct.toFixed(1)}%` : `${changePct.toFixed(1)}%`})
                          </span>
                        )}
                      </div>
                    </td>
                    {(() => {
                      const swrPct = effectiveAssumptions.safeWithdrawalRatePct;
                      const buffer = Math.max(0.25, swrPct * 0.1);
                      const wrColorClass =
                        r.withdrawalPct === null
                          ? 'text-slate-400 dark:text-slate-500'
                          : r.withdrawalPct <= swrPct - buffer
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : r.withdrawalPct <= swrPct + buffer
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-rose-600 dark:text-rose-400 font-medium';
                      const wrTitle =
                        r.withdrawalPct === null
                          ? undefined
                          : r.withdrawalPct <= swrPct - buffer
                          ? `Within ${swrPct}% SWR`
                          : r.withdrawalPct <= swrPct + buffer
                          ? `Borderline (${swrPct}% SWR target)`
                          : `Above ${swrPct}% SWR`;
                      return (
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap privacy-blur ${wrColorClass}`}
                          title={wrTitle}
                        >
                          {r.withdrawalPct !== null ? `${r.withdrawalPct.toFixed(1)}%` : '—'}
                        </td>
                      );
                    })()}
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <span className="inline-flex items-center justify-center text-slate-400 hover:text-blue-600">
                        <Edit3 className="w-3.5 h-3.5" />
                      </span>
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

      {activeSubTab === 'montecarlo' && (
        <FireModelingTab
          mode="montecarlo"
          fireDoc={fireDoc}
          effectiveAssumptions={effectiveAssumptions}
          effectiveStartingPortfolio={effectiveStartingPortfolio}
          deterministicProjection={projection}
          baseYear={currentYear}
          precomputedDerivedMix={derivedMix}
          precomputedMonteCarlo={monteCarlo}
          precomputedHistorical={historical}
          onUpdateModelingSettings={onUpdateModelingSettings}
          onGoToPortfolio={() => onGoToPortfolio('assets')}
        />
      )}

      {activeSubTab === 'backtesting' && (
        <FireModelingTab
          mode="backtesting"
          fireDoc={fireDoc}
          effectiveAssumptions={effectiveAssumptions}
          effectiveStartingPortfolio={effectiveStartingPortfolio}
          deterministicProjection={projection}
          baseYear={currentYear}
          precomputedDerivedMix={derivedMix}
          precomputedMonteCarlo={monteCarlo}
          precomputedHistorical={historical}
          onUpdateModelingSettings={onUpdateModelingSettings}
          onGoToPortfolio={() => onGoToPortfolio('assets')}
        />
      )}

      {/* Income & Expenses Calculation Drill-Down Sheet */}
      <FireProjectionDrillDownSheet
        row={drillDownRow}
        metric={drillDownTarget?.metric ?? 'income'}
        breakdown={drillDownBreakdown}
        isReal={isReal}
        currency={currency}
        canPrevYear={drillDownIdx > 0}
        canNextYear={drillDownIdx >= 0 && drillDownIdx < projection.rows.length - 1}
        onStepYear={(delta) => {
          if (drillDownIdx < 0 || !drillDownTarget) return;
          const nextRow = projection.rows[drillDownIdx + delta];
          if (nextRow) {
            setDrillDownTarget({ year: nextRow.year, metric: drillDownTarget.metric });
          }
        }}
        onSelectMetric={(metric) => {
          if (!drillDownTarget) return;
          setDrillDownTarget({ year: drillDownTarget.year, metric });
        }}
        onClose={() => setDrillDownTarget(null)}
        onEditYearOverride={handleOpenYearOverride}
        onGoToIncome={onGoToIncome}
        onGoToExpenses={onGoToExpenses}
      />

      {/* Year Override Modal */}
      {editingYearRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-black/65 backdrop-blur-[1px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingYearRow(null);
          }}
        >
          <div className="w-full max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-50 truncate">
                  Customize Year {editingYearRow.year} (Age {editingYearRow.age})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Override income or expenses in today&apos;s dollars; leave blank to use baseline
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingYearRow(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-5 bg-slate-50/50 dark:bg-[#11161A] space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Annual Income Override (Today&apos;s $)
                </span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={ovIncome}
                  onChange={(e) => setOvIncome(e.target.value)}
                  placeholder={`Baseline: ${Math.round(editingYearRow.incomeReal)}`}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Annual Expenses Override (Today&apos;s $)
                </span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={ovExpenses}
                  onChange={(e) => setOvExpenses(e.target.value)}
                  placeholder={`Baseline: ${Math.round(editingYearRow.expensesReal)}`}
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Note
                </span>
                <input
                  type="text"
                  value={ovNote}
                  onChange={(e) => setOvNote(e.target.value)}
                  placeholder="e.g. Sabbatical year, home renovation"
                  className="w-full min-h-[38px] bg-white dark:bg-[#1B2329] border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                />
              </label>
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#161D22] shrink-0">
              {yearOverrides[editingYearRow.year] ? (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateYearOverride(editingYearRow.year, null);
                    setEditingYearRow(null);
                  }}
                  className="min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                >
                  Clear override
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setEditingYearRow(null)}
                  className="min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveYearOverride}
                  className="min-h-[34px] px-4 py-1.5 rounded-xl text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer shrink-0"
                >
                  Save Year
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Horizon Age Info Popout Modal */}
      {showHorizonHelp && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="horizon-age-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowHorizonHelp(false);
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-lg`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <Hourglass className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="horizon-age-modal-title" className={MODAL_TITLE}>
                    About Horizon Age
                  </h3>
                  <p className={MODAL_SUBTITLE}>
                    Shared end age across Overview, Basic, Monte Carlo, and Back Testing
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHorizonHelp(false)}
                aria-label="Close Horizon Age explanation"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`${MODAL_BODY} space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
              <p>
                Horizon Age sets the final age your portfolio must support—currently{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  Age {displayedHorizonAge} ({horizonYear})
                </span>
                , spanning{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {horizonSpanYears} years
                </span>{' '}
                from today.
              </p>
              <p>
                Increasing Horizon Age tests a longer retirement (protecting against longevity risk), while keeping all four models synchronized to the exact same finish line.
              </p>
              <p>
                Horizon Age cannot be set below your target retirement age (Age{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {minHorizonAge}
                </span>
                ).
              </p>
            </div>

            <div className={MODAL_FOOTER}>
              <span />
              <button
                type="button"
                onClick={() => setShowHorizonHelp(false)}
                className={MODAL_PRIMARY_BTN}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
