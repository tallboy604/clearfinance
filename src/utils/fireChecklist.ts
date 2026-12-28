import { ChecklistUseCase, FireDocument } from '../types/fire';
import { formatCurrency } from './defaults';
import { DEFAULT_FIRE_ASSUMPTIONS } from './fireDefaults';
import { summarizeExpenseWorksheet } from './fireExpenseWorksheet';
import { calculateAgeFromBirthYear, summarizeIncomeWorksheet } from './fireIncomeWorksheet';
import { summarizePortfolio } from './firePortfolio';
import {
  FireExpenseSubTab,
  FireIncomeSubTab,
  FireNavTab,
  FirePeopleAccountsSubTab,
  FirePortfolioSubTab,
  FireProjectionSubTab,
} from './urlRouting';

export type { ChecklistUseCase, FirePortfolioSubTab };

export type ChecklistStage = 'collect' | 'enter';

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
  planningDepth: 'none' | 'quick' | 'full';
}

export const DEFAULT_CHECKLIST_USE_CASE: ChecklistUseCase = 'full_planning';

export const CHECKLIST_USE_CASES: ChecklistUseCaseMeta[] = [
  {
    id: 'portfolio',
    code: '1',
    label: 'Portfolio tracking',
    shortLabel: 'Portfolio tracking',
    description: 'Track balances, asset mix, and valuations across financial institutions over time.',
    welcomeDescription:
      'Track account balances, asset mix, and historical valuations across your financial institutions over time. Ideal if you want a clear view of your net worth without modeling retirement income or spending.',
    collectHint: 'Only current and optional past account statements are needed—skip income and spending.',
    bannerSummary: 'Gather your latest account statements to track balances across institutions.',
    includesPortfolio: true,
    planningDepth: 'none',
  },
  {
    id: 'full_planning',
    code: '2a',
    label: 'Full retirement plan',
    shortLabel: 'Full retirement plan',
    description: 'Complete retirement modeling using T4s, pensions, living expenses, and tax estimates.',
    welcomeDescription:
      'Build a comprehensive retirement plan with household ages, employment income, CPP/OAS pensions, living expenses, and tax brackets. Best for detailed, year-by-year cashflow and financial independence projections.',
    collectHint: 'Latest T4 slips, investment totals, and spending statements give the most accurate forecast.',
    bannerSummary: 'Gather your T4s, investment balances, and spending statements for a detailed plan.',
    includesPortfolio: false,
    planningDepth: 'full',
  },
  {
    id: 'quick_planning',
    code: '2b',
    label: 'Quick retirement plan',
    shortLabel: 'Quick retirement plan',
    description: 'Fast "back of the napkin" FI projection using just the minimum numbers needed.',
    welcomeDescription:
      'Get a fast financial independence estimate using just three ballpark numbers: current savings, annual income, and annual spending. Great for testing safe withdrawal rates and scenarios in minutes without entering individual accounts.',
    collectHint: 'No account-by-account entry or T4 slips required—3 rough estimates get you started in minutes.',
    bannerSummary: 'Use 3 rough estimates (savings, income, spending) for a quick FI projection.',
    includesPortfolio: false,
    planningDepth: 'quick',
  },
];

export function getChecklistUseCaseMeta(useCase?: ChecklistUseCase): ChecklistUseCaseMeta {
  const normalized: ChecklistUseCase =
    useCase === 'portfolio_full'
      ? 'full_planning'
      : useCase === 'portfolio_quick'
      ? 'quick_planning'
      : useCase ?? DEFAULT_CHECKLIST_USE_CASE;

  return (
    CHECKLIST_USE_CASES.find((u) => u.id === normalized) ??
    CHECKLIST_USE_CASES.find((u) => u.id === DEFAULT_CHECKLIST_USE_CASE)!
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
  id: 'people' | 'portfolio' | 'income' | 'expenses';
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

function numberChecklistItems(items: Omit<FireChecklistItem, 'stepNumber'>[]): FireChecklistItem[] {
  return items.map((item, idx) => ({
    ...item,
    stepNumber: String(idx + 1).padStart(2, '0'),
  }));
}

export function buildFireChecklistSummary(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear()
): FireChecklistSummary {
  const useCaseMeta = getChecklistUseCaseMeta(fireDoc.setupChecklist?.useCase);
  const useCase = useCaseMeta.id;
  const includesPortfolio = useCaseMeta.includesPortfolio;
  const planningDepth = useCaseMeta.planningDepth;

  const checkedSet = new Set(fireDoc.setupChecklist?.checkedIds ?? []);
  const uncheckedAutoSet = new Set(fireDoc.setupChecklist?.uncheckedAutoIds ?? []);
  const currency = fireDoc.currency || 'CAD';
  const fmt = (n: number) => formatCurrency(n, currency, { wholeDollars: true });

  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson = people.find((p) => p.role === 'primary') ?? people[0] ?? null;
  const primaryAge = primaryPerson
    ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
    : fireDoc.assumptions.currentAge;

  const portfolioSummary = summarizePortfolio(
    fireDoc.portfolio,
    people,
    fireDoc.accounts,
    fireDoc.institutionActiveRanges
  );
  const assetCount = fireDoc.portfolio.assets.length;
  const accountCount = fireDoc.accounts.length;
  const institutionCount = fireDoc.institutions.length;
  const valuationCount = fireDoc.portfolio.valuations?.length ?? 0;
  const assetsWithAllocationsCount = fireDoc.portfolio.assets.filter(
    (a) => (a.allocations?.length ?? 0) > 0
  ).length;

  const incomeSummary = fireDoc.incomeWorksheet
    ? summarizeIncomeWorksheet(fireDoc.incomeWorksheet, currentYear)
    : null;
  const employmentCount = fireDoc.incomeWorksheet?.employmentItems.length ?? 0;
  const hasGovPensions = Boolean(
    fireDoc.incomeWorksheet?.pensions.some(
      (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0
    )
  );
  const customPensionCount = fireDoc.incomeWorksheet?.customPensions?.length ?? 0;

  const lifespanYears = Math.max(
    1,
    Math.round(fireDoc.assumptions.lifeExpectancyAge) - Math.round(primaryAge) + 1
  );
  const expenseSummary = summarizeExpenseWorksheet(fireDoc.expenseWorksheet, {
    currentYear,
    lifespanYears,
  });
  const hasCustomBaselineExpenses =
    fireDoc.assumptions.annualExpenses !== DEFAULT_FIRE_ASSUMPTIONS.annualExpenses;
  const hasCustomBaselineIncome =
    fireDoc.assumptions.annualIncome !== DEFAULT_FIRE_ASSUMPTIONS.annualIncome;

  const resolveChecked = (id: string, isAutoCompleted: boolean): boolean => {
    if (isAutoCompleted) {
      return !uncheckedAutoSet.has(id);
    }
    return checkedSet.has(id);
  };

  const peopleCustomized =
    people.length > 1 ||
    Boolean(
      primaryPerson &&
        (primaryPerson.name.trim() !== 'Primary Planner' ||
          primaryPerson.birthYear !== currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge)
    );

  const portfolioHasData = assetCount > 0 || (accountCount > 0 && portfolioSummary.totalBalance > 0);
  const hasStartingBalanceOverride = fireDoc.assumptions.startingPortfolioOverride !== null;
  const assetClassesConfigured = assetCount > 0 && assetsWithAllocationsCount > 0;
  const valuationsConfigured = valuationCount > 0;
  const employmentConfigured = employmentCount > 0;
  const pensionsConfigured = hasGovPensions || customPensionCount > 0;
  const expensesConfigured =
    expenseSummary.activeAnnualCount > 0 ||
    expenseSummary.activePeriodicCount > 0 ||
    hasCustomBaselineExpenses;
  const quickCashflowConfigured =
    fireDoc.assumptions.annualIncomeOverride !== null ||
    fireDoc.assumptions.annualExpensesOverride !== null ||
    hasCustomBaselineIncome ||
    hasCustomBaselineExpenses ||
    employmentConfigured ||
    expensesConfigured;
  const agesCustomized =
    fireDoc.assumptions.currentAge !== DEFAULT_FIRE_ASSUMPTIONS.currentAge ||
    fireDoc.assumptions.targetRetirementAge !== DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge ||
    fireDoc.assumptions.lifeExpectancyAge !== DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge;
  const projectionAssumptionsTouched =
    fireDoc.assumptions.targetRetirementAge !== DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge ||
    fireDoc.assumptions.lifeExpectancyAge !== DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge ||
    fireDoc.assumptions.safeWithdrawalRatePct !== DEFAULT_FIRE_ASSUMPTIONS.safeWithdrawalRatePct;

  // --- Stage 1: Collect Items tailored by use case ---
  const rawCollect: Omit<FireChecklistItem, 'stepNumber'>[] = [];

  if (planningDepth === 'full') {
    rawCollect.push({
      id: 'collect_income_t4',
      stage: 'collect',
      title: 'Gather T4 slips & recent pay stubs',
      description:
        'Pull your latest T4 (Box 14 employment income) for each working adult in your household. If your compensation changed recently, check a recent pay stub for your current annualized salary and note expected annual raises.',
      tip: 'Use gross (before-tax) annual employment income—taxes in retirement are modeled separately.',
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_income_t4'),
      statusDetail: checkedSet.has('collect_income_t4') ? 'Gathered' : 'Ready to collect',
    });
  }

  if (includesPortfolio || planningDepth === 'full') {
    rawCollect.push({
      id: 'collect_account_statements',
      stage: 'collect',
      title: 'Collect latest bank & investment statements',
      description: includesPortfolio
        ? 'Download or open the latest statement for every savings, chequing, TFSA, RRSP, RESP, GIC, and non-registered account. Note each institution, account type, owner, and current total balance.'
        : 'Check the current total balance of your savings and investment accounts so your starting portfolio reflects reality.',
      tip: 'Statement balances are far easier and faster than exporting full multi-year transaction CSVs.',
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_account_statements'),
      statusDetail: checkedSet.has('collect_account_statements') ? 'Gathered' : 'Ready to collect',
    });
  }

  if (includesPortfolio && planningDepth === 'none') {
    rawCollect.push({
      id: 'collect_historical_snapshots',
      stage: 'collect',
      title: 'Grab past statements for trend history',
      description:
        'Optional: pull a few older year-end or quarterly statements so you can backfill Valuation snapshots and see portfolio growth over time across institutions.',
      tip: 'You can always start with today’s balance and add past or future snapshots whenever you like.',
      optional: true,
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_historical_snapshots'),
      statusDetail: checkedSet.has('collect_historical_snapshots') ? 'Gathered' : 'Optional',
    });
  }

  if (planningDepth === 'full') {
    rawCollect.push({
      id: 'collect_expense_statements',
      stage: 'collect',
      title: 'Review credit card & bank statements for spending',
      description:
        'Look through 3–12 months of credit card and chequing statements to total your recurring living expenses (housing, groceries, utilities, transit, insurance, discretionary). Jot down big irregular costs too, like a car replacement, roof repair, or major trips.',
      tip: 'Statement totals are less granular than importing every transaction into ClearCashflow, but much faster for building an accurate retirement budget.',
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_expense_statements'),
      statusDetail: checkedSet.has('collect_expense_statements') ? 'Gathered' : 'Ready to collect',
    });
    rawCollect.push({
      id: 'collect_pensions_timeline',
      stage: 'collect',
      title: 'Look up CPP, OAS & workplace pension estimates',
      description:
        'Sign into My Service Canada Account (or check a workplace DB pension statement) for your estimated annual CPP and OAS payouts at age 65, and pick a rough target retirement age and life expectancy horizon.',
      tip: 'Rough estimates work fine to start (for example, $10,000–$14,000/yr CPP and ~$8,500/yr OAS at 65) and can be refined anytime.',
      optional: true,
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_pensions_timeline'),
      statusDetail: checkedSet.has('collect_pensions_timeline') ? 'Gathered' : 'Optional',
    });
  }

  if (planningDepth === 'quick') {
    rawCollect.push({
      id: includesPortfolio ? 'collect_quick_cashflow_estimate' : 'collect_quick_estimates',
      stage: 'collect',
      title: includesPortfolio
        ? 'Estimate rough annual income & spending'
        : 'Jot down 3 rough numbers',
      description: includesPortfolio
        ? 'Pick ballpark figures for your total gross annual household income and total annual living expenses. No need to itemize individual line items.'
        : 'Write down rough estimates for (1) total investable savings today, (2) gross annual household income, and (3) total annual living expenses.',
      tip: 'Ballpark figures are plenty for a "back of the napkin" check—you can add detailed worksheets later anytime.',
      isAutoCompleted: false,
      isChecked: checkedSet.has(
        includesPortfolio ? 'collect_quick_cashflow_estimate' : 'collect_quick_estimates'
      ),
      statusDetail: checkedSet.has(
        includesPortfolio ? 'collect_quick_cashflow_estimate' : 'collect_quick_estimates'
      )
        ? 'Estimated'
        : 'Quick estimate',
    });
  }

  // --- Stage 2: Enter Items tailored by use case ---
  const rawEnter: Omit<FireChecklistItem, 'stepNumber'>[] = [];

  if (planningDepth === 'full') {
    rawEnter.push({
      id: 'enter_people',
      stage: 'enter',
      title: 'Confirm household members & birth years',
      description:
        'Verify your name and birth year so your current age and retirement horizon stay synced across charts. Add a spouse/partner or children if you model spousal CPP/OAS or RESP accounts.',
      tip: 'Birth years automatically pair ages with calendar years in Income and Projection views.',
      isAutoCompleted: peopleCustomized,
      isChecked: resolveChecked('enter_people', peopleCustomized),
      statusDetail:
        people.length > 0
          ? `${people.length} ${people.length === 1 ? 'person' : 'people'} · Primary age ${primaryAge}`
          : 'No household members yet',
      destination: {
        label: 'Open People',
        fireTab: 'people-accounts',
        peopleSubTab: 'people',
      },
    });
  }

  if (includesPortfolio || planningDepth === 'full') {
    const startReady = includesPortfolio
      ? portfolioHasData
      : portfolioHasData || hasStartingBalanceOverride;
    rawEnter.push({
      id: 'enter_accounts_portfolio',
      stage: 'enter',
      title: includesPortfolio
        ? 'Add financial institutions, accounts & balances'
        : 'Enter starting portfolio balance (or accounts)',
      description: includesPortfolio
        ? 'Create each financial institution and account (RRSP, TFSA, Cash, Non-Registered, RESP), then enter the current balance or holdings from your statements.'
        : 'Add your accounts in Portfolio—or simply enter a Starting Balance override on Horizon Projection if you prefer not to track individual institutions.',
      tip: 'You can add one holding per account using its total statement balance—no need to list every individual stock or ETF.',
      isAutoCompleted: startReady,
      isChecked: resolveChecked('enter_accounts_portfolio', startReady),
      statusDetail:
        assetCount > 0
          ? `${institutionCount} FIs · ${accountCount} accts · ${assetCount} assets · ${fmt(portfolioSummary.totalBalance)}`
          : hasStartingBalanceOverride && !includesPortfolio
          ? `Override ${fmt(fireDoc.assumptions.startingPortfolioOverride ?? 0)}`
          : accountCount > 0 || institutionCount > 0
          ? `${accountCount} ${accountCount === 1 ? 'account' : 'accounts'} · Add asset balances`
          : 'No accounts or assets added',
      destination: {
        label: 'Open Portfolio Assets',
        fireTab: 'portfolio',
        portfolioSubTab: 'assets',
      },
      ...(includesPortfolio
        ? {}
        : {
            secondaryDestinations: [
              {
                label: 'Use Override',
                fireTab: 'projection',
                projectionSubTab: 'overview',
              },
            ],
          }),
    });
  }

  if (includesPortfolio) {
    rawEnter.push({
      id: 'enter_asset_classes',
      stage: 'enter',
      title: 'Classify asset classes & optional geography',
      description:
        'Assign Equities, Fixed Income / Bonds, and Cash percentages on your assets—plus optional geographic splits—to unlock Portfolio allocation charts and better modeling.',
      tip: 'Skip for now if you only need total balances by financial institution.',
      optional: true,
      isAutoCompleted: assetClassesConfigured,
      isChecked: resolveChecked('enter_asset_classes', assetClassesConfigured),
      statusDetail: assetClassesConfigured
        ? `${assetsWithAllocationsCount}/${assetCount} assets classified`
        : assetCount > 0
        ? 'Optional · Assign in Assets'
        : 'Optional · Not configured',
      destination: {
        label: 'Open Assets',
        fireTab: 'portfolio',
        portfolioSubTab: 'assets',
      },
    });
    rawEnter.push({
      id: 'enter_valuations_snapshot',
      stage: 'enter',
      title: 'Review or add dated Valuation snapshots',
      description:
        'Save a dated snapshot whenever your balances update so you can track portfolio growth across financial institutions, accounts, and assets over time.',
      tip: 'Adding snapshots monthly, quarterly, or annually builds your historical net worth chart.',
      optional: planningDepth !== 'none',
      isAutoCompleted: valuationsConfigured,
      isChecked: resolveChecked('enter_valuations_snapshot', valuationsConfigured),
      statusDetail: valuationsConfigured
        ? `${valuationCount} ${valuationCount === 1 ? 'snapshot' : 'snapshots'} saved`
        : 'No valuation snapshots yet',
      destination: {
        label: 'Open Valuations',
        fireTab: 'portfolio',
        portfolioSubTab: 'valuations',
      },
    });
  }

  if (planningDepth === 'quick') {
    rawEnter.push({
      id: 'enter_quick_ages',
      stage: 'enter',
      title: 'Set current age, target retirement age & horizon',
      description:
        'Confirm how many years you plan to keep working and what age your portfolio needs to last through (e.g., Age 90 or 95).',
      tip: 'Adjust Horizon Age anytime in the top Projection Parameters panel.',
      isAutoCompleted: agesCustomized,
      isChecked: resolveChecked('enter_quick_ages', agesCustomized),
      statusDetail: `Age ${fireDoc.assumptions.currentAge} · Retire ${fireDoc.assumptions.targetRetirementAge} · Horizon ${fireDoc.assumptions.lifeExpectancyAge}`,
      destination: {
        label: 'Open Basic Settings',
        fireTab: 'projection',
        projectionSubTab: 'basic',
      },
    });

    if (!includesPortfolio) {
      const quickBalanceReady = hasStartingBalanceOverride || portfolioHasData;
      rawEnter.push({
        id: 'enter_quick_starting_balance',
        stage: 'enter',
        title: 'Enter a rough Starting Balance override',
        description:
          'Expand Projection Parameters at the top of Life Horizon Projection and type your total investable savings into Starting Balance—no account or FI setup needed.',
        tip: 'You can always switch to full Portfolio tracking later and clear the override.',
        isAutoCompleted: quickBalanceReady,
        isChecked: resolveChecked('enter_quick_starting_balance', quickBalanceReady),
        statusDetail: hasStartingBalanceOverride
          ? `Override ${fmt(fireDoc.assumptions.startingPortfolioOverride ?? 0)}`
          : portfolioHasData
          ? `Using Portfolio (${fmt(portfolioSummary.totalBalance)})`
          : 'Not set yet',
        destination: {
          label: 'Open Horizon Projection',
          fireTab: 'projection',
          projectionSubTab: 'overview',
        },
      });
    }

    rawEnter.push({
      id: 'enter_quick_cashflow',
      stage: 'enter',
      title: 'Enter rough annual income & spending baselines',
      description:
        'Set single annual baseline numbers for household income and living expenses inside the Basic projection tab—no need to build full worksheets.',
      tip: 'You can refine with detailed streams, pensions, or periodic expenses anytime later.',
      isAutoCompleted: quickCashflowConfigured,
      isChecked: resolveChecked('enter_quick_cashflow', quickCashflowConfigured),
      statusDetail: `Income ${fmt(
        fireDoc.assumptions.annualIncomeOverride ?? fireDoc.assumptions.annualIncome
      )}/yr · Expenses ${fmt(
        fireDoc.assumptions.annualExpensesOverride ?? fireDoc.assumptions.annualExpenses
      )}/yr`,
      destination: {
        label: 'Open Basic Tab',
        fireTab: 'projection',
        projectionSubTab: 'basic',
      },
    });
  }

  if (planningDepth === 'full') {
    rawEnter.push({
      id: 'enter_employment_income',
      stage: 'enter',
      title: 'Enter annual employment income from T4s',
      description:
        'Add each salary or self-employment income stream, link its owner, set your expected annual raise %, and specify the year or age you plan to stop working.',
      tip: 'Adding an end year or retirement age stops salary automatically in the projection.',
      isAutoCompleted: employmentConfigured,
      isChecked: resolveChecked('enter_employment_income', employmentConfigured),
      statusDetail:
        employmentCount > 0 && incomeSummary
          ? `${employmentCount} ${employmentCount === 1 ? 'stream' : 'streams'} · ${fmt(incomeSummary.activeEmploymentTotal)}/yr active`
          : 'No employment streams added',
      destination: {
        label: 'Open Employment',
        fireTab: 'income',
        incomeSubTab: 'employment',
      },
    });
    rawEnter.push({
      id: 'enter_pensions_growth',
      stage: 'enter',
      title: 'Add CPP, OAS, pensions & investment return',
      description:
        'Enter estimated annual CPP and OAS benefits (with start ages, typically 60–70) plus any employer DB pension, and review your expected annual investment return rate.',
      tip: 'Standard long-term balanced portfolio assumptions are often 6%–7% nominal before inflation.',
      optional: true,
      isAutoCompleted: pensionsConfigured,
      isChecked: resolveChecked('enter_pensions_growth', pensionsConfigured),
      statusDetail: pensionsConfigured
        ? `${fmt((incomeSummary?.activeCppTotal ?? 0) + (incomeSummary?.activeOasTotal ?? 0) + (incomeSummary?.activeOtherPensionTotal ?? 0))}/yr estimated`
        : `${fireDoc.incomeWorksheet?.portfolioGrowthPct ?? fireDoc.assumptions.preRetirementReturnPct}% growth · CPP/OAS $0`,
      destination: {
        label: 'Open Pensions',
        fireTab: 'income',
        incomeSubTab: 'pensions',
      },
    });
    rawEnter.push({
      id: 'enter_expenses_tax',
      stage: 'enter',
      title: 'Enter regular & infrequent expenses + tax rate',
      description:
        'Enter annual living expenses from your credit card and bank statements (or sync them manually if you imported transactions into ClearCashflow). Add multi-year periodic outlays like vehicles or home repairs, and set your retirement tax rate.',
      tip: 'Separating regular spending from 5–10 year periodic expenses prevents surprises in retirement.',
      isAutoCompleted: expensesConfigured,
      isChecked: resolveChecked('enter_expenses_tax', expensesConfigured),
      statusDetail:
        expenseSummary.activeAnnualCount > 0 || expenseSummary.activePeriodicCount > 0
          ? `${expenseSummary.activeAnnualCount} regular · ${expenseSummary.activePeriodicCount} infrequent (${fmt(expenseSummary.combinedAnnualExpenses)}/yr)`
          : hasCustomBaselineExpenses
          ? `Baseline ${fmt(fireDoc.assumptions.annualExpenses)}/yr`
          : `Default ${fmt(fireDoc.assumptions.annualExpenses)}/yr`,
      destination: {
        label: 'Open Regular Expenses',
        fireTab: 'expenses',
        expenseSubTab: 'regular',
      },
      secondaryDestinations: [
        {
          label: 'Infrequent',
          fireTab: 'expenses',
          expenseSubTab: 'infrequent',
        },
        {
          label: 'Income Tax',
          fireTab: 'expenses',
          expenseSubTab: 'tax',
        },
      ],
    });
  }

  if (planningDepth !== 'none') {
    const readyForReview =
      planningDepth === 'quick'
        ? (hasStartingBalanceOverride || portfolioHasData) &&
          quickCashflowConfigured &&
          projectionAssumptionsTouched
        : (portfolioHasData || hasStartingBalanceOverride) &&
          employmentConfigured &&
          expensesConfigured &&
          projectionAssumptionsTouched;

    rawEnter.push({
      id: 'review_projection',
      stage: 'enter',
      title:
        planningDepth === 'quick'
          ? 'Check your FI projection & test SWR'
          : 'Review assumptions & check your FI projection',
      description:
        planningDepth === 'quick'
          ? 'Review Monte Carlo, Historical Back Testing, and Trinity Rule results on the Overview tab, and tweak Withdrawal Rate (SWR) or Horizon Age to stress-test your plan.'
          : 'Open the Basic tab on Horizon Projection to confirm your World & Plan Assumptions, target retirement age, life expectancy, inflation rate, and safe withdrawal rate (e.g., 4%), then inspect your projected charts and cashflow table.',
      tip: 'Switch between Today’s Dollars and Future Nominal anytime to verify purchasing power.',
      isAutoCompleted: readyForReview,
      isChecked: resolveChecked('review_projection', readyForReview),
      statusDetail: `Retire age ${fireDoc.assumptions.targetRetirementAge} · Horizon ${fireDoc.assumptions.lifeExpectancyAge} · ${fireDoc.assumptions.safeWithdrawalRatePct}% SWR`,
      destination: {
        label: 'Open Horizon Projection',
        fireTab: 'projection',
        projectionSubTab: planningDepth === 'quick' ? 'overview' : 'basic',
      },
    });
  }

  const collectItems = numberChecklistItems(rawCollect);
  const enterItems = numberChecklistItems(rawEnter);

  const allItems = [...collectItems, ...enterItems];
  const collectCompletedCount = collectItems.filter((i) => i.isChecked).length;
  const enterCompletedCount = enterItems.filter((i) => i.isChecked).length;
  const completedCount = collectCompletedCount + enterCompletedCount;
  const totalCount = allItems.length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  let isCoreComplete = false;
  if (useCase === 'portfolio') {
    isCoreComplete = portfolioHasData;
  } else if (useCase === 'quick_planning') {
    isCoreComplete = (portfolioHasData || hasStartingBalanceOverride) && quickCashflowConfigured;
  } else if (useCase === 'portfolio_quick') {
    isCoreComplete = portfolioHasData && quickCashflowConfigured;
  } else if (useCase === 'full_planning') {
    isCoreComplete =
      (portfolioHasData || hasStartingBalanceOverride) && employmentConfigured && expensesConfigured;
  } else {
    isCoreComplete = portfolioHasData && employmentConfigured && expensesConfigured;
  }

  const hasAnyManualChecks =
    (fireDoc.setupChecklist?.checkedIds.length ?? 0) > 0 ||
    (fireDoc.setupChecklist?.uncheckedAutoIds?.length ?? 0) > 0;

  return {
    useCase,
    useCaseMeta,
    collectItems,
    enterItems,
    allItems,
    collectCompletedCount,
    collectTotalCount: collectItems.length,
    enterCompletedCount,
    enterTotalCount: enterItems.length,
    completedCount,
    totalCount,
    completionPct,
    isCoreComplete,
    hasAnyManualChecks,
  };
}

export function buildFirePageTodos(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear()
): FirePageTodos {
  const useCaseMeta = getChecklistUseCaseMeta(fireDoc.setupChecklist?.useCase);
  const includesPortfolio = useCaseMeta.includesPortfolio;
  const wantsFullPlanning = useCaseMeta.planningDepth === 'full';

  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson = people.find((p) => p.role === 'primary') ?? people[0] ?? null;
  const peopleCustomized =
    people.length > 1 ||
    Boolean(
      primaryPerson &&
        (primaryPerson.name.trim() !== 'Primary Planner' ||
          primaryPerson.birthYear !== currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge)
    );

  const portfolioSummary = summarizePortfolio(
    fireDoc.portfolio,
    people,
    fireDoc.accounts,
    fireDoc.institutionActiveRanges
  );
  const assetCount = fireDoc.portfolio.assets.length;
  const accountCount = fireDoc.accounts.length;
  const assetsWithAllocationsCount = fireDoc.portfolio.assets.filter(
    (a) => (a.allocations?.length ?? 0) > 0
  ).length;
  const portfolioHasData = assetCount > 0 || (accountCount > 0 && portfolioSummary.totalBalance > 0);
  const assetClassesConfigured = assetCount > 0 && assetsWithAllocationsCount > 0;

  const employmentCount = fireDoc.incomeWorksheet?.employmentItems.length ?? 0;
  const hasGovPensions = Boolean(
    fireDoc.incomeWorksheet?.pensions.some(
      (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0
    )
  );
  const customPensionCount = fireDoc.incomeWorksheet?.customPensions?.length ?? 0;
  const employmentConfigured = employmentCount > 0;
  const pensionsConfigured = hasGovPensions || customPensionCount > 0;

  const primaryAge = primaryPerson
    ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
    : fireDoc.assumptions.currentAge;
  const lifespanYears = Math.max(
    1,
    Math.round(fireDoc.assumptions.lifeExpectancyAge) - Math.round(primaryAge) + 1
  );
  const expenseSummary = summarizeExpenseWorksheet(fireDoc.expenseWorksheet, {
    currentYear,
    lifespanYears,
  });
  const hasCustomBaselineExpenses =
    fireDoc.assumptions.annualExpenses !== DEFAULT_FIRE_ASSUMPTIONS.annualExpenses;
  const expensesConfigured =
    expenseSummary.activeAnnualCount > 0 ||
    expenseSummary.activePeriodicCount > 0 ||
    hasCustomBaselineExpenses;

  const peopleTodo = wantsFullPlanning && !peopleCustomized;
  const portfolioAssetsTodo = !portfolioHasData;
  const portfolioAssetClassesTodo = !assetClassesConfigured;
  const portfolioTodo =
    (includesPortfolio && portfolioAssetsTodo) ||
    (wantsFullPlanning &&
      portfolioAssetsTodo &&
      fireDoc.assumptions.startingPortfolioOverride === null);
  const incomeEmploymentTodo = !employmentConfigured;
  const incomePensionsTodo = !pensionsConfigured;
  const incomeTodo =
    wantsFullPlanning &&
    incomeEmploymentTodo &&
    fireDoc.assumptions.annualIncomeOverride === null;
  const expenseRegularTodo = (fireDoc.expenseWorksheet?.annualItems.length ?? 0) === 0;
  const expensesTodo =
    wantsFullPlanning &&
    !expensesConfigured &&
    fireDoc.assumptions.annualExpensesOverride === null;

  const byNavTab: Partial<Record<FireNavTab, string>> = {};
  const targets: FirePageTodoTarget[] = [];

  if (peopleTodo) {
    byNavTab['people-accounts'] = 'Confirm household names & birth years';
    targets.push({
      id: 'people',
      label: 'People',
      actionLabel: 'Confirm household',
      fireTab: 'people-accounts',
    });
  }
  if (portfolioTodo) {
    byNavTab.portfolio = 'Add institutions, accounts & balances';
    targets.push({
      id: 'portfolio',
      label: 'Portfolio',
      actionLabel: 'Add balances',
      fireTab: 'portfolio',
      portfolioSubTab: 'assets',
    });
  }
  if (incomeTodo) {
    byNavTab.income = 'Add employment income';
    targets.push({
      id: 'income',
      label: 'Income',
      actionLabel: 'Add employment',
      fireTab: 'income',
      incomeSubTab: 'employment',
    });
  }
  if (expensesTodo) {
    byNavTab.expenses = 'Add regular living expenses';
    targets.push({
      id: 'expenses',
      label: 'Expenses',
      actionLabel: 'Add expenses',
      fireTab: 'expenses',
      expenseSubTab: 'regular',
    });
  }

  return {
    people: peopleTodo,
    portfolio: portfolioTodo,
    income: incomeTodo,
    expenses: expensesTodo,
    portfolioAssets: portfolioAssetsTodo,
    portfolioAssetClasses: portfolioAssetClassesTodo,
    incomeEmployment: incomeEmploymentTodo,
    incomePensions: incomePensionsTodo,
    expenseRegular: expenseRegularTodo,
    byNavTab,
    targets,
  };
}

export function hasFireUserData(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear()
): boolean {
  if (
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
  ) {
    return true;
  }

  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson = people.find((p) => p.role === 'primary') ?? people[0] ?? null;
  if (
    people.length > 1 ||
    Boolean(
      primaryPerson &&
        (primaryPerson.name.trim() !== 'Primary Planner' ||
          primaryPerson.birthYear !== currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge)
    )
  ) {
    return true;
  }

  if (
    fireDoc.incomeWorksheet?.pensions.some(
      (p) => p.cppAnnualAmount > 0 || p.oasAnnualAmount > 0
    )
  ) {
    return true;
  }

  if (
    fireDoc.assumptions.startingPortfolioOverride !== null ||
    fireDoc.assumptions.annualIncomeOverride !== null ||
    fireDoc.assumptions.annualExpensesOverride !== null ||
    fireDoc.assumptions.annualIncome !== DEFAULT_FIRE_ASSUMPTIONS.annualIncome ||
    fireDoc.assumptions.annualExpenses !== DEFAULT_FIRE_ASSUMPTIONS.annualExpenses
  ) {
    return true;
  }

  return false;
}
