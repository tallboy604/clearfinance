import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  Banknote,
  ChartScatter,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Edit3,
  Flame,
  History,
  Hourglass,
  Info,
  Landmark,
  Lock,
  Minus,
  PieChart,
  Plus,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Table2,
  TrendingUp,
  Unlock,
  X,
} from 'lucide-react';
import {
  FireAssumptions,
  FireDocument,
  FireIncomeWorksheet,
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
import { NumericInput } from './NumericInput';
import { PersonIcon } from './PersonBadge';
import { evaluateBasicArithmetic } from '../utils/mathEval';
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
  { id: 'montecarlo', label: 'Monte Carlo', icon: ChartScatter },
  { id: 'backtesting', label: 'Back Testing', shortLabel: 'Backtest', icon: History },
];

interface FireProjectionViewProps {
  fireDoc: FireDocument;
  portfolioBalance: number;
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
  onUpdateYearOverride: (year: number, override: FireYearOverride | null) => void;
  onGoToPortfolio: (subTab?: 'overview' | 'assets' | 'valuations') => void;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
  onGoToExpenses?: () => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  checklistProgress?: { completed: number; total: number; isCoreComplete: boolean; summaryText?: string };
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
  portfolioAsOfDate,
  cashflowAnnualSummary,
  onUpdateAssumptions,
  onUpdateModelingSettings,
  onUpdateIncomeWorksheet,
  onUpdateYearOverride,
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
  const isEmptyPlan =
    effectiveStartingPortfolio <= 0 && effectiveAssumptions.annualExpenses <= 0;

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
  const customMixRawSum =
    modelingSettings.customEquityPct +
    modelingSettings.customBondPct +
    modelingSettings.customCashPct;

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
  const [activeControlInfo, setActiveControlInfo] = useState<
    | 'horizonAge'
    | 'startingBalance'
    | 'annualIncome'
    | 'annualExpenses'
    | 'swr'
    | 'dollarBasis'
    | 'assetMix'
    | null
  >(null);
  const [activeModelInfo, setActiveModelInfo] = useState<
    'basic' | 'trinity' | 'montecarlo' | 'backtesting' | null
  >(null);
  const [isModelsDetailOpen, setIsModelsDetailOpen] = useState(false);
  const [draftSwr, setDraftSwr] = useState(effectiveAssumptions.safeWithdrawalRatePct);
  const [startingBalanceDraft, setStartingBalanceDraft] = useState<string>(
    effectiveAssumptions.startingPortfolioOverride !== null
      ? String(Math.round(effectiveAssumptions.startingPortfolioOverride))
      : ''
  );
  const [isStartingBalanceFocused, setIsStartingBalanceFocused] = useState(false);

  const incomeUsesOverrideOnly = sources.hasEmploymentWorksheet || sources.incomeOverridden;
  const expensesUsesOverrideOnly = sources.hasExpenseWorksheet || sources.expensesOverridden;

  const getInitialIncomeDraft = () => {
    if (sources.hasEmploymentWorksheet) {
      return assumptions.annualIncomeOverride !== null && assumptions.annualIncomeOverride !== undefined
        ? String(Math.round(assumptions.annualIncomeOverride))
        : '';
    }
    const raw =
      assumptions.annualIncomeOverride !== null && assumptions.annualIncomeOverride !== undefined
        ? assumptions.annualIncomeOverride
        : assumptions.annualIncome;
    return raw > 0 ? String(Math.round(raw)) : '';
  };

  const getInitialExpensesDraft = () => {
    if (sources.hasExpenseWorksheet) {
      return assumptions.annualExpensesOverride !== null && assumptions.annualExpensesOverride !== undefined
        ? String(Math.round(assumptions.annualExpensesOverride))
        : '';
    }
    const raw =
      assumptions.annualExpensesOverride !== null && assumptions.annualExpensesOverride !== undefined
        ? assumptions.annualExpensesOverride
        : assumptions.annualExpenses;
    return raw > 0 ? String(Math.round(raw)) : '';
  };

  const [annualIncomeDraft, setAnnualIncomeDraft] = useState<string>(getInitialIncomeDraft);
  const [isAnnualIncomeFocused, setIsAnnualIncomeFocused] = useState(false);
  const [annualExpensesDraft, setAnnualExpensesDraft] = useState<string>(getInitialExpensesDraft);
  const [isAnnualExpensesFocused, setIsAnnualExpensesFocused] = useState(false);

  useEffect(() => {
    setDraftSwr(effectiveAssumptions.safeWithdrawalRatePct);
  }, [effectiveAssumptions.safeWithdrawalRatePct]);

  useEffect(() => {
    if (isStartingBalanceFocused) return;
    setStartingBalanceDraft(
      effectiveAssumptions.startingPortfolioOverride !== null
        ? String(Math.round(effectiveAssumptions.startingPortfolioOverride))
        : ''
    );
  }, [effectiveAssumptions.startingPortfolioOverride, isStartingBalanceFocused]);

  useEffect(() => {
    if (isAnnualIncomeFocused) return;
    if (sources.hasEmploymentWorksheet) {
      setAnnualIncomeDraft(
        assumptions.annualIncomeOverride !== null && assumptions.annualIncomeOverride !== undefined
          ? String(Math.round(assumptions.annualIncomeOverride))
          : ''
      );
    } else {
      const raw =
        assumptions.annualIncomeOverride !== null && assumptions.annualIncomeOverride !== undefined
          ? assumptions.annualIncomeOverride
          : assumptions.annualIncome;
      setAnnualIncomeDraft(raw > 0 ? String(Math.round(raw)) : '');
    }
  }, [
    assumptions.annualIncome,
    assumptions.annualIncomeOverride,
    isAnnualIncomeFocused,
    sources.hasEmploymentWorksheet,
  ]);

  useEffect(() => {
    if (isAnnualExpensesFocused) return;
    if (sources.hasExpenseWorksheet) {
      setAnnualExpensesDraft(
        assumptions.annualExpensesOverride !== null && assumptions.annualExpensesOverride !== undefined
          ? String(Math.round(assumptions.annualExpensesOverride))
          : ''
      );
    } else {
      const raw =
        assumptions.annualExpensesOverride !== null && assumptions.annualExpensesOverride !== undefined
          ? assumptions.annualExpensesOverride
          : assumptions.annualExpenses;
      setAnnualExpensesDraft(raw > 0 ? String(Math.round(raw)) : '');
    }
  }, [
    assumptions.annualExpenses,
    assumptions.annualExpensesOverride,
    isAnnualExpensesFocused,
    sources.hasExpenseWorksheet,
  ]);

  const commitStartingBalanceOverride = (raw: string) => {
    const cleaned = raw.replace(/[$,\s]/g, '').trim();
    if (cleaned === '') {
      setStartingBalanceDraft('');
      if (effectiveAssumptions.startingPortfolioOverride !== null) {
        onUpdateAssumptions(
          (prev) => ({ ...prev, startingPortfolioOverride: null }),
          'Reset Starting Balance to live portfolio'
        );
      }
      return;
    }
    const evalRes = evaluateBasicArithmetic(cleaned);
    if (evalRes.hasUnsupportedSyntax || evalRes.value === null || !Number.isFinite(evalRes.value)) {
      setStartingBalanceDraft(
        effectiveAssumptions.startingPortfolioOverride !== null
          ? String(Math.round(effectiveAssumptions.startingPortfolioOverride))
          : ''
      );
      return;
    }
    const next = Math.max(0, Math.round(evalRes.value));
    setStartingBalanceDraft(String(next));
    if (effectiveAssumptions.startingPortfolioOverride !== next) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, startingPortfolioOverride: next }),
        `Set Starting Balance override to ${fmt(next)}`
      );
    }
  };

  const resetStartingBalanceOverride = () => {
    setStartingBalanceDraft('');
    onUpdateAssumptions(
      (prev) => ({ ...prev, startingPortfolioOverride: null }),
      'Reset Starting Balance to live portfolio'
    );
  };

  const commitAnnualIncomeInput = (raw: string) => {
    const cleaned = raw.replace(/[$,\s]/g, '').trim();
    if (cleaned === '') {
      setAnnualIncomeDraft('');
      if (incomeUsesOverrideOnly) {
        if (assumptions.annualIncomeOverride !== null) {
          onUpdateAssumptions(
            (prev) => ({ ...prev, annualIncomeOverride: null }),
            'Reset Annual Income override'
          );
        }
      } else if (assumptions.annualIncome !== 0) {
        onUpdateAssumptions(
          (prev) => ({ ...prev, annualIncome: 0 }),
          'Set baseline Annual Income to $0'
        );
      }
      return;
    }
    const evalRes = evaluateBasicArithmetic(cleaned);
    if (evalRes.hasUnsupportedSyntax || evalRes.value === null || !Number.isFinite(evalRes.value)) {
      setAnnualIncomeDraft(getInitialIncomeDraft());
      return;
    }
    const next = Math.max(0, Math.round(evalRes.value));
    setAnnualIncomeDraft(sources.hasEmploymentWorksheet || next > 0 ? String(next) : '');
    if (sources.hasEmploymentWorksheet || sources.incomeOverridden) {
      if (assumptions.annualIncomeOverride !== next) {
        onUpdateAssumptions(
          (prev) => ({ ...prev, annualIncomeOverride: next }),
          `Set Annual Income override to ${fmt(next)}`
        );
      }
    } else if (assumptions.annualIncome !== next) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, annualIncome: next }),
        `Set Annual Income to ${fmt(next)}`
      );
    }
  };

  const resetAnnualIncomeOverride = () => {
    setAnnualIncomeDraft(
      sources.hasEmploymentWorksheet
        ? ''
        : assumptions.annualIncome > 0
        ? String(Math.round(assumptions.annualIncome))
        : ''
    );
    onUpdateAssumptions(
      (prev) => ({ ...prev, annualIncomeOverride: null }),
      'Reset Annual Income override'
    );
  };

  const commitAnnualExpensesInput = (raw: string) => {
    const cleaned = raw.replace(/[$,\s]/g, '').trim();
    if (cleaned === '') {
      setAnnualExpensesDraft('');
      if (expensesUsesOverrideOnly) {
        if (assumptions.annualExpensesOverride !== null) {
          onUpdateAssumptions(
            (prev) => ({ ...prev, annualExpensesOverride: null }),
            'Reset Annual Expenses override'
          );
        }
      } else if (assumptions.annualExpenses !== 0) {
        onUpdateAssumptions(
          (prev) => ({ ...prev, annualExpenses: 0 }),
          'Set baseline Annual Expenses to $0'
        );
      }
      return;
    }
    const evalRes = evaluateBasicArithmetic(cleaned);
    if (evalRes.hasUnsupportedSyntax || evalRes.value === null || !Number.isFinite(evalRes.value)) {
      setAnnualExpensesDraft(getInitialExpensesDraft());
      return;
    }
    const next = Math.max(0, Math.round(evalRes.value));
    setAnnualExpensesDraft(sources.hasExpenseWorksheet || next > 0 ? String(next) : '');
    if (sources.hasExpenseWorksheet || sources.expensesOverridden) {
      if (assumptions.annualExpensesOverride !== next) {
        onUpdateAssumptions(
          (prev) => ({ ...prev, annualExpensesOverride: next }),
          `Set Annual Expenses override to ${fmt(next)}`
        );
      }
    } else if (assumptions.annualExpenses !== next) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, annualExpenses: next }),
        `Set Annual Expenses to ${fmt(next)}`
      );
    }
  };

  const resetAnnualExpensesOverride = () => {
    setAnnualExpensesDraft(
      sources.hasExpenseWorksheet
        ? ''
        : assumptions.annualExpenses > 0
        ? String(Math.round(assumptions.annualExpenses))
        : ''
    );
    onUpdateAssumptions(
      (prev) => ({ ...prev, annualExpensesOverride: null }),
      'Reset Annual Expenses override'
    );
  };

  useEffect(() => {
    if (!activeControlInfo && !activeModelInfo && !isModelsDetailOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveControlInfo(null);
        setActiveModelInfo(null);
        setIsModelsDetailOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeModelInfo, activeControlInfo, isModelsDetailOpen]);

  const updateHorizonAge = (nextAge: number) => {
    if (!Number.isFinite(nextAge)) return;
    const clamped = Math.max(minHorizonAge, Math.min(120, Math.round(nextAge)));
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
    if (activeSubTab !== 'overview' || hasCelebratedRef.current || isEmptyPlan) return;
    const sessionKey = 'clearfire_horizon_overview_celebrated_v1';
    try {
      if (window.sessionStorage.getItem(sessionKey) === '1') {
        hasCelebratedRef.current = true;
        return;
      }
      window.sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Fall back to in-memory ref guard when sessionStorage is unavailable
    }
    hasCelebratedRef.current = true;
    setCelebrationKey((k) => k + 1);
    setShowCelebration(true);
  }, [activeSubTab, isEmptyPlan]);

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
      totalIncomeEarned,
      portfolioGrowth,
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
    const width = 920;
    const height = 280;
    const padL = 56;
    const padR = 18;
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

    const xStep = Math.max(1, Math.ceil(rows.length / 9));
    const xTicks: number[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      if (i === 0 || i === rows.length - 1 || (i % xStep === 0 && rows.length - 1 - i >= Math.ceil(xStep * 0.55))) {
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
    const groupPad = Math.min(10, Math.max(2, groupSlotW * 0.28));
    const usableGroupW = Math.min(34, Math.max(4, groupSlotW - groupPad));
    const barGap = usableGroupW >= 12 ? 1.2 : usableGroupW >= 7 ? 0.6 : 0.25;
    const barW = Math.min(9.5, Math.max(1.2, (usableGroupW - barGap * 2) / 3));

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

  return (
    <div className="space-y-4">
      <FiCelebration
        active={showCelebration}
        triggerKey={celebrationKey}
        onComplete={() => setShowCelebration(false)}
      />

      {/* Header Row */}
      <div>
        <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
          Life Horizon Projection
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl leading-relaxed">
          Project your financial trajectory using the defacto methodologies: Monte Carlo simulation, back testing using a century of past economic data, and the Trinity study (4% rule). Or, map out your own planned income streams, expenses and experiment with your own expectations for inflation and market returns.{' '}
          <button
            type="button"
            onClick={() => setIsModelsDetailOpen(true)}
            className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer whitespace-nowrap"
          >
            More detail
          </button>
        </p>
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
                  {checklistProgress.summaryText
                    ? checklistProgress.summaryText
                    : 'Gather your T4s, bank/investment balances, and credit card statements, then follow the setup checklist'}{' '}
                  (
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

      {/* Cohesive Projection Parameters: Horizon Age, Starting Balance, Income, Expenses, SWR, Dollar Basis, and Asset Mix */}
      {!isControlsExpanded ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-2xs">
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3.5 sm:gap-y-1 text-[11px] sm:text-xs leading-tight min-w-0 flex-1">
            {/* Metric 1: Horizon */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <Hourglass className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Horizon</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
                {displayedHorizonAge}
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                ({horizonYear} · {horizonSpanYears} yrs)
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 2: Starting Balance */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <Landmark
                className={`w-3 h-3 shrink-0 ${
                  effectiveAssumptions.startingPortfolioOverride !== null
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-sky-600 dark:text-sky-400'
                }`}
                aria-hidden="true"
              />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Start</span>
              <span
                className={`font-semibold font-mono tabular-nums truncate privacy-blur sm:hidden ${
                  effectiveAssumptions.startingPortfolioOverride !== null
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCompactAxis(effectiveStartingPortfolio, currency)}
              </span>
              <span
                className={`hidden sm:inline font-semibold font-mono tabular-nums truncate privacy-blur ${
                  effectiveAssumptions.startingPortfolioOverride !== null
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {fmt(effectiveStartingPortfolio)}
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
                ({effectiveAssumptions.startingPortfolioOverride !== null ? 'custom' : 'live'})
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 3: Annual Income */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <Banknote
                className={`w-3 h-3 shrink-0 ${
                  sources.incomeOverridden
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
                aria-hidden="true"
              />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Income</span>
              <span
                className={`font-semibold font-mono tabular-nums truncate privacy-blur sm:hidden ${
                  sources.incomeOverridden
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCompactAxis(effectiveAssumptions.annualIncome, currency)}
              </span>
              <span
                className={`hidden sm:inline font-semibold font-mono tabular-nums truncate privacy-blur ${
                  sources.incomeOverridden
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {fmt(effectiveAssumptions.annualIncome)}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 4: Annual Expenses */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <ReceiptText
                className={`w-3 h-3 shrink-0 ${
                  sources.expensesOverridden
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
                aria-hidden="true"
              />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Expenses</span>
              <span
                className={`font-semibold font-mono tabular-nums truncate privacy-blur sm:hidden ${
                  sources.expensesOverridden
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatCompactAxis(effectiveAssumptions.annualExpenses, currency)}
              </span>
              <span
                className={`hidden sm:inline font-semibold font-mono tabular-nums truncate privacy-blur ${
                  sources.expensesOverridden
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {fmt(effectiveAssumptions.annualExpenses)}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 5: SWR */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">SWR</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}%
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums privacy-blur">
                ({fmt(currentMaxWithdrawal)}/yr)
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 6: Dollar Basis */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <SlidersHorizontal className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Basis</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate sm:hidden">
                {isReal ? "Today's $" : 'Nominal'}
              </span>
              <span className="hidden sm:inline font-semibold text-slate-900 dark:text-slate-100 truncate">
                {isReal ? "Today's Dollars" : 'Future Nominal'}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

            {/* Metric 7: Asset Mix */}
            <div className="flex items-center gap-1 min-w-0 truncate col-span-2 sm:col-span-1">
              {modelingSettings.usePortfolioMix ? (
                <Lock className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              ) : (
                <Unlock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Mix</span>
              <span
                className={`font-semibold font-mono tabular-nums truncate ${
                  !modelingSettings.usePortfolioMix
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {effectiveWeights.equityPct.toFixed(0)}/{effectiveWeights.bondPct.toFixed(0)}/{effectiveWeights.cashPct.toFixed(0)}
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
                ({modelingSettings.usePortfolioMix ? 'portfolio' : 'custom'})
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsControlsExpanded(true)}
            aria-expanded={false}
            aria-label="Adjust Projection Parameters"
            className="min-h-[30px] px-2 sm:px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="sm:hidden">Edit</span>
            <span className="hidden sm:inline">Adjust Settings</span>
            <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161D22] border border-blue-200 dark:border-blue-900/60 rounded-2xl p-2.5 sm:p-4 space-y-2 sm:space-y-3.5 shadow-sm transition-all">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2 sm:pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                  Projection Parameters
                </h3>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Shared assumptions across Overview, Basic, Monte Carlo, and Back Testing
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
              {cashflowAnnualSummary &&
                (!sources.hasExpenseWorksheet || !sources.hasEmploymentWorksheet) && (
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
                    className="min-h-[28px] sm:min-h-[30px] px-2 sm:px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-blue-700 dark:text-blue-300 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span className="sm:hidden">Sync {cashflowAnnualSummary.year}</span>
                    <span className="hidden sm:inline">Sync {cashflowAnnualSummary.year} Cashflow</span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => setIsControlsExpanded(false)}
                aria-expanded={true}
                className="min-h-[28px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Done</span>
                <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
            {/* 1. Horizon Age Input Box */}
            <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-1 sm:gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label htmlFor="horizon-age-input" className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate">
                      <Hourglass className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate">Horizon Age</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('horizonAge')}
                      aria-label="About Horizon Age"
                      title="About Horizon Age"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    Min Age {minHorizonAge}
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Age portfolio must support through
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    disabled={displayedHorizonAge <= minHorizonAge}
                    onClick={() => updateHorizonAge(displayedHorizonAge - 1)}
                    aria-label="Decrease horizon age"
                    className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <NumericInput
                    id="horizon-age-input"
                    value={displayedHorizonAge}
                    min={minHorizonAge}
                    max={120}
                    step={1}
                    noPrivacy
                    onChange={(val) => updateHorizonAge(Math.round(val))}
                    className="flex-1 min-w-0 sm:min-w-[60px]"
                    inputClassName="h-8 sm:h-9 text-center rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    disabled={displayedHorizonAge >= 120}
                    onClick={() => updateHorizonAge(displayedHorizonAge + 1)}
                    aria-label="Increase horizon age"
                    className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate">
                  <span className="sm:hidden">{horizonYear} · {horizonSpanYears} yrs</span>
                  <span className="hidden sm:inline">Year {horizonYear} · {horizonSpanYears}-yr timeline</span>
                </p>
              </div>
            </div>

            {/* 2. Starting Balance Input Box (optional override) */}
            <div
              className={`border rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0 ${
                effectiveAssumptions.startingPortfolioOverride !== null
                  ? 'bg-amber-50/55 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-800/80'
                  : 'bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 sm:gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label
                      htmlFor="starting-balance-override-input"
                      className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate"
                    >
                      <Landmark className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span className="sm:hidden truncate">Start Bal.</span>
                      <span className="hidden sm:inline">Starting Balance</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('startingBalance')}
                      aria-label="About Starting Balance"
                      title="About Starting Balance"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  {effectiveAssumptions.startingPortfolioOverride !== null ? (
                    <button
                      type="button"
                      onClick={resetStartingBalanceOverride}
                      className="text-[10px] sm:text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 sm:gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                      Live portfolio
                    </span>
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Optional override for all models
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                <div className="relative">
                  <input
                    id="starting-balance-override-input"
                    type="text"
                    inputMode="decimal"
                    placeholder={fmt(portfolioBalance)}
                    value={startingBalanceDraft}
                    onFocus={() => setIsStartingBalanceFocused(true)}
                    onChange={(e) => {
                      const nextRaw = e.target.value;
                      setStartingBalanceDraft(nextRaw);
                      const cleaned = nextRaw.replace(/[$,\s]/g, '').trim();
                      if (cleaned === '') {
                        return;
                      }
                      const res = evaluateBasicArithmetic(cleaned);
                      if (!res.isExpression && !res.hasUnsupportedSyntax && res.value !== null && res.value >= 0) {
                        onUpdateAssumptions(
                          (prev) => ({ ...prev, startingPortfolioOverride: Math.round(res.value!) }),
                          `Set Starting Balance override to ${fmt(Math.round(res.value!))}`
                        );
                      }
                    }}
                    onBlur={() => {
                      setIsStartingBalanceFocused(false);
                      commitStartingBalanceOverride(startingBalanceDraft);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const res = evaluateBasicArithmetic(startingBalanceDraft.replace(/[$,\s]/g, '').trim());
                        if (res.isExpression) {
                          e.preventDefault();
                          commitStartingBalanceOverride(startingBalanceDraft);
                          return;
                        }
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full h-8 sm:h-9 px-2 sm:px-3 text-right bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl font-mono tabular-nums font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-600/30 privacy-blur"
                  />
                  {(() => {
                    if (!isStartingBalanceFocused) return null;
                    const cleaned = startingBalanceDraft.replace(/[$,\s]/g, '').trim();
                    const evalRes = evaluateBasicArithmetic(cleaned);
                    if (!evalRes.isExpression) return null;
                    const previewVal = evalRes.value !== null ? Math.max(0, Math.round(evalRes.value)) : null;
                    return (
                      <div
                        aria-live="polite"
                        className={`absolute right-0 top-full mt-1 z-30 pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums shadow-md border ${
                          evalRes.hasUnsupportedSyntax
                            ? 'bg-amber-50 dark:bg-amber-950/95 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                            : previewVal !== null
                            ? 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900 privacy-blur'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {evalRes.hasUnsupportedSyntax
                          ? 'Use + - * / only'
                          : previewVal !== null
                          ? `= ${previewVal.toLocaleString()}`
                          : '…'}
                      </div>
                    );
                  })()}
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
                  <span className="sm:hidden">
                    {effectiveAssumptions.startingPortfolioOverride !== null
                      ? `Live ${formatCompactAxis(portfolioBalance, currency)}`
                      : `Live portfolio`}
                  </span>
                  <span className="hidden sm:inline">
                    {effectiveAssumptions.startingPortfolioOverride !== null
                      ? `Custom override · Live ${fmt(portfolioBalance)}`
                      : `Synced from Portfolio (${fmt(portfolioBalance)})`}
                  </span>
                </p>
              </div>
            </div>

            {/* 3. Annual Income Input Box */}
            <div
              className={`border rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0 ${
                sources.incomeOverridden
                  ? 'bg-amber-50/55 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-800/80'
                  : 'bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 sm:gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label
                      htmlFor="annual-income-control-input"
                      className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate"
                    >
                      <Banknote className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="sm:hidden truncate">Income</span>
                      <span className="hidden sm:inline">Annual Income</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('annualIncome')}
                      aria-label="About Annual Income"
                      title="About Annual Income"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  {sources.incomeOverridden ? (
                    <button
                      type="button"
                      onClick={resetAnnualIncomeOverride}
                      className="text-[10px] sm:text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 sm:gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    onGoToIncome && (
                      <button
                        type="button"
                        onClick={() => onGoToIncome('employment')}
                        className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                      >
                        <span className="sm:hidden">{sources.hasEmploymentWorksheet ? 'Sheet' : 'Add'}</span>
                        <span className="hidden sm:inline">{sources.hasEmploymentWorksheet ? 'Income Sheet' : 'Add Sheet'}</span>
                      </button>
                    )
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {sources.hasEmploymentWorksheet
                    ? 'Annual employment income (or override)'
                    : 'Pre-retirement gross annual income'}
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                <div className="relative">
                  <input
                    id="annual-income-control-input"
                    type="text"
                    inputMode="decimal"
                    placeholder={fmt(sources.hasEmploymentWorksheet ? sources.normalAnnualIncome : 0)}
                    value={annualIncomeDraft}
                    onFocus={() => setIsAnnualIncomeFocused(true)}
                    onChange={(e) => {
                      const nextRaw = e.target.value;
                      setAnnualIncomeDraft(nextRaw);
                      const cleaned = nextRaw.replace(/[$,\s]/g, '').trim();
                      if (cleaned === '') {
                        return;
                      }
                      const res = evaluateBasicArithmetic(cleaned);
                      if (!res.isExpression && !res.hasUnsupportedSyntax && res.value !== null && res.value >= 0) {
                        const next = Math.round(res.value);
                        if (sources.hasEmploymentWorksheet || sources.incomeOverridden) {
                          onUpdateAssumptions(
                            (prev) => ({ ...prev, annualIncomeOverride: next }),
                            `Set Annual Income override to ${fmt(next)}`
                          );
                        } else {
                          onUpdateAssumptions(
                            (prev) => ({ ...prev, annualIncome: next }),
                            `Set Annual Income to ${fmt(next)}`
                          );
                        }
                      }
                    }}
                    onBlur={() => {
                      setIsAnnualIncomeFocused(false);
                      commitAnnualIncomeInput(annualIncomeDraft);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const res = evaluateBasicArithmetic(annualIncomeDraft.replace(/[$,\s]/g, '').trim());
                        if (res.isExpression) {
                          e.preventDefault();
                          commitAnnualIncomeInput(annualIncomeDraft);
                          return;
                        }
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full h-8 sm:h-9 px-2 sm:px-3 text-right bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl font-mono tabular-nums font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-600/30 privacy-blur"
                  />
                  {(() => {
                    if (!isAnnualIncomeFocused) return null;
                    const cleaned = annualIncomeDraft.replace(/[$,\s]/g, '').trim();
                    const evalRes = evaluateBasicArithmetic(cleaned);
                    if (!evalRes.isExpression) return null;
                    const previewVal = evalRes.value !== null ? Math.max(0, Math.round(evalRes.value)) : null;
                    return (
                      <div
                        aria-live="polite"
                        className={`absolute right-0 top-full mt-1 z-30 pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums shadow-md border ${
                          evalRes.hasUnsupportedSyntax
                            ? 'bg-amber-50 dark:bg-amber-950/95 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                            : previewVal !== null
                            ? 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900 privacy-blur'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {evalRes.hasUnsupportedSyntax
                          ? 'Use + - * / only'
                          : previewVal !== null
                          ? `= ${previewVal.toLocaleString()}`
                          : '…'}
                      </div>
                    );
                  })()}
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
                  <span className="sm:hidden">
                    {sources.incomeOverridden
                      ? `Sheet ${formatCompactAxis(sources.normalAnnualIncome, currency)}`
                      : sources.incomeFromEmployment
                      ? `${sources.activeEmploymentCount} stream${sources.activeEmploymentCount === 1 ? '' : 's'} · ${effectiveAssumptions.incomeGrowthRatePct.toFixed(1)}%`
                      : `${effectiveAssumptions.incomeGrowthRatePct.toFixed(1)}%/yr growth`}
                  </span>
                  <span className="hidden sm:inline">
                    {sources.incomeOverridden
                      ? `Custom override · Sheet ${fmt(sources.normalAnnualIncome)}`
                      : sources.incomeFromEmployment
                      ? `Synced from ${sources.activeEmploymentCount} stream${sources.activeEmploymentCount === 1 ? '' : 's'} · ${effectiveAssumptions.incomeGrowthRatePct.toFixed(1)}%/yr`
                      : `Direct baseline · ${effectiveAssumptions.incomeGrowthRatePct.toFixed(1)}%/yr growth`}
                  </span>
                </p>
              </div>
            </div>

            {/* 4. Annual Expenses Input Box */}
            <div
              className={`border rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0 ${
                sources.expensesOverridden
                  ? 'bg-amber-50/55 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-800/80'
                  : 'bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 sm:gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label
                      htmlFor="annual-expenses-control-input"
                      className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate"
                    >
                      <ReceiptText className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span className="sm:hidden truncate">Expenses</span>
                      <span className="hidden sm:inline">Annual Expenses</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('annualExpenses')}
                      aria-label="About Annual Expenses"
                      title="About Annual Expenses"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  {sources.expensesOverridden ? (
                    <button
                      type="button"
                      onClick={resetAnnualExpensesOverride}
                      className="text-[10px] sm:text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:underline inline-flex items-center gap-0.5 sm:gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                      <span>Reset</span>
                    </button>
                  ) : (
                    onGoToExpenses && (
                      <button
                        type="button"
                        onClick={onGoToExpenses}
                        className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                      >
                        <span className="sm:hidden">{sources.hasExpenseWorksheet ? 'Sheet' : 'Add'}</span>
                        <span className="hidden sm:inline">{sources.hasExpenseWorksheet ? 'Expense Sheet' : 'Add Sheet'}</span>
                      </button>
                    )
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {sources.hasExpenseWorksheet
                    ? 'Annual living spend (or override)'
                    : "Annual spending budget (today's $)"}
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                <div className="relative">
                  <input
                    id="annual-expenses-control-input"
                    type="text"
                    inputMode="decimal"
                    placeholder={fmt(sources.hasExpenseWorksheet ? sources.normalAnnualExpenses : 0)}
                    value={annualExpensesDraft}
                    onFocus={() => setIsAnnualExpensesFocused(true)}
                    onChange={(e) => {
                      const nextRaw = e.target.value;
                      setAnnualExpensesDraft(nextRaw);
                      const cleaned = nextRaw.replace(/[$,\s]/g, '').trim();
                      if (cleaned === '') {
                        return;
                      }
                      const res = evaluateBasicArithmetic(cleaned);
                      if (!res.isExpression && !res.hasUnsupportedSyntax && res.value !== null && res.value >= 0) {
                        const next = Math.round(res.value);
                        if (sources.hasExpenseWorksheet || sources.expensesOverridden) {
                          onUpdateAssumptions(
                            (prev) => ({ ...prev, annualExpensesOverride: next }),
                            `Set Annual Expenses override to ${fmt(next)}`
                          );
                        } else {
                          onUpdateAssumptions(
                            (prev) => ({ ...prev, annualExpenses: next }),
                            `Set Annual Expenses to ${fmt(next)}`
                          );
                        }
                      }
                    }}
                    onBlur={() => {
                      setIsAnnualExpensesFocused(false);
                      commitAnnualExpensesInput(annualExpensesDraft);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const res = evaluateBasicArithmetic(annualExpensesDraft.replace(/[$,\s]/g, '').trim());
                        if (res.isExpression) {
                          e.preventDefault();
                          commitAnnualExpensesInput(annualExpensesDraft);
                          return;
                        }
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full h-8 sm:h-9 px-2 sm:px-3 text-right bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl font-mono tabular-nums font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-blue-600/30 privacy-blur"
                  />
                  {(() => {
                    if (!isAnnualExpensesFocused) return null;
                    const cleaned = annualExpensesDraft.replace(/[$,\s]/g, '').trim();
                    const evalRes = evaluateBasicArithmetic(cleaned);
                    if (!evalRes.isExpression) return null;
                    const previewVal = evalRes.value !== null ? Math.max(0, Math.round(evalRes.value)) : null;
                    return (
                      <div
                        aria-live="polite"
                        className={`absolute right-0 top-full mt-1 z-30 pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums shadow-md border ${
                          evalRes.hasUnsupportedSyntax
                            ? 'bg-amber-50 dark:bg-amber-950/95 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                            : previewVal !== null
                            ? 'bg-slate-900 dark:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900 privacy-blur'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {evalRes.hasUnsupportedSyntax
                          ? 'Use + - * / only'
                          : previewVal !== null
                          ? `= ${previewVal.toLocaleString()}`
                          : '…'}
                      </div>
                    );
                  })()}
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
                  <span className="sm:hidden">
                    {sources.expensesOverridden
                      ? `Sheet ${formatCompactAxis(sources.normalAnnualExpenses, currency)}`
                      : `FI ${formatCompactAxis(projection.fiTargetToday, currency)}`}
                  </span>
                  <span className="hidden sm:inline">
                    {sources.expensesOverridden
                      ? `Custom override · Sheet ${fmt(sources.normalAnnualExpenses)}`
                      : sources.expensesFromWorksheet
                      ? `Synced sheet · FI ${fmt(projection.fiTargetToday)}`
                      : `Retire ${effectiveAssumptions.retirementExpenseRatioPct}% · FI ${fmt(projection.fiTargetToday)}`}
                  </span>
                </p>
              </div>
            </div>

            {/* 5. Safe Withdrawal Rate with Slider */}
            <div className="col-span-2 lg:col-span-1 bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label htmlFor="swr-slider" className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate">
                      <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">Withdrawal Rate (SWR)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('swr')}
                      aria-label="About Withdrawal Rate (SWR)"
                      title="About Withdrawal Rate (SWR)"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="sm:hidden text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 privacy-blur">
                      {formatCompactAxis(currentMaxWithdrawal, currency)}/yr
                    </span>
                    <span className="font-mono tabular-nums font-bold text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 shrink-0">
                      {draftSwr.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {(100 / Math.max(0.5, draftSwr)).toFixed(1)}× expenses target
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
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
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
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
                <p className="hidden sm:block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate privacy-blur">
                  {fmt(currentMaxWithdrawal)}/yr initial draw
                </p>
              </div>
            </div>

            {/* 6. Today / Future Selector */}
            <div className="col-span-2 lg:col-span-1 bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5">
                      <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Dollar Basis</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('dollarBasis')}
                      aria-label="About Dollar Basis"
                      title="About Dollar Basis"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  <span className="sm:hidden text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {isReal ? 'Real value' : 'Incl. inflation'}
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Inflation view for charts and tables
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                <div
                  role="group"
                  aria-label="Dollar basis"
                  className="grid grid-cols-2 gap-1 p-0.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAssumptions(
                        (p) => ({ ...p, displayInRealDollars: true }),
                        "View in today's dollars"
                      )
                    }
                    className={`py-1 sm:py-1.5 px-2 rounded-md sm:rounded-lg text-[11px] sm:text-xs font-medium transition-colors text-center cursor-pointer whitespace-nowrap ${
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
                    className={`py-1 sm:py-1.5 px-2 rounded-md sm:rounded-lg text-[11px] sm:text-xs font-medium transition-colors text-center cursor-pointer whitespace-nowrap ${
                      !isReal
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    Future Nominal
                  </button>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 text-center truncate">
                  {isReal ? "Real purchasing power" : 'Includes future inflation'}
                </p>
              </div>
            </div>
          </div>

          {/* 5. Asset Mix (Locked to Portfolio by default, with optional Custom Override) */}
          <div
            className={`border rounded-xl p-2 sm:p-3 space-y-1.5 sm:space-y-2.5 ${
              !modelingSettings.usePortfolioMix
                ? 'bg-amber-50/55 dark:bg-amber-950/25 border-amber-300/90 dark:border-amber-800/80'
                : 'bg-slate-50/70 dark:bg-[#1B2329]/60 border-slate-200/80 dark:border-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 sm:gap-2">
                  <PieChart
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                      !modelingSettings.usePortfolioMix
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  />
                  <span className="inline-flex items-center gap-0.5 sm:gap-1">
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Asset Mix
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('assetMix')}
                      aria-label="About Asset Mix"
                      title="About Asset Mix"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </span>
                  <span className="text-[11px] sm:text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span className="sm:hidden">
                      {effectiveWeights.equityPct.toFixed(0)}E · {effectiveWeights.bondPct.toFixed(0)}B · {effectiveWeights.cashPct.toFixed(0)}C
                    </span>
                    <span className="hidden sm:inline">
                      {effectiveWeights.equityPct.toFixed(0)}% Equities ·{' '}
                      {effectiveWeights.bondPct.toFixed(0)}% Bonds ·{' '}
                      {effectiveWeights.cashPct.toFixed(0)}% Cash
                    </span>
                  </span>
                  {!modelingSettings.usePortfolioMix && Math.abs(customMixRawSum - 100) > 0.5 && (
                    <span className="text-[10px] sm:text-[11px] text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                      (Raw {customMixRawSum.toFixed(0)}% · norm.)
                    </span>
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {modelingSettings.usePortfolioMix
                    ? derivedMix.sourceDescription
                    : 'Custom mix override active across all retirement models'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <div
                  role="group"
                  aria-label="Asset mix lock"
                  className="inline-flex items-center gap-0.5 p-0.5 bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 rounded-lg sm:rounded-xl"
                >
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateModelingSettings?.(
                        (prev) => ({ ...prev, usePortfolioMix: true }),
                        'Lock asset mix to Portfolio'
                      )
                    }
                    className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      modelingSettings.usePortfolioMix
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                    <span className="sm:hidden">Portfolio</span>
                    <span className="hidden sm:inline">Locked to Portfolio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateModelingSettings?.(
                        (prev) => ({
                          ...prev,
                          usePortfolioMix: false,
                          customEquityPct: prev.usePortfolioMix ? derivedMix.equityPct : prev.customEquityPct,
                          customBondPct: prev.usePortfolioMix ? derivedMix.bondPct : prev.customBondPct,
                          customCashPct: prev.usePortfolioMix ? derivedMix.cashPct : prev.customCashPct,
                        }),
                        'Unlock custom asset mix override'
                      )
                    }
                    className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                      !modelingSettings.usePortfolioMix
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Unlock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                    <span className="sm:hidden">Custom</span>
                    <span className="hidden sm:inline">Custom Override</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onGoToPortfolio('assets')}
                  className="text-[10px] sm:text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <span className="sm:hidden">Edit</span>
                  <span className="hidden sm:inline">Edit Portfolio</span>
                </button>
              </div>
            </div>

            <div className="w-full h-1.5 sm:h-2 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex">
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

            {modelingSettings.usePortfolioMix ? (
              derivedMix.geographyMix.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 sm:gap-y-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="hidden sm:inline font-medium text-slate-600 dark:text-slate-300">
                    Geography Mix:
                  </span>
                  {derivedMix.geographyMix.map((g) => (
                    <span
                      key={g.id}
                      className="inline-flex items-center gap-1 font-mono tabular-nums"
                    >
                      <span
                        className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-xs shrink-0"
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
                      ({(100 - derivedMix.geographyClassifiedPct).toFixed(0)}% unspec.)
                    </span>
                  )}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 pt-0.5 sm:pt-1">
                <label className="space-y-0.5 sm:space-y-1 block">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-xs bg-indigo-600 inline-block" />
                      Equities %
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {modelingSettings.customEquityPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={modelingSettings.customEquityPct}
                    onChange={(e) =>
                      onUpdateModelingSettings?.(
                        (prev) => ({
                          ...prev,
                          customEquityPct: Number(e.target.value),
                        }),
                        'Adjust custom equity weight'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-indigo-600 cursor-pointer"
                  />
                </label>

                <label className="space-y-0.5 sm:space-y-1 block">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-xs bg-teal-500 inline-block" />
                      Bonds / Fixed Income %
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {modelingSettings.customBondPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={modelingSettings.customBondPct}
                    onChange={(e) =>
                      onUpdateModelingSettings?.(
                        (prev) => ({
                          ...prev,
                          customBondPct: Number(e.target.value),
                        }),
                        'Adjust custom bond weight'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-teal-600 cursor-pointer"
                  />
                </label>

                <label className="space-y-0.5 sm:space-y-1 block">
                  <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                    <span className="font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-xs bg-slate-400 inline-block" />
                      Cash / T-Bills %
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {modelingSettings.customCashPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={modelingSettings.customCashPct}
                    onChange={(e) =>
                      onUpdateModelingSettings?.(
                        (prev) => ({
                          ...prev,
                          customCashPct: Number(e.target.value),
                        }),
                        'Adjust custom cash weight'
                      )
                    }
                    className="w-full h-1.5 sm:h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none accent-slate-600 cursor-pointer"
                  />
                </label>
              </div>
            )}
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
          {isEmptyPlan && (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Add portfolio balances, income, and annual expenses to generate meaningful financial independence projections.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onGoToPortfolio('assets')}
                  className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Manage Portfolio
                </button>
                {onGoToIncome && (
                  <button
                    type="button"
                    onClick={() => onGoToIncome('employment')}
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

          {/* All-Models Success Summary Comparison */}
          <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-3 py-2 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
              <div>
                <h2 className="font-display font-semibold text-[13px] sm:text-sm text-slate-900 dark:text-slate-100 leading-snug">
                  Projection Model Comparison
                </h2>
                <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                  Success &amp; readiness through Age {displayedHorizonAge} ({horizonYear})
                </p>
              </div>
              <span className="text-[10.5px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {effectiveWeights.equityPct.toFixed(0)}% Eq · {effectiveWeights.bondPct.toFixed(0)}% Bd · {effectiveWeights.cashPct.toFixed(0)}% Cash · {isReal ? "Today's $" : 'Nominal'}
              </span>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 xl:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800">
              {/* 1. Basic Model */}
              <div
                className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
                  !isEmptyPlan && depletionYear === null
                    ? 'bg-emerald-50/75 dark:bg-emerald-950/35'
                    : 'bg-white dark:bg-[#161D22]'
                }`}
              >
                <div className="space-y-1 sm:space-y-2">
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                      <span className="text-[11.5px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Basic
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveModelInfo('basic')}
                        aria-label="About the Basic model"
                        title="About the Basic model"
                        className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      >
                        <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                    <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
                      Steady returns
                    </span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    {!isEmptyPlan && depletionYear === null && (
                      <button
                        type="button"
                        onClick={triggerCelebration}
                        aria-label="Celebrate Basic projection success"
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
                          : depletionYear === null
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isEmptyPlan ? '-' : `${basicFundedPct}%`}
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${
                      isEmptyPlan
                        ? 'text-slate-500 dark:text-slate-400'
                        : depletionYear === null
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {isEmptyPlan ? (
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    ) : depletionYear === null ? (
                      <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {isEmptyPlan
                        ? 'Add portfolio & expenses'
                        : depletionYear === null
                        ? `Funded to Age ${displayedHorizonAge}`
                        : `Depletes Age ${projection.depletionAge}`}
                    </span>
                  </div>
                </div>

                <div
                  className={`space-y-1 sm:space-y-2 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
                    !isEmptyPlan && depletionYear === null
                      ? 'border-emerald-200/80 dark:border-emerald-900/60'
                      : 'border-slate-100 dark:border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="sm:hidden">FI</span>
                      <span className="hidden sm:inline">FI Timing</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
                      {isEmptyPlan ? (
                        '-'
                      ) : isFiReachedNow ? (
                        'Reached now'
                      ) : projection.projectedFiYear !== null ? (
                        <>
                          <span className="sm:hidden">
                            {projection.projectedFiYear} ({projection.projectedFiAge})
                          </span>
                          <span className="hidden sm:inline">
                            {projection.projectedFiYear} (Age {projection.projectedFiAge})
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="sm:hidden">None</span>
                          <span className="hidden sm:inline">Not reached</span>
                        </>
                      )}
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
                    onClick={() => handleSelectSubTab('basic')}
                    className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>Explore Basic</span>
                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* 2. Trinity Rule */}
              <div
                className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
                  !isEmptyPlan && trinity.passesRuleAtRetirement
                    ? 'bg-emerald-50/75 dark:bg-emerald-950/35'
                    : 'bg-white dark:bg-[#161D22]'
                }`}
              >
                <div className="space-y-1 sm:space-y-2">
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                      <span className="text-[11.5px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Trinity ({trinity.swrPct}%
                        <span className="hidden sm:inline"> Rule</span>)
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveModelInfo('trinity')}
                        aria-label="About the Trinity Rule model"
                        title="About the Trinity Rule model"
                        className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      >
                        <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                    <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {trinity.retirementSpanYears}-yr study
                    </span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    {!isEmptyPlan && trinity.passesRuleAtRetirement && (
                      <button
                        type="button"
                        onClick={triggerCelebration}
                        aria-label="Celebrate Trinity Rule success"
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
                          : trinity.passesRuleAtRetirement
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : trinity.retirementCoveragePct >= 80
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isEmptyPlan
                        ? '-'
                        : trinity.passesRuleAtRetirement
                        ? '100%'
                        : `${Math.min(99, Math.round(trinity.retirementCoveragePct))}%`}
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${
                      isEmptyPlan
                        ? 'text-slate-500 dark:text-slate-400'
                        : trinity.passesRuleAtRetirement
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : trinity.retirementCoveragePct >= 80
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {isEmptyPlan ? (
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    ) : trinity.passesRuleAtRetirement ? (
                      <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {isEmptyPlan ? (
                        'Add portfolio & expenses'
                      ) : trinity.passesRuleAtRetirement ? (
                        `Meets ${trinity.swrPct}% target`
                      ) : (
                        <>
                          <span className="sm:hidden">
                            Of {trinity.swrPct}% @ {trinity.targetRetirementAge}
                          </span>
                          <span className="hidden sm:inline">
                            Of {trinity.swrPct}% target at Age {trinity.targetRetirementAge}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div
                  className={`space-y-1 sm:space-y-1.5 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
                    !isEmptyPlan && trinity.passesRuleAtRetirement
                      ? 'border-emerald-200/80 dark:border-emerald-900/60'
                      : 'border-slate-100 dark:border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="sm:hidden">Hist. {trinity.swrPct}%</span>
                      <span className="hidden sm:inline">Historic @ {trinity.swrPct}% SWR</span>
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
                      <span className="hidden sm:inline">SWR ({trinity.swrPct}% at Ret.)</span>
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
                      <span className="sm:hidden">
                        WR{' '}
                        {trinity.impliedSwrAtRetirementPct !== null
                          ? `${trinity.impliedSwrAtRetirementPct.toFixed(1)}%`
                          : '—'}
                      </span>
                      <span className="hidden sm:inline">
                        WR (
                        {trinity.impliedSwrAtRetirementPct !== null
                          ? `${trinity.impliedSwrAtRetirementPct.toFixed(1)}%`
                          : '—'}{' '}
                        at Ret.)
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
                      {fmt(trinity.annualRetirementNeedToday)}/yr
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSubTab('basic')}
                    className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>Adjust SWR</span>
                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* 3. Monte Carlo */}
              <div
                className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
                  !isEmptyPlan && monteCarlo.successRatePct >= 70
                    ? 'bg-emerald-50/75 dark:bg-emerald-950/35'
                    : 'bg-white dark:bg-[#161D22]'
                }`}
              >
                <div className="space-y-1 sm:space-y-2">
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                      <span className="text-[11.5px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Monte Carlo
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveModelInfo('montecarlo')}
                        aria-label="About the Monte Carlo model"
                        title="About the Monte Carlo model"
                        className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      >
                        <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                    <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {monteCarlo.trialCount.toLocaleString()} trials
                    </span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    {!isEmptyPlan && monteCarlo.successRatePct >= 70 && (
                      <button
                        type="button"
                        onClick={triggerCelebration}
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
                          : monteCarlo.successRatePct >= 85
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : monteCarlo.successRatePct >= 70
                          ? 'text-blue-600 dark:text-blue-400'
                          : monteCarlo.successRatePct >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isEmptyPlan ? '-' : `${monteCarlo.successRatePct.toFixed(1)}%`}
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${
                      isEmptyPlan
                        ? 'text-slate-500 dark:text-slate-400'
                        : monteCarlo.successRatePct >= 85
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : monteCarlo.successRatePct >= 70
                        ? 'text-blue-700 dark:text-blue-400'
                        : monteCarlo.successRatePct >= 50
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {isEmptyPlan ? (
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    ) : monteCarlo.successRatePct >= 70 ? (
                      <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {isEmptyPlan
                        ? 'Add portfolio & expenses'
                        : monteCarlo.successRatePct >= 85
                        ? 'High probability'
                        : monteCarlo.successRatePct >= 70
                        ? 'Solid odds'
                        : monteCarlo.successRatePct >= 50
                        ? 'Moderate risk'
                        : 'High depletion risk'}
                    </span>
                  </div>
                </div>

                <div
                  className={`space-y-1 sm:space-y-2 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
                    !isEmptyPlan && monteCarlo.successRatePct >= 70
                      ? 'border-emerald-200/80 dark:border-emerald-900/60'
                      : 'border-slate-100 dark:border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="sm:hidden">FI</span>
                      <span className="hidden sm:inline">FI Year (P10–P90)</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
                      {isEmptyPlan
                        ? '-'
                        : monteCarlo.fiReachedNow
                        ? 'Reached now'
                        : monteCarlo.fiYearP10 !== null && monteCarlo.fiYearP90 !== null
                        ? monteCarlo.fiYearP10 === monteCarlo.fiYearP90
                          ? `${monteCarlo.fiYearP10}`
                          : `${monteCarlo.fiYearP10}–${monteCarlo.fiYearP90}`
                        : 'Uncertain'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="sm:hidden">Med.</span>
                      <span className="hidden sm:inline">Median ({monteCarlo.horizonYear})</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
                      {fmt(isReal ? monteCarlo.medianTerminalReal : monteCarlo.medianTerminalNominal)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectSubTab('montecarlo')}
                    className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span className="sm:hidden">Monte Carlo</span>
                    <span className="hidden sm:inline">Explore Monte Carlo</span>
                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* 4. Historical Back Testing */}
              <div
                className={`p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-w-0 transition-colors ${
                  !isEmptyPlan && historical.successRatePct >= 70
                    ? 'bg-emerald-50/75 dark:bg-emerald-950/35'
                    : 'bg-white dark:bg-[#161D22]'
                }`}
              >
                <div className="space-y-1 sm:space-y-2">
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <div className="inline-flex items-center gap-0.5 sm:gap-1 min-w-0">
                      <span className="text-[11.5px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Back Testing
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveModelInfo('backtesting')}
                        aria-label="About the Back Testing model"
                        title="About the Back Testing model"
                        className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      >
                        <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                    <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {historical.totalCohorts} cohorts
                    </span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    {!isEmptyPlan && historical.successRatePct >= 70 && (
                      <button
                        type="button"
                        onClick={triggerCelebration}
                        aria-label="Celebrate Back Testing success"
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
                          : historical.successRatePct >= 85
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : historical.successRatePct >= 70
                          ? 'text-blue-600 dark:text-blue-400'
                          : historical.successRatePct >= 50
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isEmptyPlan ? '-' : `${historical.successRatePct.toFixed(1)}%`}
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${
                      isEmptyPlan
                        ? 'text-slate-500 dark:text-slate-400'
                        : historical.successRatePct >= 85
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : historical.successRatePct >= 70
                        ? 'text-blue-700 dark:text-blue-400'
                        : historical.successRatePct >= 50
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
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
                        'Add portfolio & expenses'
                      ) : (
                        <>
                          <span className="sm:hidden">
                            {historical.survivedCount}/{historical.totalCohorts} survived
                          </span>
                          <span className="hidden sm:inline">
                            {historical.survivedCount}/{historical.totalCohorts} eras survived
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <div
                  className={`space-y-1 sm:space-y-2 pt-1.5 sm:pt-2 border-t text-[10px] sm:text-[11px] ${
                    !isEmptyPlan && historical.successRatePct >= 70
                      ? 'border-emerald-200/80 dark:border-emerald-900/60'
                      : 'border-slate-100 dark:border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="sm:hidden">FI Med.</span>
                      <span className="hidden sm:inline">FI Year (Median)</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate">
                      {isEmptyPlan
                        ? '-'
                        : historical.fiReachedNow
                        ? 'Reached now'
                        : historical.fiYearMedian !== null
                        ? `${historical.fiYearMedian}`
                        : 'Not reached'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 min-w-0">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="sm:hidden">Med.</span>
                      <span className="hidden sm:inline">Median ({historical.horizonYear})</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 truncate privacy-blur">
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
                    className="pt-0.5 sm:pt-1 w-full inline-flex items-center justify-between text-[11px] sm:text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span className="sm:hidden">Back Testing</span>
                    <span className="hidden sm:inline">Explore Back Testing</span>
                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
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
              onClick={() => onGoToIncome?.('overview')}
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
                  <PersonIcon
                    personId={person.id}
                    people={fireDoc.incomeWorksheet?.people ?? []}
                    className="w-3 h-3 shrink-0"
                    showJointIcon={false}
                  />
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
              The Basic projection models your trajectory using steady expected investment returns, fixed inflation, with income (including pensions and windfalls) and expenses (including regular annual expenses as well as infrequent ones that occur only a few times over your lifetime) as modeled on the Income Worksheet and Expense Worksheets. Adjust market assumptions below, compare conservative/optimistic return bands, or customize individual years in the projection table.
            </p>
          </div>

          {isEmptyPlan && (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Add portfolio balances, income, and annual expenses to model a meaningful trajectory and year-by-year schedule.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onGoToPortfolio('assets')}
                  className="font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Manage Portfolio
                </button>
                {onGoToIncome && (
                  <button
                    type="button"
                    onClick={() => onGoToIncome('employment')}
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

          {/* World Assumptions (Read-Only Summary + Edit Modal) */}
      <FireWorldAssumptionsSection
        fireDoc={fireDoc}
        effectiveAssumptions={effectiveAssumptions}
        sources={sources}
        onUpdateAssumptions={onUpdateAssumptions}
        onUpdateIncomeWorksheet={onUpdateIncomeWorksheet}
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
            <div className="w-full overflow-x-auto thin-scrollbar pb-1">
              <svg
                viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                className="w-full min-w-[560px] h-auto block select-none"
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
                      x={chartData.padL - 8}
                      y={tick.y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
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
                  strokeWidth="1.25"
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
                      textAnchor={chartData.fiIdx > projection.rows.length * 0.72 ? 'end' : 'start'}
                      className="fill-red-600 dark:fill-red-400 text-[10px] font-semibold"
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
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* FI Crossover Marker */}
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

                {/* X-Axis Labels (Year + Timeline) */}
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
                      r="3.5"
                      fill="#2563eb"
                      stroke="#ffffff"
                      strokeWidth="1.5"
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

              {/* FI Marker Vertical Line */}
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
                    {s.key !== '__household__' ? (
                      <PersonIcon
                        personId={s.key}
                        people={fireDoc.incomeWorksheet?.people ?? []}
                        className="w-3 h-3 shrink-0"
                        showJointIcon={false}
                      />
                    ) : (
                      <span
                        className="w-2.5 h-2.5 inline-block rounded-xs"
                        style={{ backgroundColor: s.color }}
                      />
                    )}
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
                                <Flame className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0 fill-red-500/20 animate-flame-bounce" />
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
          onGoToIncome={onGoToIncome ? () => onGoToIncome('employment') : undefined}
          onGoToExpenses={onGoToExpenses}
          onCelebrate={triggerCelebration}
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
          onGoToIncome={onGoToIncome ? () => onGoToIncome('employment') : undefined}
          onGoToExpenses={onGoToExpenses}
          onCelebrate={triggerCelebration}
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
                <NumericInput
                  value={ovIncome.trim() === '' ? null : Number(ovIncome)}
                  min={0}
                  step={1000}
                  allowEmpty
                  onEmpty={() => setOvIncome('')}
                  onChange={(n) => setOvIncome(String(Math.round(n)))}
                  placeholder={`Baseline: ${Math.round(editingYearRow.incomeReal)}`}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-3 py-1.5 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Annual Expenses Override (Today&apos;s $)
                </span>
                <NumericInput
                  value={ovExpenses.trim() === '' ? null : Number(ovExpenses)}
                  min={0}
                  step={1000}
                  allowEmpty
                  onEmpty={() => setOvExpenses('')}
                  onChange={(n) => setOvExpenses(String(Math.round(n)))}
                  placeholder={`Baseline: ${Math.round(editingYearRow.expensesReal)}`}
                  className="w-full"
                  inputClassName="min-h-[38px] rounded-xl px-3 py-1.5 text-sm"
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

      {/* Projection Parameters Field Info Modal */}
      {activeControlInfo && (() => {
        const controlInfoMap: Record<
          | 'horizonAge'
          | 'startingBalance'
          | 'annualIncome'
          | 'annualExpenses'
          | 'swr'
          | 'dollarBasis'
          | 'assetMix',
          {
            title: string;
            subtitle: string;
            icon: ReactNode;
            overview: string;
            modelUsage: Array<{ model: string; detail: string }>;
            note?: string;
          }
        > = {
          horizonAge: {
            title: 'Horizon Age',
            subtitle: `Shared finish line at Age ${displayedHorizonAge} (${horizonYear} · ${horizonSpanYears} yrs)`,
            icon: <Hourglass className="w-4 h-4" />,
            overview: `Sets the final age your portfolio must support—currently Age ${displayedHorizonAge} (${horizonYear}), spanning ${horizonSpanYears} years from today. Must stay at or above your target retirement age (Age ${minHorizonAge}).`,
            modelUsage: [
              {
                model: 'Basic',
                detail: `Simulates steady returns year-by-year from today through Age ${displayedHorizonAge} and checks whether your balance survives every year or hits a depletion age.`,
              },
              {
                model: 'Trinity Study',
                detail: `Sets the retirement withdrawal duration to ${trinity.retirementSpanYears} years (Age ${trinity.targetRetirementAge} through Age ${displayedHorizonAge}) when scoring rolling historical SWR survival.`,
              },
              {
                model: 'Monte Carlo',
                detail: `Sets the ${horizonSpanYears}-year simulation length for all ${monteCarlo.trialCount.toLocaleString()} trials; a trial counts as successful only if wealth stays above $0 through Age ${displayedHorizonAge}.`,
              },
              {
                model: 'Back Testing',
                detail: `Sets each historical cohort window to ${horizonSpanYears} years from your current age through Age ${displayedHorizonAge}, wrapping past the dataset end if needed.`,
              },
            ],
          },
          startingBalance: {
            title: 'Starting Balance',
            subtitle:
              effectiveAssumptions.startingPortfolioOverride !== null
                ? `Custom override (${fmt(effectiveStartingPortfolio)}) vs live Portfolio (${fmt(portfolioBalance)})`
                : `Synced to live Portfolio balance (${fmt(portfolioBalance)})`,
            icon: <Landmark className="w-4 h-4" />,
            overview:
              effectiveAssumptions.startingPortfolioOverride !== null
                ? `Using a custom what-if starting balance of ${fmt(effectiveStartingPortfolio)} instead of your live Portfolio total (${fmt(portfolioBalance)}). Clear or click Reset anytime to restore your live accounts.`
                : `Synced automatically from your live Portfolio balance (${fmt(portfolioBalance)}). Enter any custom amount to run temporary what-if tests without changing saved accounts.`,
            modelUsage: [
              {
                model: 'Basic',
                detail: 'Sets the Year 1 opening balance before applying annual cashflows, life events, and steady expected investment growth.',
              },
              {
                model: 'Trinity Study',
                detail: 'Compares your current balance directly against your FI Target today and anchors the projection used to estimate your Portfolio at Retirement.',
              },
              {
                model: 'Monte Carlo',
                detail: `Initializes every one of the ${monteCarlo.trialCount.toLocaleString()} randomized lifetime trials at this exact Year 1 balance.`,
              },
              {
                model: 'Back Testing',
                detail: `Sets the identical Year 1 starting portfolio across all ${historical.totalCohorts} historical market starting years.`,
              },
            ],
          },
          annualIncome: {
            title: 'Annual Income',
            subtitle: sources.incomeOverridden
              ? `Custom override (${fmt(effectiveAssumptions.annualIncome)}/yr)`
              : sources.incomeFromEmployment
              ? `Synced from Income Worksheet (${sources.activeEmploymentCount} stream${sources.activeEmploymentCount === 1 ? '' : 's'})`
              : `Pre-retirement baseline (${fmt(effectiveAssumptions.annualIncome)}/yr)`,
            icon: <Banknote className="w-4 h-4" />,
            overview: sources.hasEmploymentWorksheet
              ? `Your baseline employment income comes from your Income Worksheet streams (${fmt(sources.normalAnnualIncome)}/yr). Enter a custom value here for quick what-if scenarios, or click Reset to return to your sheet.`
              : `Your baseline pre-retirement gross annual employment income in today's dollars (${fmt(effectiveAssumptions.annualIncome)}/yr), growing at ${effectiveAssumptions.incomeGrowthRatePct.toFixed(1)}%/yr until retirement—or add itemized streams in the Income Worksheet.`,
            modelUsage: [
              {
                model: 'Basic',
                detail: 'Combined with pensions, windfalls, and taxes to calculate how much surplus cash gets invested each working year (or any pre-retirement shortfall withdrawn).',
              },
              {
                model: 'Trinity Study',
                detail: 'Not added directly inside the post-retirement Trinity withdrawal table, but shapes your projected Portfolio at Retirement via pre-retirement savings.',
              },
              {
                model: 'Monte Carlo',
                detail: 'Feeds your real annual net cashflow schedule so pre-retirement savings compound across randomized returns and inflation before withdrawals begin.',
              },
              {
                model: 'Back Testing',
                detail: 'Feeds the same annual net cashflow schedule into every historical cohort, testing how working-year savings interact with real historical crashes and booms.',
              },
            ],
          },
          annualExpenses: {
            title: 'Annual Expenses',
            subtitle: sources.expensesOverridden
              ? `Custom override (${fmt(effectiveAssumptions.annualExpenses)}/yr)`
              : sources.expensesFromWorksheet
              ? `Synced from Expense Worksheet (${fmt(effectiveAssumptions.annualExpenses)}/yr)`
              : `Living expenses baseline (${fmt(effectiveAssumptions.annualExpenses)}/yr)`,
            icon: <ReceiptText className="w-4 h-4" />,
            overview: sources.hasExpenseWorksheet
              ? `Pulled from your Expense Worksheet recurring and amortized periodic spending (${fmt(sources.normalAnnualExpenses)}/yr). Set an override here to test a leaner or fuller lifestyle budget.`
              : `Your baseline annual household spending in today's dollars (${fmt(effectiveAssumptions.annualExpenses)}/yr), scaled in retirement by Retire Spending (${effectiveAssumptions.retirementExpenseRatioPct}%) and Retirement Tax (${effectiveAssumptions.retirementTaxRatePct}%).`,
            modelUsage: [
              {
                model: 'Basic',
                detail: `Subtracted annually from cashflow (including Expense Worksheet periodic costs) and sets your FI Target (${fmt(projection.fiTargetToday)} = Annual Retirement Need ÷ ${effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}% SWR).`,
              },
              {
                model: 'Trinity Study',
                detail: `Directly sets your projected retirement spending need (${fmt(trinity.annualRetirementNeedToday)}/yr after tax) and required withdrawal rate (WR) compared against your ${trinity.swrPct}% SWR capacity.`,
              },
              {
                model: 'Monte Carlo',
                detail: 'Drives annual retirement withdrawals across every simulated path and sets the FI Target milestone tracked for FI Success % and FI timing percentiles.',
              },
              {
                model: 'Back Testing',
                detail: 'Drives real cash outflows replayed through historical bear markets and inflation spikes, and defines the FI Target milestone across every historical cohort.',
              },
            ],
          },
          swr: {
            title: 'Withdrawal Rate (SWR)',
            subtitle: `Currently ${effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}% (${(100 / Math.max(0.5, effectiveAssumptions.safeWithdrawalRatePct)).toFixed(1)}× expenses FI target)`,
            icon: <ShieldCheck className="w-4 h-4" />,
            overview: `Defines your target Safe Withdrawal Rate—currently ${effectiveAssumptions.safeWithdrawalRatePct.toFixed(1)}% (${fmt(currentMaxWithdrawal)}/yr initial draw on today's balance). Lower rates increase safety margins; higher rates lower your FI Target.`,
            modelUsage: [
              {
                model: 'Basic',
                detail: `Sets your FI Target (${fmt(projection.fiTargetToday)}), Coast FIRE target, FI progress percentage, and projected FI Year/Age. Year-by-year table cashflows still follow your actual modeled expenses.`,
              },
              {
                model: 'Trinity Study',
                detail: `Core benchmark input: computes your Safe Withdrawal Capacity at retirement (${fmt(trinity.retirementSwrCapacity)}/yr) and scores how often a fixed inflation-adjusted ${trinity.swrPct}% draw survived ${trinity.retirementSpanYears}-year historical spans.`,
              },
              {
                model: 'Monte Carlo',
                detail: 'Sets the FI Target wealth threshold used to measure FI Success % and P10/Median/P90 FI Years; trial withdrawals still use your modeled cashflows.',
              },
              {
                model: 'Back Testing',
                detail: 'Sets the FI Target threshold tracked across historical cohorts (FI Success % and Median FI Year); cohort withdrawals still use your modeled cashflows.',
              },
            ],
          },
          dollarBasis: {
            title: 'Dollar Basis',
            subtitle: isReal
              ? "Currently viewing Today's Dollars (real purchasing power)"
              : 'Currently viewing Future Nominal dollars (includes inflation)',
            icon: <SlidersHorizontal className="w-4 h-4" />,
            overview: isReal
              ? "Today's Dollars strip out future inflation so every projected balance, income, and expense figure reflects what money buys right now."
              : 'Future Nominal shows the actual larger future dollar numbers you would expect on future statements after compounding inflation.',
            modelUsage: [
              {
                model: 'Basic',
                detail: 'Converts projected portfolio balances, cashflows, and FI Target lines in charts and tables using your World Assumption Inflation Rate without altering depletion or FI timing.',
              },
              {
                model: 'Trinity Study',
                detail: 'Formats FI Target, Retirement Portfolio, and SWR budgets in real or nominal dollars; SWR percentages and historical success rates remain unchanged.',
              },
              {
                model: 'Monte Carlo',
                detail: 'Displays percentile bands (P10–P90), sample trajectories, and terminal balances in either constant purchasing power or each trial’s compounded random inflation.',
              },
              {
                model: 'Back Testing',
                detail: 'Scales every historical cohort trajectory and FI Target line by either constant today’s dollars or cumulative historical inflation for that era.',
              },
            ],
            note: 'Switching Dollar Basis changes display units only—survival odds and FI readiness never change.',
          },
          assetMix: {
            title: 'Asset Mix',
            subtitle: `${effectiveWeights.equityPct.toFixed(0)}% Equities · ${effectiveWeights.bondPct.toFixed(0)}% Bonds · ${effectiveWeights.cashPct.toFixed(0)}% Cash (${modelingSettings.usePortfolioMix ? 'Portfolio-synced' : 'Custom override'})`,
            icon: <PieChart className="w-4 h-4" />,
            overview: `Your allocation across Equities (${effectiveWeights.equityPct.toFixed(0)}%), Bonds (${effectiveWeights.bondPct.toFixed(0)}%), and Cash (${effectiveWeights.cashPct.toFixed(0)}%). Custom Override lets you stress-test different allocations without touching your saved holdings (auto-normalized to 100%).`,
            modelUsage: [
              {
                model: 'Basic',
                detail: 'Shown as portfolio context only—Basic calculates growth directly from your explicit Pre-Retirement and Post-Retirement Return settings in World Assumptions rather than blending asset weights.',
              },
              {
                model: 'Trinity Study',
                detail: 'Weights historical annual Equity, Bond, and Cash returns directly when scoring historical survival for both your target SWR and implied retirement withdrawal rate.',
              },
              {
                model: 'Monte Carlo',
                detail: 'Blends expected returns, standard deviations, and equity-bond correlation across these three asset classes to generate randomized annual returns in every trial.',
              },
              {
                model: 'Back Testing',
                detail: 'Blends actual historical annual Equity, Bond, and Cash returns year-by-year across every historical market cohort.',
              },
            ],
          },
        };
        const info = controlInfoMap[activeControlInfo];

        return (
          <div
            className={MODAL_BACKDROP}
            role="dialog"
            aria-modal="true"
            aria-labelledby="control-info-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveControlInfo(null);
            }}
          >
            <div className={`${MODAL_PANEL_BASE} max-w-xl`}>
              <div className={MODAL_HEADER}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={MODAL_ICON_BLUE}>{info.icon}</span>
                  <div className="min-w-0">
                    <h3 id="control-info-modal-title" className={MODAL_TITLE}>
                      About {info.title}
                    </h3>
                    <p className={MODAL_SUBTITLE}>{info.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveControlInfo(null)}
                  aria-label={`Close ${info.title} explanation`}
                  className={MODAL_CLOSE_BTN}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className={`${MODAL_BODY} space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
                <p>{info.overview}</p>

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    How each model uses this
                  </p>
                  <div className="space-y-1.5">
                    {info.modelUsage.map((entry) => (
                      <div
                        key={entry.model}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#161D22] px-3 py-2"
                      >
                        <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                          {entry.model}
                        </p>
                        <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                          {entry.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {info.note && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    {info.note}
                  </p>
                )}
              </div>

              <div className={MODAL_FOOTER}>
                <span />
                <button
                  type="button"
                  onClick={() => setActiveControlInfo(null)}
                  className={MODAL_PRIMARY_BTN}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Model Comparison Info Popover */}
      {activeModelInfo && (() => {
        const infoMap: Record<
          'basic' | 'trinity' | 'montecarlo' | 'backtesting',
          {
            title: string;
            subtitle: string;
            paragraphs: string[];
            ctaLabel?: string;
            ctaTab?: FireProjectionSubTab;
          }
        > = {
          basic: {
            title: 'Basic Projection',
            subtitle: `Deterministic steady-return forecast through Age ${displayedHorizonAge}`,
            paragraphs: [
              'Applies your expected pre- and post-retirement returns, fixed inflation, tax rate, income streams, expenses, and one-time life events evenly each year.',
              'Best for understanding your year-by-year budget baseline and checking exact cashflows. Because real markets swing up and down, always cross-check this result against Monte Carlo and Back Testing.',
            ],
            ctaLabel: 'Explore Basic',
            ctaTab: 'basic',
          },
          trinity: {
            title: `Trinity Study (${trinity.swrPct}% Rule)`,
            subtitle: `${trinity.retirementSpanYears}-year safe withdrawal benchmark`,
            paragraphs: [
              `Tests the classic Safe Withdrawal Rate (SWR) rule: withdrawing ${trinity.swrPct}% of your portfolio at retirement (Age ${trinity.targetRetirementAge}), then adjusting that amount for inflation each year.`,
              `SWR (${trinity.swrPct}% at Ret.) shows your annual safe withdrawal budget (${fmt(trinity.retirementSwrCapacity)}/yr in today's dollars), while WR shows your projected annual retirement spending need including tax (${fmt(trinity.annualRetirementNeedToday)}/yr).`,
              `Historic @ ${trinity.swrPct}% SWR shows how often this withdrawal rate survived rolling historical market periods (${trinity.historicalBenchmarkSuccessPct.toFixed(1)}%).`,
            ],
            ctaLabel: 'Adjust SWR',
            ctaTab: 'basic',
          },
          montecarlo: {
            title: 'Monte Carlo Simulation',
            subtitle: `${monteCarlo.trialCount.toLocaleString()} randomized return paths through Age ${displayedHorizonAge}`,
            paragraphs: [
              `Generates ${monteCarlo.trialCount.toLocaleString()} randomized lifetime market sequences based on your portfolio mix (${effectiveWeights.equityPct.toFixed(0)}% equities, ${effectiveWeights.bondPct.toFixed(0)}% bonds, ${effectiveWeights.cashPct.toFixed(0)}% cash), expected returns, volatility, and inflation variance.`,
              'Captures sequence-of-returns risk—how early downturns during retirement affect longevity. Your success rate is the share of simulated lifetimes that stay above zero through your Horizon Age.',
            ],
            ctaLabel: 'Explore Monte Carlo',
            ctaTab: 'montecarlo',
          },
          backtesting: {
            title: 'Historical Back Testing',
            subtitle: `${historical.totalCohorts} real-world market cohorts through Age ${displayedHorizonAge}`,
            paragraphs: [
              `Replays your exact plan starting in ${historical.totalCohorts} historical market years across nearly a century of actual returns and inflation—including crashes, stagflation, and bull markets.`,
              `Instead of assuming random curves, this stress-tests whether your savings and withdrawal plan would have survived real historical sequences (${historical.survivedCount}/${historical.totalCohorts} eras survived).`,
            ],
            ctaLabel: 'Explore Back Testing',
            ctaTab: 'backtesting',
          },
        };
        const info = infoMap[activeModelInfo];

        return (
          <div
            className={MODAL_BACKDROP}
            role="dialog"
            aria-modal="true"
            aria-labelledby="model-info-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveModelInfo(null);
            }}
          >
            <div className={`${MODAL_PANEL_BASE} max-w-md`}>
              <div className={MODAL_HEADER}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={MODAL_ICON_BLUE}>
                    <Info className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 id="model-info-modal-title" className={MODAL_TITLE}>
                      {info.title}
                    </h3>
                    <p className={MODAL_SUBTITLE}>{info.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModelInfo(null)}
                  aria-label="Close model explanation"
                  className={MODAL_CLOSE_BTN}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className={`${MODAL_BODY} space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
                {info.paragraphs.map((text, idx) => (
                  <p key={idx}>{text}</p>
                ))}
              </div>

              <div className={MODAL_FOOTER}>
                {info.ctaTab && info.ctaLabel ? (
                  <button
                    type="button"
                    onClick={() => {
                      const targetTab = info.ctaTab!;
                      setActiveModelInfo(null);
                      handleSelectSubTab(targetTab);
                    }}
                    className="min-h-[34px] px-3 py-1.5 rounded-xl text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>{info.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setActiveModelInfo(null)}
                  className={MODAL_PRIMARY_BTN}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Models Comparison & Input Usage Detail Modal */}
      {isModelsDetailOpen && (
        <div
          className={MODAL_BACKDROP}
          role="dialog"
          aria-modal="true"
          aria-labelledby="models-detail-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModelsDetailOpen(false);
          }}
        >
          <div className={`${MODAL_PANEL_BASE} max-w-5xl`}>
            <div className={MODAL_HEADER}>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={MODAL_ICON_BLUE}>
                  <Info className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 id="models-detail-modal-title" className={MODAL_TITLE}>
                    Projection Models &amp; Input Guide
                  </h3>
                  <p className={MODAL_SUBTITLE}>
                    Strengths, weaknesses, and how every parameter feeds each model
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModelsDetailOpen(false)}
                aria-label="Close projection models guide"
                className={MODAL_CLOSE_BTN}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`${MODAL_BODY} space-y-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed`}>
              {/* Section 1: Strengths & Weaknesses */}
              <div className="space-y-2.5">
                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Model Strengths &amp; Weaknesses
                  </h4>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    No single forecast predicts the future. Reviewing all four lenses together separates clean budget math from market volatility and real historical stress.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    {
                      title: 'Basic Projection',
                      subtitle: 'Deterministic steady returns & cashflows',
                      strengths:
                        'Transparent year-by-year accounting of exact employment streams, taxes, CPP/OAS pensions, periodic expenses, windfalls, and per-year overrides. Ideal for verifying budget mechanics and FI math.',
                      weaknesses:
                        'Assumes identical smooth returns and fixed inflation every year—completely hides market volatility and sequence-of-returns risk.',
                      tab: 'basic' as FireProjectionSubTab,
                      actionLabel: 'Open Basic',
                    },
                    {
                      title: 'Trinity Study (SWR)',
                      subtitle: 'Historical fixed safe withdrawal rate benchmark',
                      strengths:
                        'Grounds your FI Target (Need ÷ SWR) in classic empirical safe withdrawal research. Simple pass/fail benchmark against long rolling historical periods.',
                      weaknesses:
                        'Assumes rigid inflation-adjusted withdrawals from retirement onward—ignores dynamic spending, changing post-retirement pensions, or uneven one-time outflows inside the SWR rule loop itself.',
                      tab: 'basic' as FireProjectionSubTab,
                      actionLabel: 'Check Basic & FI Target',
                    },
                    {
                      title: 'Monte Carlo Simulation',
                      subtitle: 'Stochastic probability paths by Asset Mix',
                      strengths:
                        'Quantifies sequence-of-returns risk across 1,000+ randomized return and inflation trajectories, revealing P10–P90 wealth bands, failure odds, and likely FI timing.',
                      weaknesses:
                        'Depends on assumed expected returns, volatilities, correlations, and log-normal curves; severe prolonged regimes or structural economic shifts can exceed modeled tails.',
                      tab: 'montecarlo' as FireProjectionSubTab,
                      actionLabel: 'Open Monte Carlo',
                    },
                    {
                      title: 'Historical Back Testing',
                      subtitle: 'Century of actual annual returns & CPI',
                      strengths:
                        'Stress-tests your real plan against authentic historical crises—1929 Depression, 1970s stagflation, dot-com bust, 2008—preserving real multi-year crash and inflation clusters.',
                      weaknesses:
                        'Past market regimes may not repeat identically; overlapping historical eras share major shocks, and long horizons wrap around when datasets reach the latest year.',
                      tab: 'backtesting' as FireProjectionSubTab,
                      actionLabel: 'Open Back Testing',
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161D22] p-3.5 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h5 className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              {item.title}
                            </h5>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.subtitle}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setIsModelsDetailOpen(false);
                              handleSelectSubTab(item.tab);
                            }}
                            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="space-y-1.5 text-[11.5px] leading-snug">
                          <div className="rounded-lg bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/60 dark:border-emerald-900/40 px-2.5 py-1.5">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                              Strengths:{' '}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {item.strengths}
                            </span>
                          </div>
                          <div className="rounded-lg bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/60 dark:border-amber-900/40 px-2.5 py-1.5">
                            <span className="font-semibold text-amber-800 dark:text-amber-300">
                              Weaknesses:{' '}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {item.weaknesses}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 2: Input-by-Model Matrix */}
              <div className="space-y-2">
                <div>
                  <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    How Each Input Is Used Across Models
                  </h4>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Projection Parameters apply across models, while market-return and Asset Mix inputs behave differently depending on the methodology.
                  </p>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#161D22]">
                  <div className="overflow-x-auto thin-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[740px]">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-3 w-[16%]">Input / Parameter</th>
                          <th className="py-2.5 px-3 w-[21%]">Basic Projection</th>
                          <th className="py-2.5 px-3 w-[21%]">Trinity Study</th>
                          <th className="py-2.5 px-3 w-[21%]">Monte Carlo</th>
                          <th className="py-2.5 px-3 w-[21%]">Back Testing</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px] leading-snug align-top">
                        {[
                          {
                            input: 'Horizon Age',
                            basic:
                              'End age of the deterministic year-by-year table; checks if balance lasts or depletes.',
                            trinity:
                              'Sets retirement benchmark duration (Horizon Age − Retire Age + 1 years).',
                            mc: 'Simulation length from current age through Horizon Age for all randomized trials.',
                            bt: 'Length of each historical cohort window (wraps to start of dataset if enabled).',
                          },
                          {
                            input: 'Starting Balance',
                            basic:
                              'Sets Year 1 opening balance before annual cashflows and steady returns.',
                            trinity:
                              'Checked vs current FI Target; anchors projected Portfolio at Retirement.',
                            mc: 'Identical Year 1 starting portfolio for every randomized trial.',
                            bt: 'Identical Year 1 starting portfolio for every historical starting year.',
                          },
                          {
                            input: 'Annual Income / Income Sheet',
                            basic:
                              'Applies employment streams (or baseline × wage growth) until retirement to compute annual surplus savings.',
                            trinity:
                              'Not added inside the post-retirement SWR loop; indirectly shapes projected Portfolio at Retirement.',
                            mc: 'Feeds real annual net cashflow before retirement while random market returns apply.',
                            bt: 'Feeds exact same pre-retirement net cashflow schedule into every historical era.',
                          },
                          {
                            input: 'Annual Expenses / Expense Sheet',
                            basic:
                              'Drives living & periodic outflows each year and sets FI Target (Annual Retirement Need ÷ SWR).',
                            trinity:
                              'Sets projected retirement spending need (after Retire Spending % & tax) and implied withdrawal rate (WR).',
                            mc: 'Drives annual retirement withdrawals and sets the FI Target wealth milestone.',
                            bt: 'Drives real cash outflows replayed through historical bear markets and sets FI Target.',
                          },
                          {
                            input: 'Withdrawal Rate (SWR)',
                            basic:
                              'Computes FI Target, Coast FIRE target, and FI progress % (table draws still use modeled expenses).',
                            trinity:
                              'Core benchmark rule: calculates SWR capacity and tests historical survival at that fixed rate.',
                            mc: 'Sets FI Target line used for FI Success % and FI timing percentiles (draws follow expenses).',
                            bt: 'Sets FI Target line used for historical FI Success % and median FI Year (draws follow expenses).',
                          },
                          {
                            input: 'Dollar Basis (Today’s $ vs Nominal)',
                            basic:
                              'Converts charts & table figures via World Assumption inflation; never changes FI age or survival.',
                            trinity:
                              'Formats FI Target, Retirement Portfolio, and SWR capacity without altering survival %.',
                            mc: 'Converts percentile bands & sample trajectories using each trial’s simulated inflation.',
                            bt: 'Converts cohort trajectories using cumulative historical CPI for each era.',
                          },
                          {
                            input: 'Asset Mix (Eq / Bd / Cash)',
                            basic:
                              'Context only—Basic uses explicit World Assumptions Pre/Post returns instead of blending asset weights.',
                            trinity:
                              'Blends historical Equity, Bond, and Cash returns directly in rolling SWR tests.',
                            mc: 'Weights expected returns, volatilities, and correlation to synthesize random returns.',
                            bt: 'Blends actual historical annual Equity, Bond, and Cash returns year-by-year.',
                          },
                          {
                            input: 'World Assumptions (Inflation, Pre/Post Return, Retire Spending %)',
                            basic:
                              'Uses all four directly: Pre/Post returns grow wealth, Inflation scales nominal columns, Retire Spending scales retirement draws.',
                            trinity:
                              'Uses Retire Spending % for WR and fixed inflation/returns before retirement; post-retirement loop uses historical CPI & Asset Mix.',
                            mc: 'Uses Inflation mean & Retire Spending %; ignores Basic Pre/Post returns (uses Asset Mix + Market Conditions).',
                            bt: 'Uses Retire Spending % & pre-retirement timing; ignores Basic returns & fixed inflation (uses empirical returns & CPI).',
                          },
                          {
                            input: 'Pensions, Windfalls & Taxes',
                            basic:
                              'Applies CPP/OAS/DB pensions, lump sums, retirement tax gross-up, and per-year overrides directly.',
                            trinity:
                              'Captured inside Portfolio at Retirement build-up; tax scales WR need, while rolling SWR loop tests pure constant portfolio draws.',
                            mc: 'Included year-by-year in the cashflow schedule passed to every Monte Carlo trial.',
                            bt: 'Included year-by-year in the cashflow schedule replayed across historical cohorts.',
                          },
                        ].map((row) => (
                          <tr
                            key={row.input}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-900/30 transition-colors"
                          >
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                              {row.input}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.basic}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.trinity}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.mc}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {row.bt}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            <div className={MODAL_FOOTER}>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any info icon inside Projection Parameters for live values from your plan.
              </span>
              <button
                type="button"
                onClick={() => setIsModelsDetailOpen(false)}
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
