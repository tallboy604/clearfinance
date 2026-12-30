import { useEffect, useMemo, useRef, useState } from 'react';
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
  Hand,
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
  Sunset,
  Table2,
  ThumbsUp,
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
import { FiStatusIcon } from './FiStatusIcon';
import {
  FireProjectionDrillDownSheet,
  ProjectionDrillDownMetric,
} from './FireProjectionDrillDownSheet';
import { FireModelingTab } from './FireModelingTab';
import { FireWorldAssumptionsSection } from './FireWorldAssumptionsSection';
import {
  FireProjectionInfoModals,
  ProjectionControlInfoKey,
  ProjectionModelInfoKey,
} from './FireProjectionInfoModals';
import { NumericInput } from './NumericInput';
import { PersonBadge, PersonIcon } from './PersonBadge';
import { evaluateBasicArithmetic } from '../utils/mathEval';
import { SubpageTabItem, SubpageTabs } from './SubpageTabs';
import { TodoBadge } from './TodoMarker';

const PROJECTION_TABS: ReadonlyArray<SubpageTabItem<FireProjectionSubTab>> = [
  { id: 'overview', label: 'Overview', icon: TrendingUp },
  { id: 'basic', label: 'Basic', icon: Table2 },
  { id: 'montecarlo', label: 'Monte Carlo', icon: ChartScatter },
  { id: 'backtesting', label: 'Back Test', shortLabel: 'Back Test', icon: History },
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
  const defaultSnapshotYear = new Date().getMonth() < 6 ? currentYear : currentYear + 1;
  const [selectedSnapshotYear, setSelectedSnapshotYear] = useState<number>(defaultSnapshotYear);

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
  const [activeControlInfo, setActiveControlInfo] = useState<ProjectionControlInfoKey | null>(null);
  const [activeModelInfo, setActiveModelInfo] = useState<ProjectionModelInfoKey | null>(null);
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

  const targetRetirementAge = Math.round(effectiveAssumptions.targetRetirementAge);
  const minRetirementAge = Math.max(1, Math.round(effectiveAssumptions.currentAge));
  const yearsToRetirement = Math.max(0, targetRetirementAge - minRetirementAge);
  const retirementYear = currentYear + yearsToRetirement;

  const updateRetirementAge = (nextAge: number) => {
    if (!Number.isFinite(nextAge)) return;
    const clamped = Math.max(minRetirementAge, Math.min(120, Math.round(nextAge)));
    if (clamped === Math.round(assumptions.targetRetirementAge)) return;
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        targetRetirementAge: clamped,
        lifeExpectancyAge: Math.max(clamped, Math.round(prev.lifeExpectancyAge)),
      }),
      `Set Retirement Age to ${clamped}`
    );
  };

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
  const basicConsValues = isReal
    ? projection.conservativeEndingReal
    : projection.conservativeEndingNominal;
  const basicOptValues = isReal
    ? projection.optimisticEndingReal
    : projection.optimisticEndingNominal;
  const basicConservativeEnding =
    basicConsValues.length > 0
      ? basicConsValues[basicConsValues.length - 1]
      : basicHorizonEnding;
  const basicOptimisticEnding =
    basicOptValues.length > 0
      ? basicOptValues[basicOptValues.length - 1]
      : basicHorizonEnding;
  const basicPortfolioAtRetirement = isReal
    ? projection.portfolioAtRetirementReal
    : projection.portfolioAtRetirementNominal;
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
  const parametersSectionRef = useRef<HTMLDivElement>(null);

  const openProjectionParameters = () => {
    setIsControlsExpanded(true);
    requestAnimationFrame(() => {
      parametersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };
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

  const householdPeople = useMemo(
    () => fireDoc.incomeWorksheet?.people ?? [],
    [fireDoc.incomeWorksheet?.people]
  );

  const primaryPerson = useMemo(
    () => householdPeople.find((p) => p.role === 'primary') ?? householdPeople[0] ?? null,
    [householdPeople]
  );
  const spousePerson = useMemo(
    () => householdPeople.find((p) => p.role === 'spouse') ?? null,
    [householdPeople]
  );

  const snapshotYearOptions = useMemo(() => {
    const targetYears = Array.from({ length: 5 }, (_, i) => currentYear + i);
    const matching = targetYears.filter((yr) => projection.rows.some((r) => r.year === yr));
    if (matching.length > 0) return matching;
    return projection.rows.slice(0, 5).map((r) => r.year);
  }, [currentYear, projection.rows]);

  const snapshotSwrStatusByYear = useMemo(() => {
    const map = new Map<number, boolean>();
    for (const yr of snapshotYearOptions) {
      const row = projection.rows.find((r) => r.year === yr);
      if (!row) continue;
      const startBalance = Math.max(
        0,
        isReal ? row.startingPortfolioReal : row.startingPortfolioNominal
      );
      const totalExpenses = Math.max(0, isReal ? row.expensesReal : row.expensesNominal);
      const swrAmount = startBalance * swrRateDecimal;
      map.set(yr, totalExpenses <= swrAmount);
    }
    return map;
  }, [isReal, projection.rows, snapshotYearOptions, swrRateDecimal]);

  const activeSnapshotRow = useMemo(() => {
    const bySelected = projection.rows.find((r) => r.year === selectedSnapshotYear);
    if (bySelected) return bySelected;
    const byDefault = projection.rows.find((r) => r.year === defaultSnapshotYear);
    return byDefault ?? projection.rows[0] ?? null;
  }, [defaultSnapshotYear, projection.rows, selectedSnapshotYear]);

  const activeSnapshotYear = activeSnapshotRow?.year ?? currentYear;

  const currentYearPeopleAges = useMemo(() => {
    const rawPeople = householdPeople;
    if (rawPeople.length === 0) {
      return [
        {
          id: 'primary_fallback',
          name: sources.primaryName || 'Primary',
          age: Math.max(0, effectiveAssumptions.currentAge + (activeSnapshotYear - currentYear)),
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
          age: calculateAgeFromBirthYear(p.birthYear, activeSnapshotYear),
          role: p.role,
        };
      });
  }, [activeSnapshotYear, currentYear, effectiveAssumptions.currentAge, householdPeople, sources.primaryName]);

  const currentYearSnapshot = useMemo(() => {
    const targetRow = activeSnapshotRow;
    if (!targetRow) return null;
    const breakdown = buildProjectionYearBreakdown(fireDoc, targetRow, currentYear);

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
      ? targetRow.investmentGrowthReal
      : targetRow.investmentGrowthNominal;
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
      isReal ? targetRow.startingPortfolioReal : targetRow.startingPortfolioNominal
    );
    const endBalance = Math.max(
      0,
      isReal ? targetRow.endingPortfolioReal : targetRow.endingPortfolioNominal
    );
    const swrAmount = startBalance * swrRateDecimal;
    const netChange = endBalance - startBalance;
    const netChangePct = startBalance > 0 ? (netChange / startBalance) * 100 : null;
    const isWithinSwr = totalExpenses <= swrAmount;
    const swrDelta = totalExpenses - swrAmount;
    const swrDiffPct = swrAmount > 0 ? (swrDelta / swrAmount) * 100 : null;
    const effectiveWithdrawalRatePct = startBalance > 0 ? (totalExpenses / startBalance) * 100 : null;
    const maxBar = Math.max(1, totalIncomeWithGrowth, totalExpenses, swrAmount, Math.abs(netChange));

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
      year: targetRow.year,
      totalIncomeEarned,
      portfolioGrowth,
      totalIncomeWithGrowth,
      totalExpenses,
      startBalance,
      endBalance,
      swrAmount,
      swrPct: effectiveAssumptions.safeWithdrawalRatePct,
      isWithinSwr,
      swrDelta,
      swrDiffPct,
      effectiveWithdrawalRatePct,
      incomeSegments,
      incomeLegend: buildCompactLegend(incomeSegments, '__portfolio_growth__', 5),
      expenseSegments,
      expenseLegend: buildCompactLegend(expenseSegments, '__tax__', 5),
      maxBar,
      netChange,
      netChangePct,
    };
  }, [activeSnapshotRow, currentYear, effectiveAssumptions.safeWithdrawalRatePct, fireDoc, isReal, swrRateDecimal]);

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
          Future Forecast
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl leading-relaxed">
          Forecast your financial trajectory using market models or your own{' '}
          {onGoToIncome ? (
            <button
              type="button"
              onClick={() => onGoToIncome()}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              income
            </button>
          ) : (
            'income'
          )}
          ,{' '}
          {onGoToExpenses ? (
            <button
              type="button"
              onClick={onGoToExpenses}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              spending
            </button>
          ) : (
            'spending'
          )}
          , and return assumptions.{' '}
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

      {/* Cohesive Projection Parameters: Retirement Age, Horizon Age, Starting Balance, Income, Expenses, SWR, Dollar Basis, and Asset Mix */}
      {!isControlsExpanded ? (
        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 flex items-center justify-between gap-2 shadow-2xs">
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3.5 sm:gap-y-1 text-[11px] sm:text-xs leading-tight min-w-0 flex-1">
            <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300 shrink-0">
              Global
            </span>
            {/* Metric 0: Retirement Age */}
            <div className="flex items-center gap-1 min-w-0 truncate">
              <Sunset className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span className="text-slate-500 dark:text-slate-400 shrink-0">Retire</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
                {targetRetirementAge}
              </span>
              <span className="hidden xl:inline text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                ({retirementYear})
              </span>
            </div>

            <span className="hidden sm:inline text-slate-200 dark:text-slate-700" aria-hidden="true">|</span>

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
            aria-label="Edit Projection Parameters"
            className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Edit</span>
            <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
          </button>
        </div>
      ) : (
        <div
          ref={parametersSectionRef}
          className="bg-white dark:bg-[#161D22] border border-blue-200 dark:border-blue-900/60 rounded-xl p-2.5 sm:p-4 space-y-2 sm:space-y-3.5 shadow-sm transition-all"
        >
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
                  Shared assumptions across Overview, Basic, Monte Carlo, and Back Test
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
                className="min-h-[34px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Done</span>
                <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            {/* 0. Retirement Age Input Box */}
            <div className="bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
              <div>
                <div className="flex items-center justify-between gap-1 sm:gap-2">
                  <div className="flex items-center gap-0.5 sm:gap-1 min-w-0">
                    <label htmlFor="retirement-age-input" className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1 sm:gap-1.5 truncate">
                      <Sunset className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span className="sm:hidden truncate">Retire Age</span>
                      <span className="hidden sm:inline truncate">Retirement Age</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveControlInfo('retirementAge')}
                      aria-label="About Retirement Age"
                      title="About Retirement Age"
                      className="p-0.5 rounded-md text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                    >
                      <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    Min {minRetirementAge}
                  </span>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Starts retirement spending &amp; SWR span
                </p>
              </div>

              <div className="space-y-1 sm:space-y-1.5">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    disabled={targetRetirementAge <= minRetirementAge}
                    onClick={() => updateRetirementAge(targetRetirementAge - 1)}
                    aria-label="Decrease retirement age"
                    className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                  <NumericInput
                    id="retirement-age-input"
                    value={targetRetirementAge}
                    min={minRetirementAge}
                    max={120}
                    step={1}
                    noPrivacy
                    onChange={(val) => updateRetirementAge(Math.round(val))}
                    className="flex-1 min-w-0 sm:min-w-[60px]"
                    inputClassName="h-8 sm:h-9 text-center rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    disabled={targetRetirementAge >= 120}
                    onClick={() => updateRetirementAge(targetRetirementAge + 1)}
                    aria-label="Increase retirement age"
                    className="w-7 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-center truncate">
                  <span className="sm:hidden">{retirementYear} · {yearsToRetirement === 0 ? 'Now' : `in ${yearsToRetirement} yrs`}</span>
                  <span className="hidden sm:inline">
                    Year {retirementYear} · {yearsToRetirement === 0 ? 'Retired now' : `in ${yearsToRetirement} ${yearsToRetirement === 1 ? 'yr' : 'yrs'}`}
                  </span>
                </p>
              </div>
            </div>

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
            <div className="col-span-2 lg:col-span-2 bg-slate-50/70 dark:bg-[#1B2329]/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-w-0">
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
        ariaLabel="Future Forecast sections"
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
                  Long Term Forecast Model
                </h2>
                <p className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                  Success &amp; readiness through Age {displayedHorizonAge} ({horizonYear})
                </p>
              </div>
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
                        Back Test
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveModelInfo('backtesting')}
                        aria-label="About the Back Test model"
                        title="About the Back Test model"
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
                        aria-label="Celebrate Back Test success"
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
                    <span className="sm:hidden">Back Test</span>
                    <span className="hidden sm:inline">Explore Back Test</span>
                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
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
                    ? 'This year'
                    : yr === currentYear + 1
                    ? 'Next year'
                    : null;
                const gradientSteps = [
                  {
                    active: 'bg-blue-600 text-white shadow-xs ring-1 ring-blue-700/30',
                    inactive:
                      'bg-blue-500/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 dark:hover:bg-blue-500/25',
                    subActive: 'text-blue-100',
                    subInactive: 'text-blue-600/85 dark:text-blue-300/80',
                  },
                  {
                    active: 'bg-sky-700 text-white shadow-xs ring-1 ring-sky-800/30',
                    inactive:
                      'bg-sky-500/10 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 dark:hover:bg-sky-500/25',
                    subActive: 'text-sky-100',
                    subInactive: 'text-sky-700/80 dark:text-sky-300/80',
                  },
                  {
                    active: 'bg-teal-700 text-white shadow-xs ring-1 ring-teal-800/30',
                    inactive:
                      'bg-teal-500/10 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 dark:hover:bg-teal-500/25',
                    subActive: 'text-teal-100',
                    subInactive: 'text-teal-700/80 dark:text-teal-300/80',
                  },
                  {
                    active: 'bg-emerald-700 text-white shadow-xs ring-1 ring-emerald-800/30',
                    inactive:
                      'bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25',
                    subActive: 'text-emerald-100',
                    subInactive: 'text-emerald-700/80 dark:text-emerald-300/80',
                  },
                  {
                    active: 'bg-emerald-800 text-white shadow-xs ring-1 ring-emerald-900/30',
                    inactive:
                      'bg-emerald-600/12 dark:bg-emerald-600/18 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600/22 dark:hover:bg-emerald-600/28',
                    subActive: 'text-emerald-100',
                    subInactive: 'text-emerald-800/80 dark:text-emerald-200/80',
                  },
                ];
                const step = gradientSteps[Math.min(idx, gradientSteps.length - 1)];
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
                            isWithinSwr ? 'within' : 'above'
                          } ${effectiveAssumptions.safeWithdrawalRatePct}% SWR`
                    }
                    onClick={() => setSelectedSnapshotYear(yr)}
                    className={`min-w-[60px] px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer shrink-0 ${
                      isSelected ? step.active : step.inactive
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <span className="text-[11px] font-mono tabular-nums font-semibold leading-none">
                        {yr}
                      </span>
                      {isWithinSwr !== undefined &&
                        (isSelected ? (
                          <span className="w-3.5 h-3.5 rounded-full bg-white/95 inline-flex items-center justify-center shrink-0 shadow-2xs">
                            {isWithinSwr ? (
                              <ThumbsUp className="w-2.5 h-2.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Hand className="w-2.5 h-2.5 text-rose-600" aria-hidden="true" />
                            )}
                          </span>
                        ) : isWithinSwr ? (
                          <ThumbsUp
                            className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Hand
                            className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0"
                            aria-hidden="true"
                          />
                        ))}
                    </span>
                    <span
                      className={`text-[9px] font-medium leading-none whitespace-nowrap ${
                        isSelected ? step.subActive : step.subInactive
                      }`}
                    >
                      {relativeLabel ?? '\u00A0'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#161D22] border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4">
          {/* Left: Selected Year Header, Expected Net Growth KPI & Household Ages */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-semibold text-xs text-slate-900 dark:text-slate-100">
                {activeSnapshotYear} Snapshot
              </span>
            </div>

            {/* Expected Net Portfolio Growth KPI */}
            {currentYearSnapshot && (
              <div
                className={`rounded-xl border px-3 py-2 ${
                  currentYearSnapshot.netChange >= 0
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60'
                }`}
              >
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Expected Net Portfolio Growth
                </p>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-0.5">
                  <span
                    className={`font-mono tabular-nums font-bold text-lg leading-tight privacy-blur ${
                      currentYearSnapshot.netChange >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {currentYearSnapshot.netChange >= 0 ? '+' : '-'}
                    {fmt(Math.abs(currentYearSnapshot.netChange))}
                  </span>
                  {currentYearSnapshot.netChangePct !== null && (
                    <span
                      className={`font-mono tabular-nums text-xs font-semibold ${
                        currentYearSnapshot.netChange >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      ({currentYearSnapshot.netChangePct >= 0 ? '+' : ''}
                      {currentYearSnapshot.netChangePct.toFixed(1)}%)
                    </span>
                  )}
                </div>
                <p className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5 privacy-blur">
                  {formatCompactAxis(currentYearSnapshot.startBalance, currency)} →{' '}
                  {formatCompactAxis(currentYearSnapshot.endBalance, currency)}
                </p>
              </div>
            )}

            {/* Expenses vs Safe Withdrawal Rate (SWR) KPI */}
            {currentYearSnapshot && (
              <div
                className={`rounded-xl border px-3 py-2 ${
                  currentYearSnapshot.isWithinSwr
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/60'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Expenses vs {currentYearSnapshot.swrPct}% SWR
                  </p>
                  {currentYearSnapshot.effectiveWithdrawalRatePct !== null && (
                    <span className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {currentYearSnapshot.effectiveWithdrawalRatePct.toFixed(1)}% rate
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                    {Math.abs(currentYearSnapshot.swrDelta) < 1 ? (
                      <span className="font-mono tabular-nums font-bold text-base leading-tight text-emerald-700 dark:text-emerald-400">
                        At {currentYearSnapshot.swrPct}% SWR
                      </span>
                    ) : (
                      <>
                        <span
                          className={`font-mono tabular-nums font-bold text-lg leading-tight privacy-blur ${
                            currentYearSnapshot.isWithinSwr
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {fmt(Math.abs(currentYearSnapshot.swrDelta))}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            currentYearSnapshot.isWithinSwr
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {currentYearSnapshot.isWithinSwr ? 'below SWR' : 'above SWR'}
                        </span>
                        {currentYearSnapshot.swrDiffPct !== null && (
                          <span
                            className={`font-mono tabular-nums text-xs font-semibold ${
                              currentYearSnapshot.isWithinSwr
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            ({currentYearSnapshot.swrDiffPct > 0 ? '+' : ''}
                            {currentYearSnapshot.swrDiffPct.toFixed(1)}%)
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  {currentYearSnapshot.isWithinSwr ? (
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
                  {formatCompactAxis(currentYearSnapshot.totalExpenses, currency)} expenses vs{' '}
                  {formatCompactAxis(currentYearSnapshot.swrAmount, currency)} SWR
                </p>
              </div>
            )}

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
                      <span className="text-slate-300 dark:text-slate-600 mr-0.5" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <PersonBadge
                      personId={person.id}
                      people={fireDoc.incomeWorksheet?.people ?? []}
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

          {/* Right: Mini Horizontal Stacked Breakdown (Relative Bar Lengths) */}
          {currentYearSnapshot && (
            <div className="lg:col-span-8 lg:pl-4 lg:border-l border-t lg:border-t-0 pt-2.5 lg:pt-0 border-slate-100 dark:border-slate-800/80 space-y-3 min-w-0">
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

              {/* Expenses Row with Color-Coded SWR Marker */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setDrillDownTarget({ year: currentYearSnapshot.year, metric: 'expenses' })}
                    className="font-medium text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    Expenses
                  </button>
                  <span className="font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400 privacy-blur">
                    {fmt(currentYearSnapshot.totalExpenses)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrillDownTarget({ year: currentYearSnapshot.year, metric: 'expenses' })}
                  title="Click to inspect this year's expense breakdown"
                  aria-label={`Inspect ${currentYearSnapshot.year} expense breakdown`}
                  className="relative w-full h-3 rounded-md bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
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
                  {currentYearSnapshot.swrAmount > 0 && (
                    <span
                      aria-hidden="true"
                      title={`SWR (${currentYearSnapshot.swrPct}%): ${fmt(currentYearSnapshot.swrAmount)}/yr — ${
                        currentYearSnapshot.isWithinSwr ? 'Expenses within SWR' : 'Expenses exceed SWR'
                      }`}
                      style={{
                        left: `${Math.min(
                          100,
                          Math.max(0, (currentYearSnapshot.swrAmount / currentYearSnapshot.maxBar) * 100)
                        )}%`,
                      }}
                      className={`pointer-events-none absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full ring-1 ring-white dark:ring-[#161D22] ${
                        currentYearSnapshot.isWithinSwr
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-rose-600 dark:bg-rose-400'
                      }`}
                    />
                  )}
                </button>
                {(currentYearSnapshot.expenseLegend.length > 0 || currentYearSnapshot.swrAmount > 0) && (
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
                    {currentYearSnapshot.swrAmount > 0 && (
                      <span
                        title={`${currentYearSnapshot.swrPct}% SWR of ${fmt(currentYearSnapshot.startBalance)} starting portfolio (${fmt(currentYearSnapshot.swrAmount / 12)}/mo) — expenses are ${currentYearSnapshot.isWithinSwr ? 'within' : 'above'} SWR`}
                        className={`inline-flex items-center gap-1 font-mono tabular-nums privacy-blur ${
                          currentYearSnapshot.isWithinSwr
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        <span
                          className={`w-[3px] h-2.5 rounded-full shrink-0 ${
                            currentYearSnapshot.isWithinSwr
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : 'bg-rose-600 dark:bg-rose-400'
                          }`}
                        />
                        <span>
                          SWR ({currentYearSnapshot.swrPct}%):{' '}
                          {formatCompactAxis(currentYearSnapshot.swrAmount, currency)}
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
                      setDrillDownTarget({
                        year: currentYearSnapshot.year,
                        metric: currentYearSnapshot.netChange >= 0 ? 'income' : 'expenses',
                      })
                    }
                    className="font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    {currentYearSnapshot.netChange >= 0
                      ? 'Net Portfolio Increase'
                      : 'Net Portfolio Drawdown'}
                  </button>
                  <div className="flex items-center gap-1.5 min-w-0">
                    {currentYearSnapshot.netChangePct !== null && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {currentYearSnapshot.netChangePct >= 0 ? '+' : ''}
                        {currentYearSnapshot.netChangePct.toFixed(1)}%
                      </span>
                    )}
                    <span
                      className={`font-mono tabular-nums font-semibold privacy-blur ${
                        currentYearSnapshot.netChange >= 0
                          ? 'text-blue-700 dark:text-blue-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {currentYearSnapshot.netChange >= 0 ? '+' : '-'}
                      {fmt(Math.abs(currentYearSnapshot.netChange))}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDrillDownTarget({
                      year: currentYearSnapshot.year,
                      metric: currentYearSnapshot.netChange >= 0 ? 'income' : 'expenses',
                    })
                  }
                  title={`Income & growth minus expenses = ${currentYearSnapshot.netChange >= 0 ? '+' : '-'}${fmt(Math.abs(currentYearSnapshot.netChange))}`}
                  aria-label={`Inspect ${currentYearSnapshot.year} net portfolio change`}
                  className="w-full h-3 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 flex cursor-pointer"
                >
                  {Math.abs(currentYearSnapshot.netChange) > 0 && (
                    <span
                      className={`h-full rounded-md transition-all duration-200 ${
                        currentYearSnapshot.netChange >= 0
                          ? 'bg-blue-600 dark:bg-blue-500'
                          : 'bg-rose-500 dark:bg-rose-400'
                      }`}
                      style={{
                        width: `${(Math.abs(currentYearSnapshot.netChange) / currentYearSnapshot.maxBar) * 100}%`,
                      }}
                    />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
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

      {/* Primary Outcome Highlight Strip (matching Monte Carlo & Back Test) */}
      <div className="bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden grid grid-cols-2 xl:grid-cols-4 gap-px">
        {/* Card 1: Plan Funded through Horizon Age */}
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
            {!isEmptyPlan && depletionYear === null && (
              <button
                type="button"
                onClick={triggerCelebration}
                aria-label="Celebrate Basic projection success"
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
                  : depletionYear === null
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isEmptyPlan ? '-' : `${basicFundedPct}%`}
            </p>
            <span className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate self-baseline">
              {isEmptyPlan
                ? '-'
                : depletionYear === null
                ? 'funded'
                : `depl. ${projection.depletionAge}`}
            </span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {effectiveAssumptions.safeWithdrawalRatePct}% SWR:{' '}
            <span
              className={
                isEmptyPlan
                  ? 'text-slate-400 dark:text-slate-500'
                  : depletionYear === null
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {isEmptyPlan
                ? '-'
                : depletionYear === null
                ? 'Funded to horizon'
                : `Depletes Age ${projection.depletionAge}`}
            </span>
          </p>
        </div>

        {/* Card 2: Projected FI Year */}
        <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 sm:gap-2">
            <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">FI Year</span>
              <span className="hidden sm:inline">Projected FI Year</span>
            </p>
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 privacy-blur shrink-0">
              Target {formatCompactAxis(projection.fiTargetToday, currency)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <FiStatusIcon
              achieved={isFiReachedNow}
              yearsUntilFi={yearsUntilFi}
              isEmptyPlan={isEmptyPlan}
            />
            <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate">
              {isEmptyPlan
                ? '-'
                : isFiReachedNow
                ? 'Reached'
                : projection.projectedFiYear !== null
                ? `${projection.projectedFiYear}`
                : 'Not reached'}
            </p>
            {!isEmptyPlan && !isFiReachedNow && projection.projectedFiAge !== null && (
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                Age {projection.projectedFiAge}
              </span>
            )}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {isEmptyPlan
              ? 'Add portfolio & expenses'
              : isFiReachedNow
              ? `FI reached at ${effectiveAssumptions.safeWithdrawalRatePct}% SWR`
              : yearsUntilFi !== null
              ? `In ${yearsUntilFi} ${yearsUntilFi === 1 ? 'yr' : 'yrs'} (Age ${projection.projectedFiAge})`
              : `Not reached by Age ${displayedHorizonAge}`}
          </p>
        </div>

        {/* Card 3: Terminal Balance */}
        <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 sm:gap-2">
            <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">Terminal</span>
              <span className="hidden sm:inline">
                Terminal Balance ({isReal ? "Today's $" : 'Nominal'})
              </span>
            </p>
            <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
              Age {displayedHorizonAge}
            </span>
          </div>
          <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
            {isEmptyPlan ? '-' : fmt(basicHorizonEnding)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate privacy-blur">
            {isEmptyPlan
              ? '—'
              : (
                <>
                  Cons.: {formatCompactAxis(basicConservativeEnding, currency)} · Opt.:{' '}
                  {formatCompactAxis(basicOptimisticEnding, currency)}
                </>
              )}
          </p>
        </div>

        {/* Card 4: Portfolio at Retirement */}
        <div className="bg-white dark:bg-[#161D22] px-2.5 py-2 sm:px-4 sm:py-3.5 space-y-0.5 sm:space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 sm:gap-2">
            <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="sm:hidden">At Retire</span>
              <span className="hidden sm:inline">
                At Retirement ({isReal ? "Today's $" : 'Nominal'})
              </span>
            </p>
            <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
              Age {effectiveAssumptions.targetRetirementAge}
            </span>
          </div>
          <p className="font-mono tabular-nums font-bold text-lg sm:text-2xl leading-tight text-slate-900 dark:text-slate-50 truncate privacy-blur">
            {isEmptyPlan ? '-' : fmt(basicPortfolioAtRetirement)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {effectiveAssumptions.preRetirementReturnPct.toFixed(1)}% pre ·{' '}
            {effectiveAssumptions.postRetirementReturnPct.toFixed(1)}% post
          </p>
        </div>
      </div>

      {/* Basic Parameters (Summary Strip + Inline Editor) */}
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
                  )} (${activeRow.fiProgressPct.toFixed(0)}%) · Click to inspect`
                : 'Hover or click any year to inspect portfolio, cashflow, and FI milestone'}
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

                {/* Invisible Hover / Click Hit Targets */}
                {projection.rows.map((r, i) => {
                  const colW = chartData.innerW / Math.max(1, projection.rows.length);
                  const rowIncome = isReal ? r.incomeReal : r.incomeNominal;
                  const rowExpenses = isReal ? r.expensesReal : r.expensesNominal;
                  return (
                    <rect
                      key={r.year}
                      x={chartData.xAt(i) - colW / 2}
                      y={chartData.padT}
                      width={Math.max(6, colW)}
                      height={chartData.innerH}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onClick={() =>
                        setDrillDownTarget({
                          year: r.year,
                          metric: rowIncome >= rowExpenses ? 'income' : 'expenses',
                        })
                      }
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
                  : `Hover or click any year to compare income by person, expenses, and ${effectiveAssumptions.safeWithdrawalRatePct}% SWR capacity (${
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

              {/* Invisible Hover / Click Hit Targets */}
              {barChartData.points.map((pt, i) => (
                <rect
                  key={pt.row.year}
                  x={barChartData.padL + i * barChartData.groupSlotW}
                  y={barChartData.padT}
                  width={Math.max(4, barChartData.groupSlotW)}
                  height={barChartData.innerH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onClick={() =>
                    setDrillDownTarget({
                      year: pt.row.year,
                      metric: pt.income >= pt.expenses ? 'income' : 'expenses',
                    })
                  }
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
                    }% SWR) ${fmt(pt.maxWithdrawal)} · Click to inspect`}
                  </title>
                </rect>
              ))}
            </svg>
          </div>

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              {barChartData.incomeSeries.length > 0 ? (
                barChartData.incomeSeries.map((s) =>
                  s.key !== '__household__' ? (
                    <PersonBadge
                      key={s.key}
                      personId={s.key}
                      people={fireDoc.incomeWorksheet?.people ?? []}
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
                  )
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
                            className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400"
                            title={`${
                              r.spouseAge !== null
                                ? `${primaryPerson?.name.trim() || sources.primaryName || 'Primary'} ${r.age} / ${spousePerson?.name.trim() || sources.spouseName || 'Spouse'} ${r.spouseAge}`
                                : `${primaryPerson?.name.trim() || sources.primaryName || 'Primary'} ${r.age}`
                            } · ${
                              r.yearIndex === 0
                                ? 'Current year'
                                : `+${r.yearIndex} ${r.yearIndex === 1 ? 'year' : 'years'} from now`
                            }`}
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
                                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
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
          onOpenProjectionParameters={openProjectionParameters}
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
          onOpenProjectionParameters={openProjectionParameters}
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

      <FireProjectionInfoModals
        activeControlInfo={activeControlInfo}
        activeModelInfo={activeModelInfo}
        isModelsDetailOpen={isModelsDetailOpen}
        onCloseControlInfo={() => setActiveControlInfo(null)}
        onCloseModelInfo={() => setActiveModelInfo(null)}
        onCloseModelsDetail={() => setIsModelsDetailOpen(false)}
        onSelectSubTab={handleSelectSubTab}
        displayedHorizonAge={displayedHorizonAge}
        horizonYear={horizonYear}
        horizonSpanYears={horizonSpanYears}
        minHorizonAge={minHorizonAge}
        effectiveAssumptions={effectiveAssumptions}
        effectiveStartingPortfolio={effectiveStartingPortfolio}
        portfolioBalance={portfolioBalance}
        currentMaxWithdrawal={currentMaxWithdrawal}
        isReal={isReal}
        modelingSettings={modelingSettings}
        effectiveWeights={effectiveWeights}
        projection={projection}
        trinity={trinity}
        monteCarlo={monteCarlo}
        historical={historical}
        sources={sources}
        fmt={fmt}
      />
    </div>
  );
}
