import type { ChecklistUseCase, FireDocument } from "../types/fire";
import { formatCurrency } from "./defaults";
import { DEFAULT_FIRE_ASSUMPTIONS } from "./fireDefaults";
import { summarizeExpenseWorksheet } from "./fireExpenseWorksheet";
import {
  calculateAgeFromBirthYear,
  summarizeIncomeWorksheet,
} from "./fireIncomeWorksheet";
import { summarizePortfolio } from "./firePortfolio";
import type {
  FireExpenseSubTab,
  FireIncomeSubTab,
  FireNavTab,
  FirePeopleAccountsSubTab,
  FirePortfolioSubTab,
  FireProjectionSubTab,
} from "./urlRouting";

export type { ChecklistUseCase, FirePortfolioSubTab };

export type ChecklistStage = "collect" | "enter";

export interface ChecklistUseCaseMeta {
  id: ChecklistUseCase;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  welcomeDescription: string;
  collectHint: string;
  bannerSummary: string;
  includesPortfolio: boolean;
  planningDepth: "none" | "quick" | "full";
}

export const DEFAULT_CHECKLIST_USE_CASE: ChecklistUseCase = "full_planning";

export const CHECKLIST_USE_CASES: ChecklistUseCaseMeta[] = [
  {
    id: "portfolio",
    code: "1",
    label: "Portfolio tracking",
    shortLabel: "Portfolio tracking",
    description:
      "Track balances, asset mix, and valuations across financial institutions over time.",
    welcomeDescription:
      "Track account balances, asset mix, and historical valuations across your financial institutions over time. Ideal if you want a clear view of your net worth without modeling retirement income or spending.",
    collectHint:
      "Only current and optional past account statements are needed—skip income and spending.",
    bannerSummary:
      "Gather your latest account statements to track balances across institutions.",
    includesPortfolio: true,
    planningDepth: "none",
  },
  {
    id: "full_planning",
    code: "2a",
    label: "Full retirement plan",
    shortLabel: "Full retirement plan",
    description:
      "Complete retirement modeling using T4s, pensions, living expenses, and tax estimates.",
    welcomeDescription:
      "Build a comprehensive retirement plan with household ages, employment income, CPP/OAS pensions, living expenses, and tax brackets. Best for detailed, year-by-year cashflow and financial independence projections.",
    collectHint:
      "Latest T4 slips, investment totals, and spending statements give the most accurate forecast.",
    bannerSummary:
      "Gather your T4s, investment balances, and spending statements for a detailed plan.",
    includesPortfolio: false,
    planningDepth: "full",
  },
  {
    id: "quick_planning",
    code: "2b",
    label: "Quick retirement plan",
    shortLabel: "Quick retirement plan",
    description:
      'Fast "back of the napkin" FI projection using just the minimum numbers needed.',
    welcomeDescription:
      "Get a fast financial independence estimate using just three ballpark numbers: current savings, annual income, and annual spending. Great for testing safe withdrawal rates and scenarios in minutes without entering individual accounts.",
    collectHint:
      "No account-by-account entry or T4 slips required—3 rough estimates get you started in minutes.",
    bannerSummary:
      "Use 3 rough estimates (savings, income, spending) for a quick FI projection.",
    includesPortfolio: false,
    planningDepth: "quick",
  },
];

export function getChecklistUseCaseMeta(
  useCase?: ChecklistUseCase,
): ChecklistUseCaseMeta {
  const normalized: ChecklistUseCase =
    useCase === "portfolio_full"
      ? "full_planning"
      : useCase === "portfolio_quick"
        ? "quick_planning"
        : (useCase ?? DEFAULT_CHECKLIST_USE_CASE);

  return (
    CHECKLIST_USE_CASES.find((u) => u.id === normalized) ??
    CHECKLIST_USE_CASES.find((u) => u.id === DEFAULT_CHECKLIST_USE_CASE) ??
    CHECKLIST_USE_CASES[0]
  );
}

export interface ChecklistDestination {
  label: string;
  fireTab: FireNavTab;
  projectionSubTab?: FireProjectionSubTab;
  portfolioSubTab?: FirePortfolioSubTab;
  incomeSubTab?: FireIncomeSubTab;
  expenseSubTab?: FireExpenseSubTab;
  peopleSubTab?: FirePeopleAccountsSubTab;
}

export interface FireChecklistItem {
  id: string;
  stage: ChecklistStage;
  stepNumber: string;
  title: string;
  description: string;
  tip: string;
  optional?: boolean;
  isAutoCompleted: boolean;
  isChecked: boolean;
  statusDetail: string;
  destination?: ChecklistDestination;
  secondaryDestinations?: ChecklistDestination[];
}

export interface FireChecklistSummary {
  useCase: ChecklistUseCase;
  useCaseMeta: ChecklistUseCaseMeta;
  collectItems: FireChecklistItem[];
  enterItems: FireChecklistItem[];
  allItems: FireChecklistItem[];
  collectCompletedCount: number;
  collectTotalCount: number;
  enterCompletedCount: number;
  enterTotalCount: number;
  completedCount: number;
  totalCount: number;
  completionPct: number;
  isCoreComplete: boolean;
  hasAnyManualChecks: boolean;
}

export interface FirePageTodoTarget {
  id: "people" | "portfolio" | "income" | "expenses";
  label: string;
  actionLabel: string;
  fireTab: FireNavTab;
  portfolioSubTab?: FirePortfolioSubTab;
  incomeSubTab?: FireIncomeSubTab;
  expenseSubTab?: FireExpenseSubTab;
}

export interface FirePageTodos {
  people: boolean;
  portfolio: boolean;
  income: boolean;
  expenses: boolean;
  portfolioAssets: boolean;
  portfolioAssetClasses: boolean;
  incomeEmployment: boolean;
  incomePensions: boolean;
  expenseRegular: boolean;
  byNavTab: Partial<Record<FireNavTab, string>>;
  targets: FirePageTodoTarget[];
}

function numberChecklistItems(
  items: Omit<FireChecklistItem, "stepNumber">[],
): FireChecklistItem[] {
  return items.map((item, idx) => ({
    ...item,
    stepNumber: String(idx + 1).padStart(2, "0"),
  }));
}

interface FireChecklistMetrics {
  useCase: ChecklistUseCase;
  useCaseMeta: ChecklistUseCaseMeta;
  includesPortfolio: boolean;
  planningDepth: ChecklistUseCaseMeta["planningDepth"];
  peopleCount: number;
  primaryAge: number;
  peopleCustomized: boolean;
  assetCount: number;
  accountCount: number;
  institutionCount: number;
  valuationCount: number;
  assetsWithAllocationsCount: number;
  totalBalance: number;
  portfolioHasData: boolean;
  hasStartingBalanceOverride: boolean;
  assetClassesConfigured: boolean;
  valuationsConfigured: boolean;
  employmentCount: number;
  employmentConfigured: boolean;
  pensionsConfigured: boolean;
  incomeSummary: ReturnType<typeof summarizeIncomeWorksheet> | null;
  expenseSummary: ReturnType<typeof summarizeExpenseWorksheet>;
  hasCustomBaselineExpenses: boolean;
  expensesConfigured: boolean;
  quickCashflowConfigured: boolean;
  agesCustomized: boolean;
  projectionAssumptionsTouched: boolean;
  fmt: (n: number) => string;
  resolveChecked: (id: string, isAuto: boolean) => boolean;
  isManuallyChecked: (id: string) => boolean;
}

function isPrimaryPersonCustomized(
  people: NonNullable<FireDocument["incomeWorksheet"]>["people"],
  primaryPerson:
    | NonNullable<FireDocument["incomeWorksheet"]>["people"][number]
    | null,
  currentYear: number,
): boolean {
  if (people.length > 1) return true;
  if (!primaryPerson) return false;
  return (
    primaryPerson.name.trim() !== "Primary Planner" ||
    primaryPerson.birthYear !==
      currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge
  );
}

function collectPortfolioChecklistMetrics(
  fireDoc: FireDocument,
  people: NonNullable<FireDocument["incomeWorksheet"]>["people"],
) {
  const portfolioSummary = summarizePortfolio(
    fireDoc.portfolio,
    people,
    fireDoc.accounts,
    fireDoc.institutionActiveRanges,
  );
  const assetCount = fireDoc.portfolio.assets.length;
  const accountCount = fireDoc.accounts.length;
  const securityById = new Map(
    (fireDoc.portfolio.securities ?? []).map((s) => [s.id, s]),
  );
  const assetsWithAllocationsCount = fireDoc.portfolio.assets.filter((a) => {
    const sec = a.securityId ? securityById.get(a.securityId) : undefined;
    const effective =
      sec && !a.overrideSecurityAllocations ? sec.allocations : a.allocations;
    return (effective?.length ?? 0) > 0;
  }).length;
  const valuationCount = fireDoc.portfolio.valuations?.length ?? 0;

  return {
    assetCount,
    accountCount,
    institutionCount: fireDoc.institutions.length,
    valuationCount,
    assetsWithAllocationsCount,
    totalBalance: portfolioSummary.totalBalance,
    portfolioHasData:
      assetCount > 0 || (accountCount > 0 && portfolioSummary.totalBalance > 0),
    hasStartingBalanceOverride:
      fireDoc.assumptions.startingPortfolioOverride !== null,
    assetClassesConfigured: assetCount > 0 && assetsWithAllocationsCount > 0,
    valuationsConfigured: valuationCount > 0,
  };
}

function collectAssumptionsChecklistFlags(
  assumptions: FireDocument["assumptions"],
  employmentConfigured: boolean,
  expensesConfigured: boolean,
) {
  const hasCustomBaselineExpenses =
    assumptions.annualExpenses !== DEFAULT_FIRE_ASSUMPTIONS.annualExpenses;
  const hasCustomBaselineIncome =
    assumptions.annualIncome !== DEFAULT_FIRE_ASSUMPTIONS.annualIncome;
  return {
    hasCustomBaselineExpenses,
    quickCashflowConfigured:
      assumptions.annualIncomeOverride !== null ||
      assumptions.annualExpensesOverride !== null ||
      hasCustomBaselineIncome ||
      hasCustomBaselineExpenses ||
      employmentConfigured ||
      expensesConfigured,
    agesCustomized:
      assumptions.currentAge !== DEFAULT_FIRE_ASSUMPTIONS.currentAge ||
      assumptions.targetRetirementAge !==
        DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge ||
      assumptions.lifeExpectancyAge !==
        DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge,
    projectionAssumptionsTouched:
      assumptions.targetRetirementAge !==
        DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge ||
      assumptions.lifeExpectancyAge !==
        DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge ||
      assumptions.safeWithdrawalRatePct !==
        DEFAULT_FIRE_ASSUMPTIONS.safeWithdrawalRatePct,
  };
}

function collectFireChecklistMetrics(
  fireDoc: FireDocument,
  currentYear: number,
): FireChecklistMetrics {
  const useCaseMeta = getChecklistUseCaseMeta(fireDoc.setupChecklist?.useCase);
  const checkedSet = new Set(fireDoc.setupChecklist?.checkedIds ?? []);
  const uncheckedAutoSet = new Set(
    fireDoc.setupChecklist?.uncheckedAutoIds ?? [],
  );
  const currency = fireDoc.currency || "CAD";
  const fmt = (n: number) =>
    formatCurrency(n, currency, { wholeDollars: true });

  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson =
    people.find((p) => p.role === "primary") ?? people[0] ?? null;
  const primaryAge = primaryPerson
    ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
    : fireDoc.assumptions.currentAge;

  const portfolioStats = collectPortfolioChecklistMetrics(fireDoc, people);

  const incomeSummary = fireDoc.incomeWorksheet
    ? summarizeIncomeWorksheet(fireDoc.incomeWorksheet, currentYear)
    : null;
  const employmentCount = fireDoc.incomeWorksheet?.employmentItems.length ?? 0;
  const hasGovPensions = Boolean(
    fireDoc.incomeWorksheet?.pensions.some(
      (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0,
    ),
  );
  const customPensionCount =
    fireDoc.incomeWorksheet?.customPensions?.length ?? 0;

  const lifespanYears = Math.max(
    1,
    Math.round(fireDoc.assumptions.lifeExpectancyAge) -
      Math.round(primaryAge) +
      1,
  );
  const expenseSummary = summarizeExpenseWorksheet(fireDoc.expenseWorksheet, {
    currentYear,
    lifespanYears,
  });

  const hasCustomBaselineExpenses =
    fireDoc.assumptions.annualExpenses !==
    DEFAULT_FIRE_ASSUMPTIONS.annualExpenses;
  const employmentConfigured = employmentCount > 0;
  const expensesConfigured =
    expenseSummary.activeAnnualCount > 0 ||
    expenseSummary.activePeriodicCount > 0 ||
    hasCustomBaselineExpenses;

  const assumptionFlags = collectAssumptionsChecklistFlags(
    fireDoc.assumptions,
    employmentConfigured,
    expensesConfigured,
  );

  return {
    useCase: useCaseMeta.id,
    useCaseMeta,
    includesPortfolio: useCaseMeta.includesPortfolio,
    planningDepth: useCaseMeta.planningDepth,
    peopleCount: people.length,
    primaryAge,
    peopleCustomized: isPrimaryPersonCustomized(
      people,
      primaryPerson,
      currentYear,
    ),
    ...portfolioStats,
    employmentCount,
    employmentConfigured,
    pensionsConfigured: hasGovPensions || customPensionCount > 0,
    incomeSummary,
    expenseSummary,
    expensesConfigured,
    ...assumptionFlags,
    fmt,
    resolveChecked: (id, isAuto) =>
      isAuto ? !uncheckedAutoSet.has(id) : checkedSet.has(id),
    isManuallyChecked: (id) => checkedSet.has(id),
  };
}

type ChecklistItemDraft = Omit<FireChecklistItem, "stepNumber">;

function buildFullCollectT4Item(m: FireChecklistMetrics): ChecklistItemDraft {
  const checked = m.isManuallyChecked("collect_income_t4");
  return {
    id: "collect_income_t4",
    stage: "collect",
    title: "Gather T4 slips & recent pay stubs",
    description:
      "Pull your latest T4 (Box 14 employment income) for each working adult in your household. If your compensation changed recently, check a recent pay stub for your current annualized salary and note expected annual raises.",
    tip: "Use gross (before-tax) annual employment income—taxes in retirement are modeled separately.",
    isAutoCompleted: false,
    isChecked: checked,
    statusDetail: checked ? "Gathered" : "Ready to collect",
  };
}

function buildStatementsCollectItem(
  m: FireChecklistMetrics,
): ChecklistItemDraft {
  const checked = m.isManuallyChecked("collect_account_statements");
  return {
    id: "collect_account_statements",
    stage: "collect",
    title: "Collect latest bank & investment statements",
    description: m.includesPortfolio
      ? "Download or open the latest statement for every savings, chequing, TFSA, RRSP, RESP, GIC, and non-registered account. Note each institution, account type, owner, and current total balance."
      : "Check the current total balance of your savings and investment accounts so your starting portfolio reflects reality.",
    tip: "Statement balances are far easier and faster than exporting full multi-year transaction CSVs.",
    isAutoCompleted: false,
    isChecked: checked,
    statusDetail: checked ? "Gathered" : "Ready to collect",
  };
}

function buildHistoricalSnapshotsCollectItem(
  m: FireChecklistMetrics,
): ChecklistItemDraft {
  const checked = m.isManuallyChecked("collect_historical_snapshots");
  return {
    id: "collect_historical_snapshots",
    stage: "collect",
    title: "Grab past statements for trend history",
    description:
      "Optional: pull a few older year-end or quarterly statements so you can backfill Valuation snapshots and see portfolio growth over time across institutions.",
    tip: "You can always start with today’s balance and add past or future snapshots whenever you like.",
    optional: true,
    isAutoCompleted: false,
    isChecked: checked,
    statusDetail: checked ? "Gathered" : "Optional",
  };
}

function buildFullSpendingAndPensionsCollectItems(
  m: FireChecklistMetrics,
): ChecklistItemDraft[] {
  const expChecked = m.isManuallyChecked("collect_expense_statements");
  const penChecked = m.isManuallyChecked("collect_pensions_timeline");
  return [
    {
      id: "collect_expense_statements",
      stage: "collect",
      title: "Review credit card & bank statements for spending",
      description:
        "Look through 3–12 months of credit card and chequing statements to total your recurring living expenses (housing, groceries, utilities, transit, insurance, discretionary). Jot down big irregular costs too, like a car replacement, roof repair, or major trips.",
      tip: "Statement totals are less granular than importing every transaction into ClearCashflow, but much faster for building an accurate retirement budget.",
      isAutoCompleted: false,
      isChecked: expChecked,
      statusDetail: expChecked ? "Gathered" : "Ready to collect",
    },
    {
      id: "collect_pensions_timeline",
      stage: "collect",
      title: "Look up CPP, OAS & workplace pension estimates",
      description:
        "Sign into My Service Canada Account (or check a workplace DB pension statement) for your estimated annual CPP and OAS payouts at age 65, and pick a rough target retirement age and life expectancy horizon.",
      tip: "Rough estimates work fine to start (for example, $10,000–$14,000/yr CPP and ~$8,500/yr OAS at 65) and can be refined anytime.",
      optional: true,
      isAutoCompleted: false,
      isChecked: penChecked,
      statusDetail: penChecked ? "Gathered" : "Optional",
    },
  ];
}

function buildQuickCollectItem(m: FireChecklistMetrics): ChecklistItemDraft {
  const quickId = m.includesPortfolio
    ? "collect_quick_cashflow_estimate"
    : "collect_quick_estimates";
  const checked = m.isManuallyChecked(quickId);
  return {
    id: quickId,
    stage: "collect",
    title: m.includesPortfolio
      ? "Estimate rough annual income & spending"
      : "Jot down 3 rough numbers",
    description: m.includesPortfolio
      ? "Pick ballpark figures for your total gross annual household income and total annual living expenses. No need to itemize individual line items."
      : "Write down rough estimates for (1) total investable savings today, (2) gross annual household income, and (3) total annual living expenses.",
    tip: 'Ballpark figures are plenty for a "back of the napkin" check—you can add detailed worksheets later anytime.',
    isAutoCompleted: false,
    isChecked: checked,
    statusDetail: checked ? "Estimated" : "Quick estimate",
  };
}

function buildCollectChecklistItems(
  m: FireChecklistMetrics,
): ChecklistItemDraft[] {
  const items: ChecklistItemDraft[] = [];

  if (m.planningDepth === "full") {
    items.push(buildFullCollectT4Item(m));
  }
  if (m.includesPortfolio || m.planningDepth === "full") {
    items.push(buildStatementsCollectItem(m));
  }
  if (m.includesPortfolio && m.planningDepth === "none") {
    items.push(buildHistoricalSnapshotsCollectItem(m));
  }
  if (m.planningDepth === "full") {
    items.push(...buildFullSpendingAndPensionsCollectItems(m));
  }
  if (m.planningDepth === "quick") {
    items.push(buildQuickCollectItem(m));
  }

  return items;
}

function buildAccountsPortfolioEnterItem(
  fireDoc: FireDocument,
  m: FireChecklistMetrics,
): ChecklistItemDraft {
  const startReady = m.includesPortfolio
    ? m.portfolioHasData
    : m.portfolioHasData || m.hasStartingBalanceOverride;
  let statusDetail = "No accounts or assets added";
  if (m.assetCount > 0) {
    statusDetail = `${m.institutionCount} FIs · ${m.accountCount} accts · ${m.assetCount} assets · ${m.fmt(m.totalBalance)}`;
  } else if (m.hasStartingBalanceOverride && !m.includesPortfolio) {
    statusDetail = `Override ${m.fmt(fireDoc.assumptions.startingPortfolioOverride ?? 0)}`;
  } else if (m.accountCount > 0 || m.institutionCount > 0) {
    statusDetail = `${m.accountCount} ${m.accountCount === 1 ? "account" : "accounts"} · Add asset balances`;
  }

  return {
    id: "enter_accounts_portfolio",
    stage: "enter",
    title: m.includesPortfolio
      ? "Add financial institutions, accounts & balances"
      : "Enter starting portfolio balance (or accounts)",
    description: m.includesPortfolio
      ? "Create each financial institution and account (RRSP, TFSA, Cash, Non-Registered, RESP), then enter the current balance or holdings from your statements."
      : "Add your accounts in Portfolio—or simply enter a Starting Balance override on Future Forecast if you prefer not to track individual institutions.",
    tip: "You can add one holding per account using its total statement balance—no need to list every individual stock or ETF.",
    isAutoCompleted: startReady,
    isChecked: m.resolveChecked("enter_accounts_portfolio", startReady),
    statusDetail,
    destination: {
      label: "Open Portfolio Assets",
      fireTab: "portfolio",
      portfolioSubTab: "assets",
    },
    ...(m.includesPortfolio
      ? {}
      : {
          secondaryDestinations: [
            {
              label: "Use Override",
              fireTab: "projection",
              projectionSubTab: "overview",
            },
          ],
        }),
  };
}

function buildAssetClassesEnterItem(
  m: FireChecklistMetrics,
): ChecklistItemDraft {
  let classDetail = "Optional · Not configured";
  if (m.assetClassesConfigured) {
    classDetail = `${m.assetsWithAllocationsCount}/${m.assetCount} assets classified`;
  } else if (m.assetCount > 0) {
    classDetail = "Optional · Assign in Assets";
  }

  return {
    id: "enter_asset_classes",
    stage: "enter",
    title: "Classify asset classes & optional geography",
    description:
      "Assign Equities, Fixed Income / Bonds, and Cash percentages on your assets—plus optional geographic splits—to unlock Portfolio allocation charts and better modeling.",
    tip: "Skip for now if you only need total balances by financial institution.",
    optional: true,
    isAutoCompleted: m.assetClassesConfigured,
    isChecked: m.resolveChecked(
      "enter_asset_classes",
      m.assetClassesConfigured,
    ),
    statusDetail: classDetail,
    destination: {
      label: "Open Assets",
      fireTab: "portfolio",
      portfolioSubTab: "assets",
    },
  };
}

function buildValuationsEnterItem(m: FireChecklistMetrics): ChecklistItemDraft {
  const snapshotNoun = m.valuationCount === 1 ? "snapshot" : "snapshots";
  return {
    id: "enter_valuations_snapshot",
    stage: "enter",
    title: "Review or add dated Valuation snapshots",
    description:
      "Save a dated snapshot whenever your balances update so you can track portfolio growth across financial institutions, accounts, and assets over time.",
    tip: "Adding snapshots monthly, quarterly, or annually builds your historical net worth chart.",
    optional: m.planningDepth !== "none",
    isAutoCompleted: m.valuationsConfigured,
    isChecked: m.resolveChecked(
      "enter_valuations_snapshot",
      m.valuationsConfigured,
    ),
    statusDetail: m.valuationsConfigured
      ? `${m.valuationCount} ${snapshotNoun} saved`
      : "No valuation snapshots yet",
    destination: {
      label: "Open Valuations",
      fireTab: "portfolio",
      portfolioSubTab: "valuations",
    },
  };
}

function buildPortfolioEnterItems(
  fireDoc: FireDocument,
  m: FireChecklistMetrics,
): ChecklistItemDraft[] {
  const items: ChecklistItemDraft[] = [];

  if (m.includesPortfolio || m.planningDepth === "full") {
    items.push(buildAccountsPortfolioEnterItem(fireDoc, m));
  }

  if (m.includesPortfolio) {
    items.push(buildAssetClassesEnterItem(m), buildValuationsEnterItem(m));
  }

  return items;
}

function buildQuickPlanEnterItems(
  fireDoc: FireDocument,
  m: FireChecklistMetrics,
): Omit<FireChecklistItem, "stepNumber">[] {
  const items: Omit<FireChecklistItem, "stepNumber">[] = [
    {
      id: "enter_quick_ages",
      stage: "enter",
      title: "Set current age, target retirement age & horizon",
      description:
        "Confirm how many years you plan to keep working and what age your portfolio needs to last through (e.g., Age 90 or 95).",
      tip: "Adjust Horizon Age anytime in the top Projection Parameters panel.",
      isAutoCompleted: m.agesCustomized,
      isChecked: m.resolveChecked("enter_quick_ages", m.agesCustomized),
      statusDetail: `Age ${fireDoc.assumptions.currentAge} · Retire ${fireDoc.assumptions.targetRetirementAge} · Horizon ${fireDoc.assumptions.lifeExpectancyAge}`,
      destination: {
        label: "Open Basic Settings",
        fireTab: "projection",
        projectionSubTab: "basic",
      },
    },
  ];

  if (!m.includesPortfolio) {
    const quickBalanceReady =
      m.hasStartingBalanceOverride || m.portfolioHasData;
    let balDetail = "Not set yet";
    if (m.hasStartingBalanceOverride) {
      balDetail = `Override ${m.fmt(fireDoc.assumptions.startingPortfolioOverride ?? 0)}`;
    } else if (m.portfolioHasData) {
      balDetail = `Using Portfolio (${m.fmt(m.totalBalance)})`;
    }
    items.push({
      id: "enter_quick_starting_balance",
      stage: "enter",
      title: "Enter a rough Starting Balance override",
      description:
        "Expand Projection Parameters at the top of Future Forecast and type your total investable savings into Starting Balance—no account or FI setup needed.",
      tip: "You can always switch to full Portfolio tracking later and clear the override.",
      isAutoCompleted: quickBalanceReady,
      isChecked: m.resolveChecked(
        "enter_quick_starting_balance",
        quickBalanceReady,
      ),
      statusDetail: balDetail,
      destination: {
        label: "Open Future Forecast",
        fireTab: "projection",
        projectionSubTab: "overview",
      },
    });
  }

  items.push({
    id: "enter_quick_cashflow",
    stage: "enter",
    title: "Enter rough annual income & spending baselines",
    description:
      "Set single annual baseline numbers for household income and living expenses inside the Basic projection tab—no need to build full worksheets.",
    tip: "You can refine with detailed streams, pensions, or periodic expenses anytime later.",
    isAutoCompleted: m.quickCashflowConfigured,
    isChecked: m.resolveChecked(
      "enter_quick_cashflow",
      m.quickCashflowConfigured,
    ),
    statusDetail: `Income ${m.fmt(
      fireDoc.assumptions.annualIncomeOverride ??
        fireDoc.assumptions.annualIncome,
    )}/yr · Expenses ${m.fmt(
      fireDoc.assumptions.annualExpensesOverride ??
        fireDoc.assumptions.annualExpenses,
    )}/yr`,
    destination: {
      label: "Open Basic Tab",
      fireTab: "projection",
      projectionSubTab: "basic",
    },
  });

  return items;
}

function buildFullPlanEnterItems(
  fireDoc: FireDocument,
  m: FireChecklistMetrics,
): Omit<FireChecklistItem, "stepNumber">[] {
  const pensionSum =
    (m.incomeSummary?.activeCppTotal ?? 0) +
    (m.incomeSummary?.activeOasTotal ?? 0) +
    (m.incomeSummary?.activeOtherPensionTotal ?? 0);

  let expStatus = `Default ${m.fmt(fireDoc.assumptions.annualExpenses)}/yr`;
  if (
    m.expenseSummary.activeAnnualCount > 0 ||
    m.expenseSummary.activePeriodicCount > 0
  ) {
    expStatus = `${m.expenseSummary.activeAnnualCount} regular · ${m.expenseSummary.activePeriodicCount} infrequent (${m.fmt(m.expenseSummary.combinedAnnualExpenses)}/yr)`;
  } else if (m.hasCustomBaselineExpenses) {
    expStatus = `Baseline ${m.fmt(fireDoc.assumptions.annualExpenses)}/yr`;
  }

  return [
    {
      id: "enter_employment_income",
      stage: "enter",
      title: "Enter annual employment income from T4s",
      description:
        "Add each salary or self-employment income stream, link its owner, set your expected annual raise %, and specify the year or age you plan to stop working.",
      tip: 'Streams stop at your configured Retirement Age (or earlier end year) unless you enable "Continue after retirement".',
      isAutoCompleted: m.employmentConfigured,
      isChecked: m.resolveChecked(
        "enter_employment_income",
        m.employmentConfigured,
      ),
      statusDetail:
        m.employmentCount > 0 && m.incomeSummary
          ? `${m.employmentCount} ${m.employmentCount === 1 ? "stream" : "streams"} · ${m.fmt(m.incomeSummary.activeEmploymentTotal)}/yr active`
          : "No employment streams added",
      destination: {
        label: "Open Employment",
        fireTab: "income",
        incomeSubTab: "employment",
      },
    },
    {
      id: "enter_pensions_growth",
      stage: "enter",
      title: "Add CPP, OAS, pensions & investment return",
      description:
        "Enter estimated annual CPP and OAS benefits (with start ages, typically 60–70) plus any employer DB pension, and review your expected annual investment return rate.",
      tip: "Standard long-term balanced portfolio assumptions are often 6%–7% nominal before inflation.",
      optional: true,
      isAutoCompleted: m.pensionsConfigured,
      isChecked: m.resolveChecked(
        "enter_pensions_growth",
        m.pensionsConfigured,
      ),
      statusDetail: m.pensionsConfigured
        ? `${m.fmt(pensionSum)}/yr estimated`
        : `${fireDoc.incomeWorksheet?.portfolioGrowthPct ?? fireDoc.assumptions.preRetirementReturnPct}% growth · CPP/OAS $0`,
      destination: {
        label: "Open Pensions",
        fireTab: "income",
        incomeSubTab: "pensions",
      },
    },
    {
      id: "enter_expenses_tax",
      stage: "enter",
      title: "Enter regular & infrequent expenses + tax rate",
      description:
        "Enter annual living expenses from your credit card and bank statements (or sync them manually if you imported transactions into ClearCashflow). Add infrequent expenses like vehicles or home repairs, and set your retirement tax rate.",
      tip: "Separating regular spending from infrequent expenses prevents surprises in retirement.",
      isAutoCompleted: m.expensesConfigured,
      isChecked: m.resolveChecked("enter_expenses_tax", m.expensesConfigured),
      statusDetail: expStatus,
      destination: {
        label: "Open Regular Expenses",
        fireTab: "expenses",
        expenseSubTab: "regular",
      },
      secondaryDestinations: [
        {
          label: "Infrequent",
          fireTab: "expenses",
          expenseSubTab: "infrequent",
        },
        { label: "Income Tax", fireTab: "expenses", expenseSubTab: "tax" },
      ],
    },
  ];
}

function buildPeopleEnterItem(m: FireChecklistMetrics): ChecklistItemDraft {
  const personNoun = m.peopleCount === 1 ? "person" : "people";
  return {
    id: "enter_people",
    stage: "enter",
    title: "Confirm household members & birth years",
    description:
      "Verify your name and birth year so your current age and retirement horizon stay synced across charts. Add a spouse/partner or children if you model spousal CPP/OAS or RESP accounts.",
    tip: "Birth years automatically pair ages with calendar years in Income and Projection views.",
    isAutoCompleted: m.peopleCustomized,
    isChecked: m.resolveChecked("enter_people", m.peopleCustomized),
    statusDetail:
      m.peopleCount > 0
        ? `${m.peopleCount} ${personNoun} · Primary age ${m.primaryAge}`
        : "No household members yet",
    destination: {
      label: "Open People",
      fireTab: "people-accounts",
      peopleSubTab: "people",
    },
  };
}

function buildReviewProjectionEnterItem(
  fireDoc: FireDocument,
  m: FireChecklistMetrics,
): ChecklistItemDraft {
  const hasFunds = m.portfolioHasData || m.hasStartingBalanceOverride;
  const isQuick = m.planningDepth === "quick";
  const readyForReview = isQuick
    ? hasFunds && m.quickCashflowConfigured && m.projectionAssumptionsTouched
    : hasFunds &&
      m.employmentConfigured &&
      m.expensesConfigured &&
      m.projectionAssumptionsTouched;

  return {
    id: "review_projection",
    stage: "enter",
    title: isQuick
      ? "Check your FI projection & test SWR"
      : "Review assumptions & check your FI projection",
    description: isQuick
      ? "Review Monte Carlo, Back Test, and Trinity Rule results on the Overview tab, and tweak Withdrawal Rate (SWR) or Horizon Age to stress-test your plan."
      : "Open the Basic tab on Future Forecast to confirm your Parameters, target retirement age, life expectancy, inflation rate, and safe withdrawal rate (e.g., 4%), then inspect your projected charts and cashflow table.",
    tip: "Switch between Today’s Dollars and Future Nominal anytime to verify purchasing power.",
    isAutoCompleted: readyForReview,
    isChecked: m.resolveChecked("review_projection", readyForReview),
    statusDetail: `Retire age ${fireDoc.assumptions.targetRetirementAge} · Horizon ${fireDoc.assumptions.lifeExpectancyAge} · ${fireDoc.assumptions.safeWithdrawalRatePct}% SWR`,
    destination: {
      label: "Open Future Forecast",
      fireTab: "projection",
      projectionSubTab: isQuick ? "overview" : "basic",
    },
  };
}

function buildEnterChecklistItems(
  fireDoc: FireDocument,
  m: FireChecklistMetrics,
): ChecklistItemDraft[] {
  const items: ChecklistItemDraft[] = [];

  if (m.planningDepth === "full") {
    items.push(buildPeopleEnterItem(m));
  }

  items.push(...buildPortfolioEnterItems(fireDoc, m));

  if (m.planningDepth === "quick") {
    items.push(...buildQuickPlanEnterItems(fireDoc, m));
  } else if (m.planningDepth === "full") {
    items.push(...buildFullPlanEnterItems(fireDoc, m));
  }

  if (m.planningDepth !== "none") {
    items.push(buildReviewProjectionEnterItem(fireDoc, m));
  }

  return items;
}

function isFireChecklistCoreComplete(m: FireChecklistMetrics): boolean {
  if (m.useCase === "portfolio") return m.portfolioHasData;
  if (m.useCase === "quick_planning") {
    return (
      (m.portfolioHasData || m.hasStartingBalanceOverride) &&
      m.quickCashflowConfigured
    );
  }
  if (m.useCase === "portfolio_quick") {
    return m.portfolioHasData && m.quickCashflowConfigured;
  }
  if (m.useCase === "full_planning") {
    return (
      (m.portfolioHasData || m.hasStartingBalanceOverride) &&
      m.employmentConfigured &&
      m.expensesConfigured
    );
  }
  return m.portfolioHasData && m.employmentConfigured && m.expensesConfigured;
}

export function buildFireChecklistSummary(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear(),
): FireChecklistSummary {
  const m = collectFireChecklistMetrics(fireDoc, currentYear);
  const collectItems = numberChecklistItems(buildCollectChecklistItems(m));
  const enterItems = numberChecklistItems(buildEnterChecklistItems(fireDoc, m));

  const allItems = [...collectItems, ...enterItems];
  const collectCompletedCount = collectItems.filter((i) => i.isChecked).length;
  const enterCompletedCount = enterItems.filter((i) => i.isChecked).length;
  const completedCount = collectCompletedCount + enterCompletedCount;
  const totalCount = allItems.length;

  const hasAnyManualChecks =
    (fireDoc.setupChecklist?.checkedIds.length ?? 0) > 0 ||
    (fireDoc.setupChecklist?.uncheckedAutoIds?.length ?? 0) > 0;

  return {
    useCase: m.useCase,
    useCaseMeta: m.useCaseMeta,
    collectItems,
    enterItems,
    allItems,
    collectCompletedCount,
    collectTotalCount: collectItems.length,
    enterCompletedCount,
    enterTotalCount: enterItems.length,
    completedCount,
    totalCount,
    completionPct:
      totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
    isCoreComplete: isFireChecklistCoreComplete(m),
    hasAnyManualChecks,
  };
}

function buildFireTodoNavigation(flags: {
  peopleTodo: boolean;
  portfolioTodo: boolean;
  incomeTodo: boolean;
  expensesTodo: boolean;
}): {
  byNavTab: Partial<Record<FireNavTab, string>>;
  targets: FirePageTodoTarget[];
} {
  const byNavTab: Partial<Record<FireNavTab, string>> = {};
  const targets: FirePageTodoTarget[] = [];

  if (flags.peopleTodo) {
    byNavTab["people-accounts"] = "Confirm household names & birth years";
    targets.push({
      id: "people",
      label: "People",
      actionLabel: "Confirm household",
      fireTab: "people-accounts",
    });
  }
  if (flags.portfolioTodo) {
    byNavTab.portfolio = "Add institutions, accounts & balances";
    targets.push({
      id: "portfolio",
      label: "Portfolio",
      actionLabel: "Add balances",
      fireTab: "portfolio",
      portfolioSubTab: "assets",
    });
  }
  if (flags.incomeTodo) {
    byNavTab.income = "Add employment income";
    targets.push({
      id: "income",
      label: "Income",
      actionLabel: "Add employment",
      fireTab: "income",
      incomeSubTab: "employment",
    });
  }
  if (flags.expensesTodo) {
    byNavTab.expenses = "Add regular living expenses";
    targets.push({
      id: "expenses",
      label: "Expenses",
      actionLabel: "Add expenses",
      fireTab: "expenses",
      expenseSubTab: "regular",
    });
  }

  return { byNavTab, targets };
}

export function buildFirePageTodos(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear(),
): FirePageTodos {
  const m = collectFireChecklistMetrics(fireDoc, currentYear);
  const wantsFullPlanning = m.planningDepth === "full";

  const peopleTodo = wantsFullPlanning && !m.peopleCustomized;
  const portfolioAssetsTodo = !m.portfolioHasData;
  const portfolioTodo =
    (m.includesPortfolio && portfolioAssetsTodo) ||
    (wantsFullPlanning &&
      portfolioAssetsTodo &&
      fireDoc.assumptions.startingPortfolioOverride === null);
  const incomeEmploymentTodo = !m.employmentConfigured;
  const incomeTodo =
    wantsFullPlanning &&
    incomeEmploymentTodo &&
    fireDoc.assumptions.annualIncomeOverride === null;
  const expensesTodo =
    wantsFullPlanning &&
    !m.expensesConfigured &&
    fireDoc.assumptions.annualExpensesOverride === null;

  const { byNavTab, targets } = buildFireTodoNavigation({
    peopleTodo,
    portfolioTodo,
    incomeTodo,
    expensesTodo,
  });

  return {
    people: peopleTodo,
    portfolio: portfolioTodo,
    income: incomeTodo,
    expenses: expensesTodo,
    portfolioAssets: portfolioAssetsTodo,
    portfolioAssetClasses: !m.assetClassesConfigured,
    incomeEmployment: incomeEmploymentTodo,
    incomePensions: !m.pensionsConfigured,
    expenseRegular: (fireDoc.expenseWorksheet?.annualItems.length ?? 0) === 0,
    byNavTab,
    targets,
  };
}

function hasAnyFireCollections(fireDoc: FireDocument): boolean {
  return (
    fireDoc.institutions.length > 0 ||
    fireDoc.accounts.length > 0 ||
    fireDoc.portfolio.assets.length > 0 ||
    (fireDoc.portfolio.valuations?.length ?? 0) > 0 ||
    fireDoc.lifeEvents.length > 0 ||
    Object.keys(fireDoc.yearOverrides ?? {}).length > 0 ||
    (fireDoc.expenseWorksheet?.annualItems.length ?? 0) > 0 ||
    (fireDoc.expenseWorksheet?.periodicItems.length ?? 0) > 0 ||
    (fireDoc.incomeWorksheet?.employmentItems.length ?? 0) > 0 ||
    (fireDoc.incomeWorksheet?.customPensions?.length ?? 0) > 0 ||
    (fireDoc.incomeWorksheet?.windfallItems?.length ?? 0) > 0
  );
}

export function hasFireUserData(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear(),
): boolean {
  if (hasAnyFireCollections(fireDoc)) return true;

  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson =
    people.find((p) => p.role === "primary") ?? people[0] ?? null;
  const hasCustomPerson =
    people.length > 1 ||
    Boolean(
      primaryPerson &&
        (primaryPerson.name.trim() !== "Primary Planner" ||
          primaryPerson.birthYear !==
            currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge),
    );
  if (hasCustomPerson) return true;

  const hasPensions = Boolean(
    fireDoc.incomeWorksheet?.pensions.some(
      (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0,
    ),
  );
  if (hasPensions) return true;

  return (
    fireDoc.assumptions.startingPortfolioOverride !== null ||
    fireDoc.assumptions.annualIncomeOverride !== null ||
    fireDoc.assumptions.annualExpensesOverride !== null ||
    fireDoc.assumptions.annualIncome !==
      DEFAULT_FIRE_ASSUMPTIONS.annualIncome ||
    fireDoc.assumptions.annualExpenses !==
      DEFAULT_FIRE_ASSUMPTIONS.annualExpenses
  );
}
