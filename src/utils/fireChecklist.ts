import { FireDocument } from '../types/fire';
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

export type { FirePortfolioSubTab };

export type ChecklistStage = 'collect' | 'enter';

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

export function buildFireChecklistSummary(
  fireDoc: FireDocument,
  currentYear = new Date().getFullYear()
): FireChecklistSummary {
  const checkedSet = new Set(fireDoc.setupChecklist?.checkedIds ?? []);
  const uncheckedAutoSet = new Set(fireDoc.setupChecklist?.uncheckedAutoIds ?? []);
  const currency = fireDoc.currency || 'CAD';
  const fmt = (n: number) => formatCurrency(n, currency, { wholeDollars: true });

  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson = people.find((p) => p.role === 'primary') ?? people[0] ?? null;
  const primaryAge = primaryPerson
    ? calculateAgeFromBirthYear(primaryPerson.birthYear, currentYear)
    : fireDoc.assumptions.currentAge;

  const portfolioSummary = summarizePortfolio(fireDoc.portfolio, people);
  const assetCount = fireDoc.portfolio.assets.length;
  const accountCount = fireDoc.accounts.length;
  const institutionCount = fireDoc.institutions.length;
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

  const expenseSummary = summarizeExpenseWorksheet(fireDoc.expenseWorksheet);
  const hasCustomBaselineExpenses =
    fireDoc.assumptions.annualExpenses !== DEFAULT_FIRE_ASSUMPTIONS.annualExpenses;

  const resolveChecked = (id: string, isAutoCompleted: boolean): boolean => {
    if (isAutoCompleted) {
      return !uncheckedAutoSet.has(id);
    }
    return checkedSet.has(id);
  };

  const collectItems: FireChecklistItem[] = [
    {
      id: 'collect_income_t4',
      stage: 'collect',
      stepNumber: '01',
      title: 'Gather T4 slips & recent pay stubs',
      description:
        'Pull your latest T4 (Box 14 employment income) for each working adult in your household. If your compensation changed recently, check a recent pay stub for your current annualized salary and note expected annual raises.',
      tip: 'Use gross (before-tax) annual employment income—taxes in retirement are modeled separately.',
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_income_t4'),
      statusDetail: checkedSet.has('collect_income_t4') ? 'Gathered' : 'Ready to collect',
    },
    {
      id: 'collect_account_statements',
      stage: 'collect',
      stepNumber: '02',
      title: 'Collect latest bank & investment statements',
      description:
        'Download or open the latest statement for every savings, chequing, TFSA, RRSP, RESP, GIC, and non-registered brokerage account. Note the institution, account type, owner, and current total balance.',
      tip: 'Statement balances are far easier and faster than exporting full multi-year transaction CSVs—you only need current balances to seed your portfolio.',
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_account_statements'),
      statusDetail: checkedSet.has('collect_account_statements') ? 'Gathered' : 'Ready to collect',
    },
    {
      id: 'collect_expense_statements',
      stage: 'collect',
      stepNumber: '03',
      title: 'Review credit card & bank statements for spending',
      description:
        'Look through 3–12 months of credit card and chequing statements to total your recurring living expenses (housing, groceries, utilities, transit, insurance, discretionary). Jot down big irregular costs too, like a car replacement, roof repair, or major trips.',
      tip: 'Statement totals are less granular than importing every transaction into ClearCashflow, but much faster for getting an accurate retirement budget.',
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_expense_statements'),
      statusDetail: checkedSet.has('collect_expense_statements') ? 'Gathered' : 'Ready to collect',
    },
    {
      id: 'collect_pensions_timeline',
      stage: 'collect',
      stepNumber: '04',
      title: 'Look up CPP, OAS & workplace pension estimates',
      description:
        'Sign into My Service Canada Account (or check a workplace DB pension statement) for your estimated annual CPP and OAS payouts at age 65, and pick a rough target retirement age and life expectancy horizon.',
      tip: 'Rough estimates work fine to start (for example, $10,000–$14,000/yr CPP and ~$8,500/yr OAS at 65) and can be refined anytime.',
      optional: true,
      isAutoCompleted: false,
      isChecked: checkedSet.has('collect_pensions_timeline'),
      statusDetail: checkedSet.has('collect_pensions_timeline') ? 'Gathered' : 'Optional',
    },
  ];

  const peopleCustomized =
    people.length > 1 ||
    Boolean(
      primaryPerson &&
        (primaryPerson.name.trim() !== 'Primary Planner' ||
          primaryPerson.birthYear !== currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge)
    );

  const portfolioHasData = assetCount > 0 || (accountCount > 0 && portfolioSummary.totalBalance > 0);
  const assetClassesConfigured = assetCount > 0 && assetsWithAllocationsCount > 0;
  const employmentConfigured = employmentCount > 0;
  const pensionsConfigured = hasGovPensions || customPensionCount > 0;
  const expensesConfigured =
    expenseSummary.activeAnnualCount > 0 ||
    expenseSummary.activePeriodicCount > 0 ||
    hasCustomBaselineExpenses;
  const projectionAssumptionsTouched =
    fireDoc.assumptions.targetRetirementAge !== DEFAULT_FIRE_ASSUMPTIONS.targetRetirementAge ||
    fireDoc.assumptions.lifeExpectancyAge !== DEFAULT_FIRE_ASSUMPTIONS.lifeExpectancyAge ||
    fireDoc.assumptions.safeWithdrawalRatePct !== DEFAULT_FIRE_ASSUMPTIONS.safeWithdrawalRatePct;

  const enterItems: FireChecklistItem[] = [
    {
      id: 'enter_people',
      stage: 'enter',
      stepNumber: '01',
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
    },
    {
      id: 'enter_accounts_portfolio',
      stage: 'enter',
      stepNumber: '02',
      title: 'Add institutions, accounts & current balances',
      description:
        'Create your financial institutions and accounts (RRSP, TFSA, Cash, Non-Registered, RESP), then add each holding or account balance from your statements so your starting portfolio reflects reality.',
      tip: 'You can add one holding per account using its total statement balance—no need to list every individual stock or ETF.',
      isAutoCompleted: portfolioHasData,
      isChecked: resolveChecked('enter_accounts_portfolio', portfolioHasData),
      statusDetail:
        assetCount > 0
          ? `${assetCount} ${assetCount === 1 ? 'asset' : 'assets'} · ${fmt(portfolioSummary.totalBalance)}`
          : accountCount > 0 || institutionCount > 0
          ? `${accountCount} ${accountCount === 1 ? 'account' : 'accounts'} · Add asset balances`
          : 'No accounts or assets added',
      destination: {
        label: 'Open Portfolio Assets',
        fireTab: 'portfolio',
        portfolioSubTab: 'assets',
      },
    },
    {
      id: 'enter_asset_classes',
      stage: 'enter',
      stepNumber: '03',
      title: 'Classify asset classes & optional geography',
      description:
        'Assign Equities, Fixed Income / Bonds, and Cash percentages on your assets—plus optional geographic splits—to drive Portfolio charts and retirement modeling.',
      tip: 'Skip for now if you only need total portfolio value or prefer custom mix weights in Modeling.',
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
    },
    {
      id: 'enter_employment_income',
      stage: 'enter',
      stepNumber: '04',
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
    },
    {
      id: 'enter_pensions_growth',
      stage: 'enter',
      stepNumber: '05',
      title: 'Add CPP, OAS, pensions & investment return',
      description:
        'Enter estimated annual CPP and OAS benefits (with start ages, typically 60–70) plus any employer DB pension, and review your expected annual investment return rate. Remember to apply changes to your projection.',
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
      secondaryDestinations: [
        {
          label: 'Investment Return',
          fireTab: 'income',
          incomeSubTab: 'investment',
        },
      ],
    },
    {
      id: 'enter_expenses_tax',
      stage: 'enter',
      stepNumber: '06',
      title: 'Enter regular & infrequent expenses + tax rate',
      description:
        'Enter annual living expenses from your credit card and bank statements (or populate automatically if you already imported transactions into ClearCashflow). Add multi-year periodic outlays like vehicles or home repairs, and set your retirement tax drag %.',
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
    },
    {
      id: 'review_projection',
      stage: 'enter',
      stepNumber: '07',
      title: 'Review assumptions & check your FI projection',
      description:
        'Open the Basic tab on Horizon Projection to confirm your World & Plan Assumptions, target retirement age, life expectancy, inflation rate, and safe withdrawal rate (e.g., 4%), then inspect your projected charts and cashflow table.',
      tip: 'Switch between Today’s Dollars and Future Nominal anytime to verify purchasing power.',
      isAutoCompleted: portfolioHasData && employmentConfigured && expensesConfigured && projectionAssumptionsTouched,
      isChecked: resolveChecked(
        'review_projection',
        portfolioHasData && employmentConfigured && expensesConfigured && projectionAssumptionsTouched
      ),
      statusDetail: `Retire age ${fireDoc.assumptions.targetRetirementAge} · Horizon ${fireDoc.assumptions.lifeExpectancyAge} · ${fireDoc.assumptions.safeWithdrawalRatePct}% SWR`,
      destination: {
        label: 'Open Horizon Projection',
        fireTab: 'projection',
        projectionSubTab: 'basic',
      },
    },
  ];

  const allItems = [...collectItems, ...enterItems];
  const collectCompletedCount = collectItems.filter((i) => i.isChecked).length;
  const enterCompletedCount = enterItems.filter((i) => i.isChecked).length;
  const completedCount = collectCompletedCount + enterCompletedCount;
  const totalCount = allItems.length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Core readiness = portfolio balances + employment + expenses entered
  const isCoreComplete = portfolioHasData && employmentConfigured && expensesConfigured;

  const hasAnyManualChecks =
    (fireDoc.setupChecklist?.checkedIds.length ?? 0) > 0 ||
    (fireDoc.setupChecklist?.uncheckedAutoIds?.length ?? 0) > 0;

  return {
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
  const people = fireDoc.incomeWorksheet?.people ?? [];
  const primaryPerson = people.find((p) => p.role === 'primary') ?? people[0] ?? null;
  const peopleCustomized =
    people.length > 1 ||
    Boolean(
      primaryPerson &&
        (primaryPerson.name.trim() !== 'Primary Planner' ||
          primaryPerson.birthYear !== currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge)
    );

  const portfolioSummary = summarizePortfolio(fireDoc.portfolio, people);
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

  const expenseSummary = summarizeExpenseWorksheet(fireDoc.expenseWorksheet);
  const hasCustomBaselineExpenses =
    fireDoc.assumptions.annualExpenses !== DEFAULT_FIRE_ASSUMPTIONS.annualExpenses;
  const expensesConfigured =
    expenseSummary.activeAnnualCount > 0 ||
    expenseSummary.activePeriodicCount > 0 ||
    hasCustomBaselineExpenses;

  const peopleTodo = !peopleCustomized;
  const portfolioAssetsTodo = !portfolioHasData;
  const portfolioAssetClassesTodo = !assetClassesConfigured;
  const portfolioTodo =
    portfolioAssetsTodo && fireDoc.assumptions.startingPortfolioOverride === null;
  const incomeEmploymentTodo = !employmentConfigured;
  const incomePensionsTodo = !pensionsConfigured;
  const incomeTodo =
    incomeEmploymentTodo && fireDoc.assumptions.annualIncomeOverride === null;
  const expenseRegularTodo = (fireDoc.expenseWorksheet?.annualItems.length ?? 0) === 0;
  const expensesTodo =
    !expensesConfigured && fireDoc.assumptions.annualExpensesOverride === null;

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

