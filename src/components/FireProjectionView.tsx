import { ChartScatter, History, Table2, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  FireAssumptions,
  FireDocument,
  FireIncomeWorksheet,
  FireModelingSettings,
  FireYearOverride,
} from "../types/fire";
import { formatCurrency } from "../utils/defaults";
import type { FirePageTodoTarget } from "../utils/fireChecklist";
import {
  computeTrinitySummary,
  DEFAULT_FIRE_MODELING_SETTINGS,
  derivePortfolioAssetMix,
  resolveEffectiveWeights,
  runHistoricalBacktest,
  runMonteCarloSimulation,
} from "../utils/fireModeling";
import {
  buildProjectionYearBreakdown,
  computeFireProjection,
  computeIncomeByPersonForHorizon,
  type FireProjectionRow,
  resolveProjectionInputs,
} from "../utils/fireProjection";
import {
  buildCashflowBarChartData,
  buildNearTermSnapshotData,
  buildPeopleAgesForYear,
  buildTrajectoryChartData,
  computeXTicks,
  parseDraftAmount,
  parseInlineDirectAmount,
  parseYearOverrideDraft,
  resolveBasicSummaryMetrics,
  resolveInitialAmountDraft,
} from "../utils/fireProjectionViewHelpers";
import type {
  FireIncomeSubTab,
  FirePeopleAccountsSubTab,
  FireProjectionSubTab,
} from "../utils/urlRouting";
import { FiCelebration } from "./FiCelebration";
import { FireModelingTab } from "./FireModelingTab";
import { FireProjectionBasicTab } from "./FireProjectionBasicTab";
import {
  ProjectionCompactSummaryBar,
  ProjectionParametersPanel,
  SetupChecklistBanner,
  YearOverrideModal,
} from "./FireProjectionControls";
import {
  FireProjectionDrillDownSheet,
  type ProjectionDrillDownMetric,
} from "./FireProjectionDrillDownSheet";
import {
  FireProjectionInfoModals,
  type ProjectionControlInfoKey,
  type ProjectionModelInfoKey,
} from "./FireProjectionInfoModals";
import { FireProjectionOverviewTab } from "./FireProjectionOverviewTab";
import { KeepAliveTabs } from "./KeepAliveTabs";
import { type SubpageTabItem, SubpageTabs } from "./SubpageTabs";

const PROJECTION_TABS: ReadonlyArray<SubpageTabItem<FireProjectionSubTab>> = [
  { id: "overview", label: "Overview", icon: TrendingUp },
  { id: "basic", label: "Basic", icon: Table2 },
  { id: "montecarlo", label: "Monte Carlo", icon: ChartScatter },
  {
    id: "backtesting",
    label: "Back Test",
    shortLabel: "Back Test",
    icon: History,
  },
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
  onUpdateAssumptions: (
    updater: (prev: FireAssumptions) => FireAssumptions,
    label?: string,
  ) => void;
  onUpdateModelingSettings?: (
    updater: (prev: FireModelingSettings) => FireModelingSettings,
    label?: string,
  ) => void;
  onUpdateIncomeWorksheet?: (
    updater: (prev: FireIncomeWorksheet) => FireIncomeWorksheet,
    label?: string,
  ) => void;
  onUpdateYearOverride: (
    year: number,
    override: FireYearOverride | null,
  ) => void;
  onGoToPortfolio: (subTab?: "overview" | "assets" | "valuations") => void;
  onGoToPeopleAccounts?: (subTab?: FirePeopleAccountsSubTab) => void;
  onGoToExpenses?: () => void;
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  checklistProgress?: {
    completed: number;
    total: number;
    isCoreComplete: boolean;
    summaryText?: string;
  };
  onOpenChecklist?: () => void;
  onDismissChecklistBanner?: () => void;
  todoTargets?: FirePageTodoTarget[];
  onNavigateTodoTarget?: (target: FirePageTodoTarget) => void;
  subTab?: FireProjectionSubTab;
  onSelectSubTab?: (tab: FireProjectionSubTab) => void;
}

function useProjectionAmountControls({
  assumptions,
  sources,
  effectiveStartingPortfolioOverride,
  fmt,
  onUpdateAssumptions,
}: {
  assumptions: FireAssumptions;
  sources: ReturnType<typeof resolveProjectionInputs>["sources"];
  effectiveStartingPortfolioOverride: number | null;
  fmt: (val: number) => string;
  onUpdateAssumptions: FireProjectionViewProps["onUpdateAssumptions"];
}) {
  const [draftSwr, setDraftSwr] = useState(assumptions.safeWithdrawalRatePct);
  const [startingBalanceDraft, setStartingBalanceDraft] = useState<string>(
    effectiveStartingPortfolioOverride !== null
      ? String(Math.round(effectiveStartingPortfolioOverride))
      : "",
  );
  const [isStartingBalanceFocused, setIsStartingBalanceFocused] =
    useState(false);

  const initialIncomeDraft = resolveInitialAmountDraft(
    sources.hasEmploymentWorksheet,
    assumptions.annualIncomeOverride,
    assumptions.annualIncome,
  );
  const initialExpensesDraft = resolveInitialAmountDraft(
    sources.hasExpenseWorksheet,
    assumptions.annualExpensesOverride,
    assumptions.annualExpenses,
  );

  const [annualIncomeDraft, setAnnualIncomeDraft] =
    useState<string>(initialIncomeDraft);
  const [isAnnualIncomeFocused, setIsAnnualIncomeFocused] = useState(false);
  const [annualExpensesDraft, setAnnualExpensesDraft] =
    useState<string>(initialExpensesDraft);
  const [isAnnualExpensesFocused, setIsAnnualExpensesFocused] = useState(false);

  useEffect(() => {
    setDraftSwr(assumptions.safeWithdrawalRatePct);
  }, [assumptions.safeWithdrawalRatePct]);

  useEffect(() => {
    if (isStartingBalanceFocused) return;
    setStartingBalanceDraft(
      effectiveStartingPortfolioOverride !== null
        ? String(Math.round(effectiveStartingPortfolioOverride))
        : "",
    );
  }, [effectiveStartingPortfolioOverride, isStartingBalanceFocused]);

  useEffect(() => {
    if (isAnnualIncomeFocused) return;
    setAnnualIncomeDraft(
      resolveInitialAmountDraft(
        sources.hasEmploymentWorksheet,
        assumptions.annualIncomeOverride,
        assumptions.annualIncome,
      ),
    );
  }, [
    assumptions.annualIncome,
    assumptions.annualIncomeOverride,
    isAnnualIncomeFocused,
    sources.hasEmploymentWorksheet,
  ]);

  useEffect(() => {
    if (isAnnualExpensesFocused) return;
    setAnnualExpensesDraft(
      resolveInitialAmountDraft(
        sources.hasExpenseWorksheet,
        assumptions.annualExpensesOverride,
        assumptions.annualExpenses,
      ),
    );
  }, [
    assumptions.annualExpenses,
    assumptions.annualExpensesOverride,
    isAnnualExpensesFocused,
    sources.hasExpenseWorksheet,
  ]);

  const applyWorksheetAwareAmount = (
    kind: "income" | "expenses",
    next: number,
  ) => {
    const isIncome = kind === "income";
    const useOverride = isIncome
      ? sources.hasEmploymentWorksheet || sources.incomeOverridden
      : sources.hasExpenseWorksheet || sources.expensesOverridden;
    const overrideKey = isIncome
      ? "annualIncomeOverride"
      : "annualExpensesOverride";
    const baselineKey = isIncome ? "annualIncome" : "annualExpenses";
    const label = isIncome ? "Annual Income" : "Annual Expenses";
    const currentVal = useOverride
      ? assumptions[overrideKey]
      : assumptions[baselineKey];
    if (currentVal === next) return;
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        [useOverride ? overrideKey : baselineKey]: next,
      }),
      useOverride
        ? `Set ${label} override to ${fmt(next)}`
        : `Set ${label} to ${fmt(next)}`,
    );
  };

  const commitStartingBalanceOverride = (raw: string) => {
    const parsed = parseDraftAmount(raw);
    if (parsed.status === "empty") {
      setStartingBalanceDraft("");
      if (effectiveStartingPortfolioOverride !== null) {
        onUpdateAssumptions(
          (prev) => ({ ...prev, startingPortfolioOverride: null }),
          "Reset Starting Balance to live portfolio",
        );
      }
      return;
    }
    if (parsed.status === "invalid") {
      setStartingBalanceDraft(
        effectiveStartingPortfolioOverride !== null
          ? String(Math.round(effectiveStartingPortfolioOverride))
          : "",
      );
      return;
    }
    setStartingBalanceDraft(String(parsed.value));
    if (effectiveStartingPortfolioOverride !== parsed.value) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, startingPortfolioOverride: parsed.value }),
        `Set Starting Balance override to ${fmt(parsed.value)}`,
      );
    }
  };

  const buildWorksheetConfig = (kind: "income" | "expenses") => {
    const isIncome = kind === "income";
    const hasSheet = isIncome
      ? sources.hasEmploymentWorksheet
      : sources.hasExpenseWorksheet;
    const isOverridden = isIncome
      ? sources.incomeOverridden
      : sources.expensesOverridden;
    return {
      setDraft: isIncome ? setAnnualIncomeDraft : setAnnualExpensesDraft,
      hasSheet,
      useOverrideOnly: hasSheet || isOverridden,
      overrideKey: (isIncome
        ? "annualIncomeOverride"
        : "annualExpensesOverride") as
        | "annualIncomeOverride"
        | "annualExpensesOverride",
      baselineKey: (isIncome ? "annualIncome" : "annualExpenses") as
        | "annualIncome"
        | "annualExpenses",
      label: isIncome ? "Annual Income" : "Annual Expenses",
    };
  };

  const resetEmptyWorksheetAmount = (
    cfg: ReturnType<typeof buildWorksheetConfig>,
  ) => {
    cfg.setDraft("");
    if (cfg.useOverrideOnly && assumptions[cfg.overrideKey] !== null) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, [cfg.overrideKey]: null }),
        `Reset ${cfg.label} override`,
      );
      return;
    }
    if (!cfg.useOverrideOnly && assumptions[cfg.baselineKey] !== 0) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, [cfg.baselineKey]: 0 }),
        `Set baseline ${cfg.label} to $0`,
      );
    }
  };

  const commitWorksheetAmount = (kind: "income" | "expenses", raw: string) => {
    const cfg = buildWorksheetConfig(kind);
    const parsed = parseDraftAmount(raw);
    if (parsed.status === "empty") {
      resetEmptyWorksheetAmount(cfg);
      return;
    }
    if (parsed.status === "invalid") {
      cfg.setDraft(
        resolveInitialAmountDraft(
          cfg.hasSheet,
          assumptions[cfg.overrideKey],
          assumptions[cfg.baselineKey],
        ),
      );
      return;
    }
    cfg.setDraft(cfg.hasSheet || parsed.value > 0 ? String(parsed.value) : "");
    applyWorksheetAwareAmount(kind, parsed.value);
  };

  return {
    draftSwr,
    setDraftSwr,
    startingBalanceDraft,
    setStartingBalanceDraft,
    isStartingBalanceFocused,
    setIsStartingBalanceFocused,
    annualIncomeDraft,
    setAnnualIncomeDraft,
    isAnnualIncomeFocused,
    setIsAnnualIncomeFocused,
    annualExpensesDraft,
    setAnnualExpensesDraft,
    isAnnualExpensesFocused,
    setIsAnnualExpensesFocused,
    commitStartingBalanceOverride,
    commitWorksheetAmount,
    applyWorksheetAwareAmount,
    resetStartingBalanceOverride: () => {
      setStartingBalanceDraft("");
      onUpdateAssumptions(
        (prev) => ({ ...prev, startingPortfolioOverride: null }),
        "Reset Starting Balance to live portfolio",
      );
    },
    resetAnnualIncomeOverride: () => {
      setAnnualIncomeDraft(
        resolveInitialAmountDraft(
          sources.hasEmploymentWorksheet,
          null,
          assumptions.annualIncome,
        ),
      );
      onUpdateAssumptions(
        (prev) => ({ ...prev, annualIncomeOverride: null }),
        "Reset Annual Income override",
      );
    },
    resetAnnualExpensesOverride: () => {
      setAnnualExpensesDraft(
        resolveInitialAmountDraft(
          sources.hasExpenseWorksheet,
          null,
          assumptions.annualExpenses,
        ),
      );
      onUpdateAssumptions(
        (prev) => ({ ...prev, annualExpensesOverride: null }),
        "Reset Annual Expenses override",
      );
    },
  };
}

function useProjectionModels({
  fireDoc,
  portfolioBalance,
  currentYear,
}: {
  fireDoc: FireDocument;
  portfolioBalance: number;
  currentYear: number;
}) {
  const resolved = useMemo(
    () => resolveProjectionInputs(fireDoc, currentYear),
    [currentYear, fireDoc],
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
        fireDoc.yearOverrides,
        currentYear,
        employmentStreams,
        sources.spouseBirthYear,
        expenseConfig,
      ),
    [
      currentYear,
      effectiveAssumptions,
      effectiveLifeEvents,
      effectiveStartingPortfolio,
      employmentStreams,
      expenseConfig,
      fireDoc.yearOverrides,
      sources.spouseBirthYear,
    ],
  );

  const modelingSettings: FireModelingSettings = useMemo(
    () => ({
      ...DEFAULT_FIRE_MODELING_SETTINGS,
      ...(fireDoc.modelingSettings ?? {}),
    }),
    [fireDoc.modelingSettings],
  );

  const derivedMix = useMemo(
    () => derivePortfolioAssetMix(fireDoc.portfolio),
    [fireDoc.portfolio],
  );

  const effectiveWeights = useMemo(
    () => resolveEffectiveWeights(modelingSettings, derivedMix),
    [derivedMix, modelingSettings],
  );

  const monteCarlo = useMemo(
    () =>
      runMonteCarloSimulation(
        fireDoc,
        effectiveStartingPortfolio,
        modelingSettings,
        derivedMix,
        currentYear,
      ),
    [
      currentYear,
      derivedMix,
      effectiveStartingPortfolio,
      fireDoc,
      modelingSettings,
    ],
  );

  const historical = useMemo(
    () =>
      runHistoricalBacktest(
        fireDoc,
        effectiveStartingPortfolio,
        modelingSettings,
        derivedMix,
        currentYear,
      ),
    [
      currentYear,
      derivedMix,
      effectiveStartingPortfolio,
      fireDoc,
      modelingSettings,
    ],
  );

  const retirementPortfolioReal = useMemo(() => {
    const targetAge = Math.round(effectiveAssumptions.targetRetirementAge);
    const match = projection.rows.find((r) => r.age >= targetAge);
    const fallback = projection.rows[projection.rows.length - 1];
    if (match) return match.endingPortfolioReal;
    return fallback ? fallback.endingPortfolioReal : effectiveStartingPortfolio;
  }, [
    effectiveAssumptions.targetRetirementAge,
    effectiveStartingPortfolio,
    projection.rows,
  ]);

  const trinity = useMemo(
    () =>
      computeTrinitySummary(
        effectiveAssumptions,
        effectiveStartingPortfolio,
        retirementPortfolioReal,
        projection.fiTargetToday,
        modelingSettings,
        derivedMix,
      ),
    [
      derivedMix,
      effectiveAssumptions,
      effectiveStartingPortfolio,
      modelingSettings,
      projection.fiTargetToday,
      retirementPortfolioReal,
    ],
  );

  return {
    effectiveAssumptions,
    sources,
    effectiveStartingPortfolio,
    projection,
    modelingSettings,
    derivedMix,
    effectiveWeights,
    monteCarlo,
    historical,
    trinity,
  };
}

function ProjectionViewHeader({
  onGoToIncome,
  onGoToExpenses,
  onOpenModelsDetail,
}: {
  onGoToIncome?: (subTab?: FireIncomeSubTab) => void;
  onGoToExpenses?: () => void;
  onOpenModelsDetail: () => void;
}) {
  return (
    <div>
      <h1 className="font-display font-bold text-xl text-slate-900 dark:text-slate-50 tracking-tight">
        Future Forecast
      </h1>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl leading-relaxed">
        Forecast your financial trajectory using market models or your own{" "}
        {onGoToIncome ? (
          <button
            type="button"
            onClick={() => onGoToIncome()}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            income
          </button>
        ) : (
          "income"
        )}
        ,{" "}
        {onGoToExpenses ? (
          <button
            type="button"
            onClick={onGoToExpenses}
            className="font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            spending
          </button>
        ) : (
          "spending"
        )}
        , and return assumptions.{" "}
        <button
          type="button"
          onClick={onOpenModelsDetail}
          className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer whitespace-nowrap"
        >
          More detail
        </button>
      </p>
    </div>
  );
}

function resolveYearsUntilFi(
  isFiReachedNow: boolean,
  projectedFiYear: number | null,
  currentYear: number,
): number | null {
  if (isFiReachedNow) return 0;
  return projectedFiYear !== null
    ? Math.max(0, projectedFiYear - currentYear)
    : null;
}

function resolveHorizonYear(
  rows: FireProjectionRow[],
  currentYear: number,
  effectiveAssumptions: FireAssumptions,
): number {
  if (rows.length > 0) return rows[rows.length - 1].year;
  return (
    currentYear +
    Math.max(
      0,
      effectiveAssumptions.lifeExpectancyAge - effectiveAssumptions.currentAge,
    )
  );
}

function formatOverrideField(value: number | null | undefined): string {
  return value !== null && value !== undefined ? String(value) : "";
}

export function FireProjectionView({
  fireDoc,
  portfolioBalance,
  portfolioAsOfDate: _portfolioAsOfDate,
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
  const [internalSubTab, setInternalSubTab] =
    useState<FireProjectionSubTab>("overview");
  const activeSubTab = subTab ?? internalSubTab;
  const handleSelectSubTab = (tab: FireProjectionSubTab) => {
    setInternalSubTab(tab);
    onSelectSubTab?.(tab);
  };

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showScenarioBand, setShowScenarioBand] = useState(true);
  const [capBarChartYAxis, setCapBarChartYAxis] = useState(true);
  const [editingYearRow, setEditingYearRow] =
    useState<FireProjectionRow | null>(null);
  const [drillDownTarget, setDrillDownTarget] = useState<{
    year: number;
    metric: ProjectionDrillDownMetric;
  } | null>(null);
  const [ovIncome, setOvIncome] = useState("");
  const [ovExpenses, setOvExpenses] = useState("");
  const [ovNote, setOvNote] = useState("");
  const [isControlsExpanded, setIsControlsExpanded] = useState(false);
  const [activeControlInfo, setActiveControlInfo] =
    useState<ProjectionControlInfoKey | null>(null);
  const [activeModelInfo, setActiveModelInfo] =
    useState<ProjectionModelInfoKey | null>(null);
  const [isModelsDetailOpen, setIsModelsDetailOpen] = useState(false);

  const currentYear = new Date().getFullYear();
  const defaultSnapshotYear =
    new Date().getMonth() < 6 ? currentYear : currentYear + 1;
  const [selectedSnapshotYear, setSelectedSnapshotYear] =
    useState<number>(defaultSnapshotYear);

  const {
    effectiveAssumptions,
    sources,
    effectiveStartingPortfolio,
    projection,
    modelingSettings,
    derivedMix,
    effectiveWeights,
    monteCarlo,
    historical,
    trinity,
  } = useProjectionModels({ fireDoc, portfolioBalance, currentYear });

  const isReal = effectiveAssumptions.displayInRealDollars;
  const fmt = (val: number) =>
    formatCurrency(val, currency, { wholeDollars: true });
  const fmtNum = (val: number) => Math.round(val).toLocaleString("en-CA");

  const amountControls = useProjectionAmountControls({
    assumptions,
    sources,
    effectiveStartingPortfolioOverride:
      effectiveAssumptions.startingPortfolioOverride,
    fmt,
    onUpdateAssumptions,
  });

  const isFiReachedNow =
    projection.fiTargetToday > 0 &&
    effectiveStartingPortfolio >= projection.fiTargetToday;
  const yearsUntilFi = resolveYearsUntilFi(
    isFiReachedNow,
    projection.projectedFiYear,
    currentYear,
  );
  const horizonYear = resolveHorizonYear(
    projection.rows,
    currentYear,
    effectiveAssumptions,
  );
  const depletionYear =
    projection.depletionAge !== null
      ? currentYear +
        Math.max(0, projection.depletionAge - effectiveAssumptions.currentAge)
      : null;
  const swrRateDecimal =
    Math.max(0.5, effectiveAssumptions.safeWithdrawalRatePct) / 100;
  const currentMaxWithdrawal =
    Math.max(0, effectiveStartingPortfolio) * swrRateDecimal;
  const isEmptyPlan =
    effectiveStartingPortfolio <= 0 && effectiveAssumptions.annualExpenses <= 0;
  const customMixRawSum =
    modelingSettings.customEquityPct +
    modelingSettings.customBondPct +
    modelingSettings.customCashPct;
  const targetRetirementAge = Math.round(
    effectiveAssumptions.targetRetirementAge,
  );
  const minRetirementAge = Math.max(
    1,
    Math.round(effectiveAssumptions.currentAge),
  );
  const minHorizonAge = Math.max(1, targetRetirementAge);
  const displayedHorizonAge = Math.max(
    minHorizonAge,
    Math.round(effectiveAssumptions.lifeExpectancyAge),
  );
  const horizonSpanYears = Math.max(
    1,
    displayedHorizonAge - Math.round(effectiveAssumptions.currentAge) + 1,
  );
  const yearsToRetirement = Math.max(0, targetRetirementAge - minRetirementAge);
  const retirementYear = currentYear + yearsToRetirement;

  const basicMetrics = resolveBasicSummaryMetrics(
    projection,
    effectiveAssumptions,
    effectiveStartingPortfolio,
    isReal,
    depletionYear,
    horizonSpanYears,
  );

  const hasCelebratedRef = useRef(false);
  const parametersSectionRef = useRef<HTMLDivElement>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);

  const triggerCelebration = () => {
    setCelebrationKey((k) => k + 1);
    setShowCelebration(true);
  };

  useEffect(() => {
    if (activeSubTab !== "overview" || hasCelebratedRef.current || isEmptyPlan)
      return;
    const sessionKey = "clearfire_horizon_overview_celebrated_v1";
    try {
      if (window.sessionStorage.getItem(sessionKey) === "1") {
        hasCelebratedRef.current = true;
        return;
      }
      window.sessionStorage.setItem(sessionKey, "1");
    } catch {
      // Fall back to in-memory ref guard when sessionStorage is unavailable
    }
    hasCelebratedRef.current = true;
    setCelebrationKey((k) => k + 1);
    setShowCelebration(true);
  }, [activeSubTab, isEmptyPlan]);

  const incomeByPerson = useMemo(
    () =>
      computeIncomeByPersonForHorizon(
        fireDoc,
        projection.rows,
        currentYear,
        isReal,
      ),
    [currentYear, fireDoc, isReal, projection.rows],
  );
  const householdPeople = useMemo(
    () => fireDoc.incomeWorksheet?.people ?? [],
    [fireDoc.incomeWorksheet?.people],
  );
  const primaryPerson = useMemo(
    () =>
      householdPeople.find((p) => p.role === "primary") ??
      householdPeople[0] ??
      null,
    [householdPeople],
  );
  const spousePerson = useMemo(
    () => householdPeople.find((p) => p.role === "spouse") ?? null,
    [householdPeople],
  );

  const snapshotYearOptions = useMemo(() => {
    const targetYears = Array.from({ length: 5 }, (_, i) => currentYear + i);
    const matching = targetYears.filter((yr) =>
      projection.rows.some((r) => r.year === yr),
    );
    return matching.length > 0
      ? matching
      : projection.rows.slice(0, 5).map((r) => r.year);
  }, [currentYear, projection.rows]);

  const snapshotSwrStatusByYear = useMemo(() => {
    const map = new Map<number, boolean>();
    for (const yr of snapshotYearOptions) {
      const row = projection.rows.find((r) => r.year === yr);
      if (!row) continue;
      const startBalance = Math.max(
        0,
        isReal ? row.startingPortfolioReal : row.startingPortfolioNominal,
      );
      const totalExpenses = Math.max(
        0,
        isReal ? row.expensesReal : row.expensesNominal,
      );
      map.set(yr, totalExpenses <= startBalance * swrRateDecimal);
    }
    return map;
  }, [isReal, projection.rows, snapshotYearOptions, swrRateDecimal]);

  const activeSnapshotRow = useMemo(() => {
    return (
      projection.rows.find((r) => r.year === selectedSnapshotYear) ??
      projection.rows.find((r) => r.year === defaultSnapshotYear) ??
      projection.rows[0] ??
      null
    );
  }, [defaultSnapshotYear, projection.rows, selectedSnapshotYear]);
  const activeSnapshotYear = activeSnapshotRow?.year ?? currentYear;

  const currentYearPeopleAges = useMemo(
    () =>
      buildPeopleAgesForYear(
        householdPeople,
        sources.primaryName,
        effectiveAssumptions.currentAge,
        activeSnapshotYear,
        currentYear,
      ),
    [
      activeSnapshotYear,
      currentYear,
      effectiveAssumptions.currentAge,
      householdPeople,
      sources.primaryName,
    ],
  );

  const currentYearSnapshot = useMemo(
    () =>
      buildNearTermSnapshotData(
        fireDoc,
        activeSnapshotRow,
        currentYear,
        isReal,
        swrRateDecimal,
        effectiveAssumptions.safeWithdrawalRatePct,
      ),
    [
      activeSnapshotRow,
      currentYear,
      effectiveAssumptions.safeWithdrawalRatePct,
      fireDoc,
      isReal,
      swrRateDecimal,
    ],
  );

  const drillDownIdx = useMemo(() => {
    if (!drillDownTarget) return -1;
    return projection.rows.findIndex((r) => r.year === drillDownTarget.year);
  }, [drillDownTarget, projection.rows]);
  const drillDownRow = drillDownIdx >= 0 ? projection.rows[drillDownIdx] : null;
  const drillDownBreakdown = useMemo(
    () =>
      drillDownRow
        ? buildProjectionYearBreakdown(fireDoc, drillDownRow, currentYear)
        : null,
    [currentYear, drillDownRow, fireDoc],
  );

  const xTickIndices = useMemo(
    () => computeXTicks(projection.rows.length),
    [projection.rows.length],
  );
  const chartData = useMemo(
    () => buildTrajectoryChartData(projection, isReal, showScenarioBand),
    [projection, isReal, showScenarioBand],
  );
  const barChartData = useMemo(
    () =>
      buildCashflowBarChartData(
        projection,
        incomeByPerson,
        isReal,
        swrRateDecimal,
        capBarChartYAxis,
      ),
    [capBarChartYAxis, incomeByPerson, projection, isReal, swrRateDecimal],
  );

  const activeRow =
    hoveredIdx !== null && projection.rows[hoveredIdx]
      ? projection.rows[hoveredIdx]
      : null;

  const handleOpenYearOverride = (row: FireProjectionRow) => {
    const existing = yearOverrides[row.year];
    setEditingYearRow(row);
    setOvIncome(formatOverrideField(existing?.annualIncome));
    setOvExpenses(formatOverrideField(existing?.annualExpenses));
    setOvNote(existing?.note ?? "");
  };

  const handleSaveYearOverride = () => {
    if (!editingYearRow) return;
    const nextOverride = parseYearOverrideDraft(
      editingYearRow.year,
      ovIncome,
      ovExpenses,
      ovNote,
    );
    onUpdateYearOverride(editingYearRow.year, nextOverride);
    setEditingYearRow(null);
  };

  const updateRetirementAge = (nextAge: number) => {
    if (!Number.isFinite(nextAge)) return;
    const clamped = Math.max(
      minRetirementAge,
      Math.min(120, Math.round(nextAge)),
    );
    if (clamped === Math.round(assumptions.targetRetirementAge)) return;
    onUpdateAssumptions(
      (prev) => ({
        ...prev,
        targetRetirementAge: clamped,
        lifeExpectancyAge: Math.max(
          clamped,
          Math.round(prev.lifeExpectancyAge),
        ),
      }),
      `Set Retirement Age to ${clamped}`,
    );
  };

  const updateHorizonAge = (nextAge: number) => {
    if (!Number.isFinite(nextAge)) return;
    const clamped = Math.max(minHorizonAge, Math.min(120, Math.round(nextAge)));
    if (clamped === Math.round(assumptions.lifeExpectancyAge)) return;
    onUpdateAssumptions(
      (prev) => ({ ...prev, lifeExpectancyAge: clamped }),
      `Set Horizon Age to ${clamped}`,
    );
  };

  const commitSwr = (val: number) => {
    if (!Number.isFinite(val)) return;
    const clamped = Math.max(1.0, Math.min(10.0, Math.round(val * 10) / 10));
    amountControls.setDraftSwr(clamped);
    if (Math.abs(clamped - effectiveAssumptions.safeWithdrawalRatePct) > 0.01) {
      onUpdateAssumptions(
        (prev) => ({ ...prev, safeWithdrawalRatePct: clamped }),
        `Set Safe Withdrawal Rate to ${clamped}%`,
      );
    }
  };

  const openProjectionParameters = () => {
    setIsControlsExpanded(true);
    requestAnimationFrame(() => {
      parametersSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  };

  const handleDrillDown = (year: number, metric: ProjectionDrillDownMetric) => {
    setDrillDownTarget({ year, metric });
  };

  const showChecklistBanner = Boolean(
    checklistProgress &&
      !checklistProgress.isCoreComplete &&
      !fireDoc.setupChecklist?.bannerDismissed &&
      onOpenChecklist,
  );

  return (
    <div className="space-y-4">
      <FiCelebration
        active={showCelebration}
        triggerKey={celebrationKey}
        onComplete={() => setShowCelebration(false)}
      />

      <ProjectionViewHeader
        onGoToIncome={onGoToIncome}
        onGoToExpenses={onGoToExpenses}
        onOpenModelsDetail={() => setIsModelsDetailOpen(true)}
      />

      {showChecklistBanner && checklistProgress && onOpenChecklist && (
        <SetupChecklistBanner
          completed={checklistProgress.completed}
          total={checklistProgress.total}
          summaryText={checklistProgress.summaryText}
          onOpenChecklist={onOpenChecklist}
          onDismissChecklistBanner={onDismissChecklistBanner}
          todoTargets={todoTargets}
          onNavigateTodoTarget={onNavigateTodoTarget}
        />
      )}

      {!isControlsExpanded ? (
        <ProjectionCompactSummaryBar
          targetRetirementAge={targetRetirementAge}
          retirementYear={retirementYear}
          displayedHorizonAge={displayedHorizonAge}
          horizonYear={horizonYear}
          horizonSpanYears={horizonSpanYears}
          effectiveStartingPortfolio={effectiveStartingPortfolio}
          effectiveAssumptions={effectiveAssumptions}
          sources={sources}
          currency={currency}
          currentMaxWithdrawal={currentMaxWithdrawal}
          isReal={isReal}
          modelingSettings={modelingSettings}
          effectiveWeights={effectiveWeights}
          fmt={fmt}
          onExpand={() => setIsControlsExpanded(true)}
        />
      ) : (
        <ProjectionParametersPanel
          parametersSectionRef={parametersSectionRef}
          cashflowAnnualSummary={cashflowAnnualSummary}
          effectiveAssumptions={effectiveAssumptions}
          sources={sources}
          portfolioBalance={portfolioBalance}
          fiTargetToday={projection.fiTargetToday}
          currency={currency}
          targetRetirementAge={targetRetirementAge}
          minRetirementAge={minRetirementAge}
          yearsToRetirement={yearsToRetirement}
          retirementYear={retirementYear}
          displayedHorizonAge={displayedHorizonAge}
          minHorizonAge={minHorizonAge}
          horizonYear={horizonYear}
          horizonSpanYears={horizonSpanYears}
          currentMaxWithdrawal={currentMaxWithdrawal}
          draftSwr={amountControls.draftSwr}
          isReal={isReal}
          startingBalanceDraft={amountControls.startingBalanceDraft}
          isStartingBalanceFocused={amountControls.isStartingBalanceFocused}
          annualIncomeDraft={amountControls.annualIncomeDraft}
          isAnnualIncomeFocused={amountControls.isAnnualIncomeFocused}
          annualExpensesDraft={amountControls.annualExpensesDraft}
          isAnnualExpensesFocused={amountControls.isAnnualExpensesFocused}
          modelingSettings={modelingSettings}
          derivedMix={derivedMix}
          effectiveWeights={effectiveWeights}
          customMixRawSum={customMixRawSum}
          fmt={fmt}
          onCollapse={() => setIsControlsExpanded(false)}
          onOpenControlInfo={setActiveControlInfo}
          onUpdateAssumptions={onUpdateAssumptions}
          onUpdateModelingSettings={onUpdateModelingSettings}
          onUpdateRetirementAge={updateRetirementAge}
          onUpdateHorizonAge={updateHorizonAge}
          onCommitSwr={commitSwr}
          onStartingBalanceFocusChange={
            amountControls.setIsStartingBalanceFocused
          }
          onStartingBalanceDraftChange={(nextRaw) => {
            amountControls.setStartingBalanceDraft(nextRaw);
            const roundedVal = parseInlineDirectAmount(nextRaw);
            if (roundedVal !== null) {
              onUpdateAssumptions(
                (prev) => ({ ...prev, startingPortfolioOverride: roundedVal }),
                `Set Starting Balance override to ${fmt(roundedVal)}`,
              );
            }
          }}
          onCommitStartingBalance={amountControls.commitStartingBalanceOverride}
          onResetStartingBalance={amountControls.resetStartingBalanceOverride}
          onAnnualIncomeFocusChange={amountControls.setIsAnnualIncomeFocused}
          onAnnualIncomeDraftChange={(nextRaw) => {
            amountControls.setAnnualIncomeDraft(nextRaw);
            const nextVal = parseInlineDirectAmount(nextRaw);
            if (nextVal !== null) {
              amountControls.applyWorksheetAwareAmount("income", nextVal);
            }
          }}
          onCommitAnnualIncome={(raw) =>
            amountControls.commitWorksheetAmount("income", raw)
          }
          onResetAnnualIncome={amountControls.resetAnnualIncomeOverride}
          onAnnualExpensesFocusChange={
            amountControls.setIsAnnualExpensesFocused
          }
          onAnnualExpensesDraftChange={(nextRaw) => {
            amountControls.setAnnualExpensesDraft(nextRaw);
            const nextVal = parseInlineDirectAmount(nextRaw);
            if (nextVal !== null) {
              amountControls.applyWorksheetAwareAmount("expenses", nextVal);
            }
          }}
          onCommitAnnualExpenses={(raw) =>
            amountControls.commitWorksheetAmount("expenses", raw)
          }
          onResetAnnualExpenses={amountControls.resetAnnualExpensesOverride}
          onGoToPortfolio={onGoToPortfolio}
          onGoToIncome={onGoToIncome}
          onGoToExpenses={onGoToExpenses}
        />
      )}

      <SubpageTabs
        ariaLabel="Future Forecast sections"
        tabs={PROJECTION_TABS}
        activeId={activeSubTab}
        onSelect={handleSelectSubTab}
      />

      <KeepAliveTabs
        active={activeSubTab}
        renderers={{
          overview: () => (
            <FireProjectionOverviewTab
              isEmptyPlan={isEmptyPlan}
              isReal={isReal}
              currency={currency}
              currentYear={currentYear}
              displayedHorizonAge={displayedHorizonAge}
              horizonYear={horizonYear}
              depletionYear={depletionYear}
              isFiReachedNow={isFiReachedNow}
              safeWithdrawalRatePct={effectiveAssumptions.safeWithdrawalRatePct}
              projection={projection}
              basicMetrics={basicMetrics}
              trinity={trinity}
              monteCarlo={monteCarlo}
              historical={historical}
              snapshotYearOptions={snapshotYearOptions}
              snapshotSwrStatusByYear={snapshotSwrStatusByYear}
              activeSnapshotYear={activeSnapshotYear}
              currentYearSnapshot={currentYearSnapshot}
              currentYearPeopleAges={currentYearPeopleAges}
              people={householdPeople}
              fmt={fmt}
              onSelectSnapshotYear={setSelectedSnapshotYear}
              onCelebrate={triggerCelebration}
              onOpenModelInfo={setActiveModelInfo}
              onSelectSubTab={handleSelectSubTab}
              onDrillDown={handleDrillDown}
              onGoToPortfolio={onGoToPortfolio}
              onGoToPeopleAccounts={onGoToPeopleAccounts}
              onGoToIncome={onGoToIncome}
              onGoToExpenses={onGoToExpenses}
            />
          ),
          basic: () => (
            <FireProjectionBasicTab
              fireDoc={fireDoc}
              effectiveAssumptions={effectiveAssumptions}
              sources={sources}
              projection={projection}
              basicMetrics={basicMetrics}
              chartData={chartData}
              barChartData={barChartData}
              xTickIndices={xTickIndices}
              activeRow={activeRow}
              hoveredIdx={hoveredIdx}
              showScenarioBand={showScenarioBand}
              capBarChartYAxis={capBarChartYAxis}
              isEmptyPlan={isEmptyPlan}
              isReal={isReal}
              currency={currency}
              currentYear={currentYear}
              displayedHorizonAge={displayedHorizonAge}
              horizonYear={horizonYear}
              depletionYear={depletionYear}
              isFiReachedNow={isFiReachedNow}
              yearsUntilFi={yearsUntilFi}
              primaryPerson={primaryPerson}
              spousePerson={spousePerson}
              householdPeople={householdPeople}
              fmt={fmt}
              fmtNum={fmtNum}
              onCelebrate={triggerCelebration}
              onToggleScenarioBand={setShowScenarioBand}
              onToggleCapYAxis={setCapBarChartYAxis}
              onHoverIdx={setHoveredIdx}
              onDrillDown={handleDrillDown}
              onEditYear={handleOpenYearOverride}
              onUpdateAssumptions={onUpdateAssumptions}
              onUpdateIncomeWorksheet={onUpdateIncomeWorksheet}
              onGoToPortfolio={onGoToPortfolio}
              onGoToIncome={onGoToIncome}
              onGoToExpenses={onGoToExpenses}
            />
          ),
          montecarlo: () => (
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
              onGoToPortfolio={() => onGoToPortfolio("assets")}
              onGoToIncome={
                onGoToIncome ? () => onGoToIncome("employment") : undefined
              }
              onGoToExpenses={onGoToExpenses}
              onCelebrate={triggerCelebration}
            />
          ),
          backtesting: () => (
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
              onGoToPortfolio={() => onGoToPortfolio("assets")}
              onGoToIncome={
                onGoToIncome ? () => onGoToIncome("employment") : undefined
              }
              onGoToExpenses={onGoToExpenses}
              onCelebrate={triggerCelebration}
            />
          ),
        }}
      />

      <FireProjectionDrillDownSheet
        row={drillDownRow}
        metric={drillDownTarget?.metric ?? "income"}
        breakdown={drillDownBreakdown}
        isReal={isReal}
        currency={currency}
        canPrevYear={drillDownIdx > 0}
        canNextYear={
          drillDownIdx >= 0 && drillDownIdx < projection.rows.length - 1
        }
        onStepYear={(delta) => {
          if (drillDownIdx < 0 || !drillDownTarget) return;
          const nextRow = projection.rows[drillDownIdx + delta];
          if (nextRow) {
            setDrillDownTarget({
              year: nextRow.year,
              metric: drillDownTarget.metric,
            });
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

      {editingYearRow && (
        <YearOverrideModal
          editingYearRow={editingYearRow}
          existingOverride={yearOverrides[editingYearRow.year]}
          ovIncome={ovIncome}
          ovExpenses={ovExpenses}
          ovNote={ovNote}
          onChangeIncome={setOvIncome}
          onChangeExpenses={setOvExpenses}
          onChangeNote={setOvNote}
          onClearOverride={() => {
            onUpdateYearOverride(editingYearRow.year, null);
            setEditingYearRow(null);
          }}
          onSave={handleSaveYearOverride}
          onClose={() => setEditingYearRow(null)}
        />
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
