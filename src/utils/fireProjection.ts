import {
  FireAssumptions,
  FireDocument,
  FireLifeEvent,
  FireTaxBaseMode,
  FireYearOverride,
} from '../types/fire';
import {
  getPeriodicItemLastYear,
  periodicItemOccursInYear,
  resolvePeriodicIsRecurring,
  summarizeExpenseWorksheet,
} from './fireExpenseWorksheet';
import {
  buildPensionLifeEventsFromWorksheet,
  buildWindfallLifeEventsFromWorksheet,
  calculateAgeFromBirthYear,
  summarizeIncomeWorksheet,
} from './fireIncomeWorksheet';
import {
  computeAnnualTax,
  computeRetirementNeedToday,
} from './fireTax';
import { getPersonColor } from './fireDefaults';

export interface EmploymentStreamInput {
  annualAmount: number;
  annualGrowthPct: number;
  inflationIndexed?: boolean;
  startYear?: number | null;
  endYear?: number | null;
  continueInRetirement?: boolean;
}

export interface PeriodicExpenseInput {
  id: string;
  name: string;
  estimatedCost: number;
  isRecurring?: boolean;
  frequencyYears: number;
  startingYear: number;
  occurrences?: number | null;
  endYear?: number | null;
}

export interface ExpenseScheduleInput {
  annualRecurringBaseline: number;
  periodicItems: PeriodicExpenseInput[];
}

export interface ResolvedProjectionInputs {
  effectiveAssumptions: FireAssumptions;
  effectiveLifeEvents: FireLifeEvent[];
  employmentStreams: EmploymentStreamInput[];
  expenseConfig: ExpenseScheduleInput | null;
  sources: {
    ageFromPeople: boolean;
    incomeFromEmployment: boolean;
    hasEmploymentWorksheet: boolean;
    incomeOverridden: boolean;
    normalAnnualIncome: number;
    pensionsFromWorksheet: boolean;
    growthFromInvestment: boolean;
    expensesFromWorksheet: boolean;
    hasExpenseWorksheet: boolean;
    expensesOverridden: boolean;
    normalAnnualExpenses: number;
    expenseRecurringTotal: number;
    expensePeriodicAmortizedTotal: number;
    activeExpenseAnnualCount: number;
    activeExpensePeriodicCount: number;
    activeEmploymentCount: number;
    pensionTotal: number;
    householdSummaryLabel: string;
    primaryName: string;
    spouseName: string | null;
    spouseBirthYear: number | null;
  };
}

export function resolveProjectionInputs(
  fireDoc: FireDocument,
  baseYear = new Date().getFullYear()
): ResolvedProjectionInputs {
  const { assumptions, incomeWorksheet, expenseWorksheet } = fireDoc;

  const incomeSummary = incomeWorksheet
    ? summarizeIncomeWorksheet(incomeWorksheet, baseYear)
    : null;

  const ageFromPeople = Boolean(
    incomeWorksheet &&
      incomeWorksheet.people.length > 0 &&
      incomeSummary &&
      incomeSummary.primaryAge >= 1
  );
  const effectiveAge = ageFromPeople ? incomeSummary!.primaryAge : assumptions.currentAge;
  const lifespanYears = Math.max(
    1,
    Math.round(assumptions.lifeExpectancyAge) - Math.round(effectiveAge) + 1
  );
  const expenseSummary = summarizeExpenseWorksheet(expenseWorksheet, {
    currentYear: baseYear,
    lifespanYears,
  });

  const hasEmploymentRows = Boolean(
    incomeWorksheet && incomeWorksheet.employmentItems.length > 0
  );
  const incomeOverridden =
    typeof assumptions.annualIncomeOverride === 'number' &&
    Number.isFinite(assumptions.annualIncomeOverride);
  const normalAnnualIncome = hasEmploymentRows
    ? incomeSummary!.activeEmploymentTotal
    : assumptions.annualIncome;
  const employmentStreams: EmploymentStreamInput[] =
    hasEmploymentRows && !incomeOverridden
      ? incomeWorksheet!.employmentItems.map((item) => ({
          annualAmount: Math.max(0, item.annualAmount),
          annualGrowthPct: Number.isFinite(item.annualGrowthPct) ? item.annualGrowthPct : 0,
          inflationIndexed: item.inflationIndexed !== false,
          startYear: item.startYear ?? null,
          endYear: item.endYear ?? null,
          continueInRetirement: item.continueInRetirement === true,
        }))
      : [];

  const effectiveIncome = incomeOverridden
    ? Math.max(0, assumptions.annualIncomeOverride!)
    : normalAnnualIncome;
  const effectiveIncomeGrowthPct =
    hasEmploymentRows && !incomeOverridden
      ? incomeSummary!.weightedEmploymentGrowthPct
      : assumptions.incomeGrowthRatePct;

  const growthFromInvestment = Boolean(
    incomeWorksheet && Number.isFinite(incomeWorksheet.portfolioGrowthPct)
  );
  const effectivePreReturnPct = growthFromInvestment
    ? incomeWorksheet!.portfolioGrowthPct
    : assumptions.preRetirementReturnPct;
  const isPostReturnMatched =
    assumptions.matchPreRetirementReturn ??
    (growthFromInvestment
      ? Boolean(incomeWorksheet?.applyGrowthToPostRetirement)
      : Math.abs(assumptions.postRetirementReturnPct - assumptions.preRetirementReturnPct) < 0.001);
  const effectivePostReturnPct = isPostReturnMatched
    ? effectivePreReturnPct
    : growthFromInvestment && incomeWorksheet!.applyGrowthToPostRetirement
      ? incomeWorksheet!.portfolioGrowthPct
      : assumptions.postRetirementReturnPct;

  const hasExpenseRows = Boolean(
    expenseWorksheet &&
      (expenseWorksheet.annualItems.length > 0 || expenseWorksheet.periodicItems.length > 0)
  );
  const expensesOverridden =
    typeof assumptions.annualExpensesOverride === 'number' &&
    Number.isFinite(assumptions.annualExpensesOverride);
  const normalAnnualExpenses = hasExpenseRows
    ? expenseSummary.combinedAnnualExpenses
    : assumptions.annualExpenses;
  const effectiveExpenses = expensesOverridden
    ? Math.max(0, assumptions.annualExpensesOverride!)
    : normalAnnualExpenses;

  const pensionsFromWorksheet = Boolean(
    incomeWorksheet &&
      (incomeWorksheet.pensions.length > 0 || (incomeWorksheet.customPensions?.length ?? 0) > 0)
  );
  const worksheetPensionEvents = incomeWorksheet
    ? buildPensionLifeEventsFromWorksheet(incomeWorksheet, effectiveAge, baseYear)
    : [];
  const worksheetWindfallEvents = incomeWorksheet
    ? buildWindfallLifeEventsFromWorksheet(incomeWorksheet, effectiveAge, baseYear)
    : [];

  const effectiveLifeEvents = [
    ...worksheetPensionEvents,
    ...worksheetWindfallEvents,
  ];

  const expenseConfig: ExpenseScheduleInput | null =
    hasExpenseRows && !expensesOverridden && expenseWorksheet
      ? {
          annualRecurringBaseline: expenseSummary.annualRecurringProjectedTotal,
          periodicItems: expenseWorksheet.periodicItems.map((item) => ({
            id: item.id,
            name: item.name,
            estimatedCost: Math.max(0, item.estimatedCost || 0),
            isRecurring: item.isRecurring,
            frequencyYears: Math.max(1, Math.round(item.frequencyYears || 1)),
            startingYear: Math.round(item.startingYear || baseYear),
            occurrences:
              typeof item.occurrences === 'number' &&
              Number.isFinite(item.occurrences) &&
              item.occurrences >= 1
                ? Math.round(item.occurrences)
                : null,
            endYear:
              typeof item.endYear === 'number' && Number.isFinite(item.endYear)
                ? Math.round(item.endYear)
                : null,
          })),
        }
      : null;

  const explicitRetirementAge = Math.max(
    effectiveAge,
    Math.round(assumptions.targetRetirementAge)
  );

  const peopleLabels = (incomeWorksheet?.people ?? []).map((p) => {
    const age = calculateAgeFromBirthYear(p.birthYear, baseYear);
    const shortName = p.name.trim() || (p.role === 'primary' ? 'Primary' : p.role);
    return `${shortName} (${age})`;
  });

  return {
    effectiveAssumptions: {
      ...assumptions,
      currentAge: effectiveAge,
      targetRetirementAge: explicitRetirementAge,
      lifeExpectancyAge: Math.max(explicitRetirementAge, assumptions.lifeExpectancyAge),
      annualIncome: effectiveIncome,
      incomeGrowthRatePct: effectiveIncomeGrowthPct,
      preRetirementReturnPct: effectivePreReturnPct,
      postRetirementReturnPct: effectivePostReturnPct,
      annualExpenses: effectiveExpenses,
    },
    effectiveLifeEvents,
    employmentStreams,
    expenseConfig,
    sources: {
      ageFromPeople,
      incomeFromEmployment: hasEmploymentRows && !incomeOverridden,
      hasEmploymentWorksheet: hasEmploymentRows,
      incomeOverridden,
      normalAnnualIncome,
      pensionsFromWorksheet,
      growthFromInvestment,
      expensesFromWorksheet: hasExpenseRows && !expensesOverridden,
      hasExpenseWorksheet: hasExpenseRows,
      expensesOverridden,
      normalAnnualExpenses,
      expenseRecurringTotal: expenseSummary.annualRecurringProjectedTotal,
      expensePeriodicAmortizedTotal: expenseSummary.periodicAnnualAmortizedTotal,
      activeExpenseAnnualCount: expenseSummary.activeAnnualCount,
      activeExpensePeriodicCount: expenseSummary.activePeriodicCount,
      activeEmploymentCount: incomeSummary?.activeEmploymentCount ?? 0,
      pensionTotal: incomeSummary?.combinedPensionTotal ?? 0,
      householdSummaryLabel: peopleLabels.join(', '),
      primaryName: incomeSummary?.primaryPerson?.name?.trim() || 'Primary Planner',
      spouseName: incomeSummary?.spousePerson
        ? incomeSummary.spousePerson.name.trim() || 'Spouse / Partner'
        : null,
      spouseBirthYear: incomeSummary?.spousePerson
        ? Math.round(incomeSummary.spousePerson.birthYear)
        : null,
    },
  };
}

export interface FireProjectionRow {
  year: number;
  age: number;
  spouseAge: number | null;
  yearIndex: number;
  isRetired: boolean;
  inflationFactor: number;
  hasOverride: boolean;
  overrideNote?: string;

  // Nominal values
  startingPortfolioNominal: number;
  incomeNominal: number;
  expensesNominal: number;
  netCashflowNominal: number; // + contribution or - withdrawal
  investmentGrowthNominal: number;
  endingPortfolioNominal: number;
  shortfallNominal: number;
  fiTargetNominal: number;

  // Real (Today's dollars) values
  startingPortfolioReal: number;
  incomeReal: number;
  expensesReal: number;
  netCashflowReal: number;
  investmentGrowthReal: number;
  endingPortfolioReal: number;
  shortfallReal: number;
  fiTargetReal: number;

  fiProgressPct: number;
  withdrawalPct: number | null;
  reachedFi: boolean;
}

export interface FireProjectionSummary {
  rows: FireProjectionRow[];
  conservativeEndingReal: number[];
  optimisticEndingReal: number[];
  conservativeEndingNominal: number[];
  optimisticEndingNominal: number[];
  startingPortfolio: number;
  fiTargetToday: number;
  coastFireTargetToday: number;
  isCoastFireReached: boolean;
  projectedFiAge: number | null;
  projectedFiYear: number | null;
  portfolioAtRetirementReal: number;
  portfolioAtRetirementNominal: number;
  endingPortfolioAtHorizonReal: number;
  endingPortfolioAtHorizonNominal: number;
  depletionAge: number | null;
  currentSavingsRatePct: number | null;
}

interface ScenarioOverrides {
  returnDeltaPct?: number;
  inflationDeltaPct?: number;
}

function simulateHorizon(
  assumptions: FireAssumptions,
  startingPortfolio: number,
  lifeEvents: FireLifeEvent[],
  yearOverrides: Record<number, FireYearOverride>,
  baseYear: number,
  scenario: ScenarioOverrides = {},
  employmentStreams?: EmploymentStreamInput[],
  spouseBirthYear?: number | null,
  expenseConfig?: ExpenseScheduleInput | null
): FireProjectionRow[] {
  const currentAge = Math.max(1, Math.round(assumptions.currentAge));
  const lifeExpectancyAge = Math.max(currentAge, Math.round(assumptions.lifeExpectancyAge));
  const retirementAge = Math.max(currentAge, Math.round(assumptions.targetRetirementAge));

  const inflationRate = Math.max(-2, assumptions.inflationRatePct + (scenario.inflationDeltaPct ?? 0)) / 100;
  const preReturn = Math.max(-10, assumptions.preRetirementReturnPct + (scenario.returnDeltaPct ?? 0)) / 100;
  const postReturnBasePct = assumptions.matchPreRetirementReturn
    ? assumptions.preRetirementReturnPct
    : assumptions.postRetirementReturnPct;
  const postReturn = Math.max(-10, postReturnBasePct + (scenario.returnDeltaPct ?? 0)) / 100;
  const incomeGrowth = assumptions.incomeGrowthRatePct / 100;
  const swr = Math.max(0.5, assumptions.safeWithdrawalRatePct) / 100;
  const retirementExpenseRatio = Math.max(0, assumptions.retirementExpenseRatioPct) / 100;

  const rows: FireProjectionRow[] = [];
  let balance = Math.max(0, startingPortfolio);

  for (let age = currentAge; age <= lifeExpectancyAge; age += 1) {
    const yearIndex = age - currentAge;
    const year = baseYear + yearIndex;
    const inflationFactor = Math.pow(1 + inflationRate, yearIndex);
    const isRetired = age >= retirementAge;
    const override = yearOverrides[year];

    let baseIncomeNominal = 0;
    if (employmentStreams && employmentStreams.length > 0) {
      for (let s = 0; s < employmentStreams.length; s += 1) {
        const stream = employmentStreams[s];
        if (stream.startYear != null && year < stream.startYear) continue;
        if (stream.endYear != null && year > stream.endYear) continue;
        if (isRetired && !stream.continueInRetirement) continue;
        const indexed = stream.inflationIndexed !== false;
        baseIncomeNominal +=
          stream.annualAmount *
          Math.pow(1 + stream.annualGrowthPct / 100, yearIndex) *
          (indexed ? inflationFactor : 1);
      }
    } else if (!isRetired) {
      baseIncomeNominal = assumptions.annualIncome * Math.pow(1 + incomeGrowth, yearIndex);
    }

    let baseExpensesNominal = 0;
    if (expenseConfig) {
      const recurringNominal =
        expenseConfig.annualRecurringBaseline *
        (isRetired ? retirementExpenseRatio : 1) *
        inflationFactor;
      let periodicNominal = 0;
      for (let p = 0; p < expenseConfig.periodicItems.length; p += 1) {
        const item = expenseConfig.periodicItems[p];
        if (periodicItemOccursInYear(item, year)) {
          periodicNominal += item.estimatedCost * inflationFactor;
        }
      }
      baseExpensesNominal = recurringNominal + periodicNominal;
    } else {
      const baseRealExpense = assumptions.annualExpenses * (isRetired ? retirementExpenseRatio : 1);
      baseExpensesNominal = baseRealExpense * inflationFactor;
    }

    if (override) {
      if (typeof override.annualIncome === 'number' && Number.isFinite(override.annualIncome)) {
        baseIncomeNominal = Math.max(0, override.annualIncome) * inflationFactor;
      }
      if (typeof override.annualExpenses === 'number' && Number.isFinite(override.annualExpenses)) {
        baseExpensesNominal = Math.max(0, override.annualExpenses) * inflationFactor;
      }
    }

    let eventIncomeNominal = 0;
    let eventExpenseNominal = 0;
    let directContributionNominal = 0;
    let directWithdrawalNominal = 0;

    for (const ev of lifeEvents) {
      if (age < ev.startAge) continue;
      if (ev.endAge !== null && age > ev.endAge) continue;
      const amt = ev.inflationIndexed ? ev.amount * inflationFactor : ev.amount;
      if (ev.type === 'income') eventIncomeNominal += amt;
      else if (ev.type === 'expense') eventExpenseNominal += amt;
      else if (ev.type === 'contribution') directContributionNominal += amt;
      else if (ev.type === 'withdrawal') directWithdrawalNominal += amt;
    }

    const totalIncomeNominal = Math.max(0, baseIncomeNominal + eventIncomeNominal);
    const preTaxExpensesNominal = Math.max(0, baseExpensesNominal + eventExpenseNominal);
    const taxCalc = computeAnnualTax(
      assumptions,
      totalIncomeNominal,
      preTaxExpensesNominal,
      inflationFactor
    );
    const taxNominal = taxCalc.taxNominal;
    const totalExpensesNominal = preTaxExpensesNominal + taxNominal;

    const netPortfolioFlowNominal =
      totalIncomeNominal -
      totalExpensesNominal +
      directContributionNominal -
      directWithdrawalNominal;

    const startingPortfolioNominal = balance;
    const rate = isRetired ? postReturn : preReturn;

    let growthNominal = 0;
    let endingPortfolioNominal = 0;
    let shortfallNominal = 0;

    if (startingPortfolioNominal <= 0 && netPortfolioFlowNominal <= 0) {
      growthNominal = 0;
      endingPortfolioNominal = 0;
      shortfallNominal = Math.abs(netPortfolioFlowNominal);
    } else {
      const effectiveBase = Math.max(0, startingPortfolioNominal + netPortfolioFlowNominal * 0.5);
      growthNominal = effectiveBase * rate;
      const rawEnd = startingPortfolioNominal + netPortfolioFlowNominal + growthNominal;
      if (rawEnd < 0) {
        shortfallNominal = Math.abs(rawEnd);
        endingPortfolioNominal = 0;
      } else {
        endingPortfolioNominal = rawEnd;
      }
    }

    const annualRetirementNeedToday = computeRetirementNeedToday(assumptions).totalNeedToday;
    const fiTargetReal = annualRetirementNeedToday / swr;
    const fiTargetNominal = fiTargetReal * inflationFactor;
    const fiProgressPct =
      fiTargetNominal > 0
        ? (endingPortfolioNominal / fiTargetNominal) * 100
        : endingPortfolioNominal > 0
        ? 100
        : 0;
    const withdrawalPct =
      startingPortfolioNominal > 0
        ? (totalExpensesNominal / startingPortfolioNominal) * 100
        : null;

    rows.push({
      year,
      age,
      spouseAge: spouseBirthYear != null ? Math.max(0, year - spouseBirthYear) : null,
      yearIndex,
      isRetired,
      inflationFactor,
      hasOverride: Boolean(
        override &&
          (override.annualIncome !== undefined || override.annualExpenses !== undefined)
      ),
      overrideNote: override?.note,
      startingPortfolioNominal,
      incomeNominal: totalIncomeNominal,
      expensesNominal: totalExpensesNominal,
      netCashflowNominal: netPortfolioFlowNominal,
      investmentGrowthNominal: growthNominal,
      endingPortfolioNominal,
      shortfallNominal,
      fiTargetNominal,
      startingPortfolioReal: startingPortfolioNominal / inflationFactor,
      incomeReal: totalIncomeNominal / inflationFactor,
      expensesReal: totalExpensesNominal / inflationFactor,
      netCashflowReal: netPortfolioFlowNominal / inflationFactor,
      investmentGrowthReal: growthNominal / inflationFactor,
      endingPortfolioReal: endingPortfolioNominal / inflationFactor,
      shortfallReal: shortfallNominal / inflationFactor,
      fiTargetReal,
      fiProgressPct,
      withdrawalPct,
      reachedFi: endingPortfolioNominal >= fiTargetNominal && fiTargetNominal > 0,
    });

    balance = endingPortfolioNominal;
  }

  return rows;
}

export function computeFireProjection(
  assumptions: FireAssumptions,
  startingPortfolio: number,
  lifeEvents: FireLifeEvent[],
  yearOverrides: Record<number, FireYearOverride>,
  baseYear = new Date().getFullYear(),
  employmentStreams?: EmploymentStreamInput[],
  spouseBirthYear?: number | null,
  expenseConfig?: ExpenseScheduleInput | null
): FireProjectionSummary {
  const rows = simulateHorizon(
    assumptions,
    startingPortfolio,
    lifeEvents,
    yearOverrides,
    baseYear,
    {},
    employmentStreams,
    spouseBirthYear,
    expenseConfig
  );

  const conservativeRows = simulateHorizon(
    assumptions,
    startingPortfolio,
    lifeEvents,
    yearOverrides,
    baseYear,
    { returnDeltaPct: -1.5, inflationDeltaPct: 0.5 },
    employmentStreams,
    spouseBirthYear,
    expenseConfig
  );

  const optimisticRows = simulateHorizon(
    assumptions,
    startingPortfolio,
    lifeEvents,
    yearOverrides,
    baseYear,
    { returnDeltaPct: 1.0, inflationDeltaPct: -0.25 },
    employmentStreams,
    spouseBirthYear,
    expenseConfig
  );

  const swr = Math.max(0.5, assumptions.safeWithdrawalRatePct) / 100;
  const annualRetirementNeedToday = computeRetirementNeedToday(assumptions).totalNeedToday;
  const fiTargetToday = annualRetirementNeedToday / swr;

  // Coast FIRE target today: amount needed today so that compounding at real pre-retirement return reaches FI Target at targetRetirementAge
  const yearsToRetirement = Math.max(0, assumptions.targetRetirementAge - assumptions.currentAge);
  const realPreReturn =
    (1 + assumptions.preRetirementReturnPct / 100) / (1 + assumptions.inflationRatePct / 100) - 1;
  const coastFireTargetToday =
    yearsToRetirement === 0 || realPreReturn <= -0.99
      ? fiTargetToday
      : fiTargetToday / Math.pow(1 + realPreReturn, yearsToRetirement);

  const fiRow = rows.find((r) => r.reachedFi);
  const retirementRow =
    rows.find((r) => r.age >= assumptions.targetRetirementAge) ?? rows[rows.length - 1];
  const lastRow = rows[rows.length - 1];
  const depletedRow = rows.find((r) => r.shortfallNominal > 0 || (r.isRetired && r.endingPortfolioNominal <= 0));

  const firstRow = rows[0];
  const currentSavingsRatePct =
    firstRow && firstRow.incomeNominal > 0
      ? ((firstRow.incomeNominal - firstRow.expensesNominal) / firstRow.incomeNominal) * 100
      : null;

  return {
    rows,
    conservativeEndingReal: conservativeRows.map((r) => r.endingPortfolioReal),
    optimisticEndingReal: optimisticRows.map((r) => r.endingPortfolioReal),
    conservativeEndingNominal: conservativeRows.map((r) => r.endingPortfolioNominal),
    optimisticEndingNominal: optimisticRows.map((r) => r.endingPortfolioNominal),
    startingPortfolio,
    fiTargetToday,
    coastFireTargetToday,
    isCoastFireReached: startingPortfolio >= coastFireTargetToday && fiTargetToday > 0,
    projectedFiAge: startingPortfolio >= fiTargetToday && fiTargetToday > 0
      ? assumptions.currentAge
      : fiRow
      ? fiRow.age
      : null,
    projectedFiYear: startingPortfolio >= fiTargetToday && fiTargetToday > 0
      ? baseYear
      : fiRow
      ? fiRow.year
      : null,
    portfolioAtRetirementReal: retirementRow?.endingPortfolioReal ?? startingPortfolio,
    portfolioAtRetirementNominal: retirementRow?.endingPortfolioNominal ?? startingPortfolio,
    endingPortfolioAtHorizonReal: lastRow?.endingPortfolioReal ?? startingPortfolio,
    endingPortfolioAtHorizonNominal: lastRow?.endingPortfolioNominal ?? startingPortfolio,
    depletionAge: depletedRow ? depletedRow.age : null,
    currentSavingsRatePct,
  };
}

export type ProjectionBreakdownCategory =
  | 'override'
  | 'employment'
  | 'baseline'
  | 'pension'
  | 'life_event'
  | 'expense_annual'
  | 'expense_periodic'
  | 'tax';

export interface ProjectionBreakdownLine {
  id: string;
  label: string;
  sourceLabel: string;
  category: ProjectionBreakdownCategory;
  baseAmount: number;
  nominalAmount: number;
  realAmount: number;
  formulaText: string;
  statusNote?: string;
}

export interface ProjectionYearBreakdown {
  year: number;
  age: number;
  spouseAge: number | null;
  primaryName: string;
  spouseName: string | null;
  yearIndex: number;
  isRetired: boolean;
  inflationRatePct: number;
  inflationFactor: number;
  income: {
    hasOverride: boolean;
    sourceKind: 'override' | 'employment_worksheet' | 'assumptions';
    totalNominal: number;
    totalReal: number;
    baseTotalNominal: number;
    baseTotalReal: number;
    eventsTotalNominal: number;
    eventsTotalReal: number;
    baseLines: ProjectionBreakdownLine[];
    eventLines: ProjectionBreakdownLine[];
    inactiveLines: ProjectionBreakdownLine[];
  };
  expenses: {
    hasOverride: boolean;
    sourceKind: 'override' | 'expense_worksheet' | 'assumptions';
    retirementExpenseRatioPct: number;
    appliedRatioPct: number;
    retirementTaxRatePct: number;
    taxBaseMode: FireTaxBaseMode;
    taxableBaseNominal: number;
    taxableBaseReal: number;
    taxIncomeSplittingEnabled?: boolean;
    taxSplitPrimaryPct?: number;
    taxSplitSpousePct?: number;
    taxPrimaryRatePct?: number;
    taxSpouseRatePct?: number;
    preTaxTotalNominal: number;
    preTaxTotalReal: number;
    taxNominal: number;
    taxReal: number;
    totalNominal: number;
    totalReal: number;
    baseTotalNominal: number;
    baseTotalReal: number;
    eventsTotalNominal: number;
    eventsTotalReal: number;
    baseLines: ProjectionBreakdownLine[];
    eventLines: ProjectionBreakdownLine[];
    inactiveLines: ProjectionBreakdownLine[];
  };
}

export function buildProjectionYearBreakdown(
  fireDoc: FireDocument,
  row: FireProjectionRow,
  baseYear = new Date().getFullYear()
): ProjectionYearBreakdown {
  const resolved = resolveProjectionInputs(fireDoc, baseYear);
  const { effectiveAssumptions, effectiveLifeEvents, sources } = resolved;
  const { yearOverrides, incomeWorksheet, expenseWorksheet } = fireDoc;
  const { year, age, yearIndex, isRetired, inflationFactor } = row;
  const override = yearOverrides[year];

  const peopleById = new Map(
    (incomeWorksheet?.people ?? []).map((p) => [p.id, p])
  );

  // --- INCOME BREAKDOWN ---
  const hasIncomeOverride = Boolean(
    override && typeof override.annualIncome === 'number' && Number.isFinite(override.annualIncome)
  );
  const incomeBaseLines: ProjectionBreakdownLine[] = [];
  const incomeInactiveLines: ProjectionBreakdownLine[] = [];

  if (hasIncomeOverride) {
    const todayVal = Math.max(0, override!.annualIncome!);
    const nominalVal = todayVal * inflationFactor;
    incomeBaseLines.push({
      id: `inc_override_${year}`,
      label: override?.note?.trim() ? `Year Override (${override.note.trim()})` : `Custom Year ${year} Income`,
      sourceLabel: 'Year Override',
      category: 'override',
      baseAmount: todayVal,
      nominalAmount: nominalVal,
      realAmount: todayVal,
      formulaText:
        yearIndex === 0
          ? 'Custom income in today’s dollars'
          : `Custom today’s $ × ${inflationFactor.toFixed(3)}× inflation`,
    });
  } else if (sources.incomeFromEmployment && incomeWorksheet) {
    for (const item of incomeWorksheet.employmentItems) {
      const earner = item.personId ? peopleById.get(item.personId)?.name || 'Earner' : 'Household';
      const amt = Math.max(0, item.annualAmount);
      const growthPct = Number.isFinite(item.annualGrowthPct) ? item.annualGrowthPct : 0;

      if (item.startYear != null && year < item.startYear) {
        incomeInactiveLines.push({
          id: item.id,
          label: item.label,
          sourceLabel: `Employment · ${earner}`,
          category: 'employment',
          baseAmount: amt,
          nominalAmount: 0,
          realAmount: 0,
          formulaText: `Starts in ${item.startYear}`,
          statusNote: `Starts ${item.startYear}`,
        });
        continue;
      }

      if (item.endYear != null && year > item.endYear) {
        incomeInactiveLines.push({
          id: item.id,
          label: item.label,
          sourceLabel: `Employment · ${earner}`,
          category: 'employment',
          baseAmount: amt,
          nominalAmount: 0,
          realAmount: 0,
          formulaText: `Ended after ${item.endYear}`,
          statusNote: `Ended ${item.endYear}`,
        });
        continue;
      }

      if (isRetired && !item.continueInRetirement) {
        incomeInactiveLines.push({
          id: item.id,
          label: item.label,
          sourceLabel: `Employment · ${earner}`,
          category: 'employment',
          baseAmount: amt,
          nominalAmount: 0,
          realAmount: 0,
          formulaText: `Stopped at retirement age ${effectiveAssumptions.targetRetirementAge}`,
          statusNote: `Retired (${effectiveAssumptions.targetRetirementAge})`,
        });
        continue;
      }

      const nominalVal = amt * Math.pow(1 + growthPct / 100, yearIndex);
      const realVal = nominalVal / inflationFactor;
      const growthExpr =
        yearIndex === 0
          ? 'Base year (yr 0)'
          : `(1 + ${growthPct.toFixed(1)}%)^${yearIndex}`;
      const rangeParts = [
        item.startYear != null ? `Starts ${item.startYear}` : null,
        item.endYear != null ? `Ends ${item.endYear}` : null,
        item.continueInRetirement ? 'Continues in retirement' : null,
      ].filter(Boolean);

      incomeBaseLines.push({
        id: item.id,
        label: item.label,
        sourceLabel: `Employment · ${earner}${rangeParts.length > 0 ? ` · ${rangeParts.join(' · ')}` : ''}`,
        category: 'employment',
        baseAmount: amt,
        nominalAmount: nominalVal,
        realAmount: realVal,
        formulaText: growthExpr,
      });
    }
  } else {
    const amt = Math.max(0, effectiveAssumptions.annualIncome);
    const growthPct = effectiveAssumptions.incomeGrowthRatePct;
    if (isRetired) {
      incomeInactiveLines.push({
        id: 'inc_baseline_retired',
        label: 'Baseline Annual Income',
        sourceLabel: 'Assumptions',
        category: 'baseline',
        baseAmount: amt,
        nominalAmount: 0,
        realAmount: 0,
        formulaText: `Stopped at retirement age ${effectiveAssumptions.targetRetirementAge}`,
        statusNote: 'Retired',
      });
    } else {
      const nominalVal = amt * Math.pow(1 + growthPct / 100, yearIndex);
      const realVal = nominalVal / inflationFactor;
      incomeBaseLines.push({
        id: 'inc_baseline',
        label: sources.incomeOverridden ? 'Annual Income Override' : 'Baseline Annual Income',
        sourceLabel: sources.incomeOverridden ? 'Override' : 'Assumptions',
        category: sources.incomeOverridden ? 'override' : 'baseline',
        baseAmount: amt,
        nominalAmount: nominalVal,
        realAmount: realVal,
        formulaText:
          yearIndex === 0
            ? 'Base year (yr 0)'
            : `(1 + ${growthPct.toFixed(1)}%)^${yearIndex}`,
      });
    }
  }

  const incomeEventLines: ProjectionBreakdownLine[] = [];
  for (const ev of effectiveLifeEvents) {
    if (ev.type !== 'income') continue;
    const isPension = ev.id.startsWith('evt_pension_');
    const isActive = age >= ev.startAge && (ev.endAge === null || age <= ev.endAge);

    if (!isActive) {
      incomeInactiveLines.push({
        id: ev.id,
        label: ev.name,
        sourceLabel: isPension ? 'Income Worksheet · Pensions' : 'Life Event',
        category: isPension ? 'pension' : 'life_event',
        baseAmount: ev.amount,
        nominalAmount: 0,
        realAmount: 0,
        formulaText:
          age < ev.startAge
            ? `Starts at primary age ${ev.startAge} (${baseYear + (ev.startAge - effectiveAssumptions.currentAge)})`
            : `Ended at age ${ev.endAge}`,
        statusNote: age < ev.startAge ? `Starts age ${ev.startAge}` : `Ended age ${ev.endAge}`,
      });
      continue;
    }

    const nominalVal = ev.inflationIndexed ? ev.amount * inflationFactor : ev.amount;
    const realVal = nominalVal / inflationFactor;
    incomeEventLines.push({
      id: ev.id,
      label: ev.name,
      sourceLabel: isPension ? 'Income Worksheet · Pensions' : 'Life Event',
      category: isPension ? 'pension' : 'life_event',
      baseAmount: ev.amount,
      nominalAmount: nominalVal,
      realAmount: realVal,
      formulaText: ev.inflationIndexed
        ? yearIndex === 0
          ? 'Today’s $ (inflation-indexed)'
          : `Today’s $ × ${inflationFactor.toFixed(3)}× inflation`
        : 'Fixed nominal (not inflation-indexed)',
    });
  }

  const incomeBaseTotalNominal = incomeBaseLines.reduce((s, l) => s + l.nominalAmount, 0);
  const incomeBaseTotalReal = incomeBaseLines.reduce((s, l) => s + l.realAmount, 0);
  const incomeEventsTotalNominal = incomeEventLines.reduce((s, l) => s + l.nominalAmount, 0);
  const incomeEventsTotalReal = incomeEventLines.reduce((s, l) => s + l.realAmount, 0);

  // --- EXPENSES BREAKDOWN ---
  const hasExpenseOverride = Boolean(
    override && typeof override.annualExpenses === 'number' && Number.isFinite(override.annualExpenses)
  );
  const appliedRatioPct = isRetired ? effectiveAssumptions.retirementExpenseRatioPct : 100;
  const ratioFactor = Math.max(0, appliedRatioPct) / 100;

  const expenseBaseLines: ProjectionBreakdownLine[] = [];
  const expenseInactiveLines: ProjectionBreakdownLine[] = [];

  const infRatePct = effectiveAssumptions.inflationRatePct;
  const infExpr =
    yearIndex === 0
      ? ''
      : `× (1 + ${infRatePct.toFixed(1)}%)^${yearIndex}`;

  if (hasExpenseOverride) {
    const todayVal = Math.max(0, override!.annualExpenses!);
    const nominalVal = todayVal * inflationFactor;
    expenseBaseLines.push({
      id: `exp_override_${year}`,
      label: override?.note?.trim()
        ? `Year Override (${override.note.trim()})`
        : `Custom Year ${year} Expenses`,
      sourceLabel: 'Year Override',
      category: 'override',
      baseAmount: todayVal,
      nominalAmount: nominalVal,
      realAmount: todayVal,
      formulaText:
        yearIndex === 0
          ? 'Custom expenses in today’s dollars'
          : `Custom today’s $ ${infExpr} (${inflationFactor.toFixed(3)}×)`,
    });
  } else if (sources.expensesFromWorksheet && expenseWorksheet) {
    for (const item of expenseWorksheet.annualItems) {
      const baseAmt = Math.max(0, item.projectedAnnualAmount || 0);
      const realVal = baseAmt * ratioFactor;
      const nominalVal = realVal * inflationFactor;
      const ratioPart = isRetired && appliedRatioPct !== 100 ? `${appliedRatioPct}% ratio` : '';
      const formulaParts = [
        ratioPart || (yearIndex === 0 ? 'Base year baseline' : 'Baseline'),
        infExpr,
      ].filter(Boolean);
      expenseBaseLines.push({
        id: item.id,
        label: item.name,
        sourceLabel: 'Expense Worksheet · Recurring',
        category: 'expense_annual',
        baseAmount: baseAmt,
        nominalAmount: nominalVal,
        realAmount: realVal,
        formulaText: formulaParts.join(' '),
      });
    }

    for (const item of expenseWorksheet.periodicItems) {
      const cost = Math.max(0, item.estimatedCost || 0);
      const isRecurring = resolvePeriodicIsRecurring(item);
      const freq = Math.max(1, Math.round(item.frequencyYears || 1));
      const firstYear = Math.round(item.startingYear || baseYear);
      const lastYear = getPeriodicItemLastYear(item);
      const occursThisYear = periodicItemOccursInYear(item, year);
      if (!occursThisYear) {
        const isCompleted = lastYear !== null && year > lastYear;
        const nextYear = !isRecurring
          ? firstYear
          : year < firstYear
            ? firstYear
            : year + (freq - ((year - firstYear) % freq));
        const endsSuffix =
          lastYear !== null ? ` until ${lastYear}` : '';
        expenseInactiveLines.push({
          id: item.id,
          label: item.name,
          sourceLabel: isRecurring
            ? `Expense Worksheet · Every ${freq} yr${freq === 1 ? '' : 's'}`
            : `Expense Worksheet · One-time (${firstYear})`,
          category: 'expense_periodic',
          baseAmount: cost,
          nominalAmount: 0,
          realAmount: 0,
          formulaText: isRecurring
            ? `Occurs every ${freq} yr${freq === 1 ? '' : 's'} from ${firstYear}${endsSuffix} ($${Math.round(cost).toLocaleString()} base)`
            : `One-time expense in ${firstYear} ($${Math.round(cost).toLocaleString()} base)`,
          statusNote: isCompleted ? `Ended ${lastYear}` : `Next: ${nextYear}`,
        });
        continue;
      }

      const realVal = cost;
      const nominalVal = cost * inflationFactor;
      expenseBaseLines.push({
        id: item.id,
        label: item.name,
        sourceLabel: isRecurring
          ? `Expense Worksheet · Scheduled (${freq} yr cycle)`
          : `Expense Worksheet · One-time (${firstYear})`,
        category: 'expense_periodic',
        baseAmount: cost,
        nominalAmount: nominalVal,
        realAmount: realVal,
        formulaText:
          yearIndex === 0
            ? `Scheduled in ${year}`
            : `Scheduled in ${year} ${infExpr}`,
      });
    }

    expenseBaseLines.sort((a, b) => b.realAmount - a.realAmount);
  } else {
    const baseAmt = Math.max(0, effectiveAssumptions.annualExpenses);
    const realVal = baseAmt * ratioFactor;
    const nominalVal = realVal * inflationFactor;
    const ratioPart = isRetired && appliedRatioPct !== 100 ? `${appliedRatioPct}% ratio` : '';
    const formulaParts = [
      ratioPart || (yearIndex === 0 ? 'Base year baseline' : 'Baseline'),
      infExpr,
    ].filter(Boolean);
    expenseBaseLines.push({
      id: 'exp_baseline',
      label: sources.expensesOverridden ? 'Annual Expenses Override' : 'Baseline Annual Expenses',
      sourceLabel: sources.expensesOverridden ? 'Override' : 'Assumptions',
      category: sources.expensesOverridden ? 'override' : 'baseline',
      baseAmount: baseAmt,
      nominalAmount: nominalVal,
      realAmount: realVal,
      formulaText: formulaParts.join(' '),
    });
  }

  const expenseEventLines: ProjectionBreakdownLine[] = [];

  const expenseBaseTotalNominal = expenseBaseLines.reduce((s, l) => s + l.nominalAmount, 0);
  const expenseBaseTotalReal = expenseBaseLines.reduce((s, l) => s + l.realAmount, 0);
  const expenseEventsTotalNominal = expenseEventLines.reduce((s, l) => s + l.nominalAmount, 0);
  const expenseEventsTotalReal = expenseEventLines.reduce((s, l) => s + l.realAmount, 0);

  const totalIncomeNominal = Math.max(0, incomeBaseTotalNominal + incomeEventsTotalNominal);
  const preTaxTotalNominal = Math.max(0, expenseBaseTotalNominal + expenseEventsTotalNominal);
  const preTaxTotalReal = Math.max(0, expenseBaseTotalReal + expenseEventsTotalReal);
  const taxCalc = computeAnnualTax(
    effectiveAssumptions,
    totalIncomeNominal,
    preTaxTotalNominal,
    inflationFactor
  );
  const taxRatePct = taxCalc.effectiveRatePct;
  const taxNominal = taxCalc.taxNominal;
  const taxReal = taxCalc.taxReal;

  return {
    year,
    age,
    spouseAge: row.spouseAge,
    primaryName: sources.primaryName,
    spouseName: sources.spouseName,
    yearIndex,
    isRetired,
    inflationRatePct: effectiveAssumptions.inflationRatePct,
    inflationFactor,
    income: {
      hasOverride: hasIncomeOverride,
      sourceKind: hasIncomeOverride
        ? 'override'
        : sources.incomeFromEmployment
        ? 'employment_worksheet'
        : 'assumptions',
      totalNominal: totalIncomeNominal,
      totalReal: Math.max(0, incomeBaseTotalReal + incomeEventsTotalReal),
      baseTotalNominal: incomeBaseTotalNominal,
      baseTotalReal: incomeBaseTotalReal,
      eventsTotalNominal: incomeEventsTotalNominal,
      eventsTotalReal: incomeEventsTotalReal,
      baseLines: incomeBaseLines,
      eventLines: incomeEventLines,
      inactiveLines: incomeInactiveLines,
    },
    expenses: {
      hasOverride: hasExpenseOverride,
      sourceKind: hasExpenseOverride
        ? 'override'
        : sources.expensesFromWorksheet
        ? 'expense_worksheet'
        : 'assumptions',
      retirementExpenseRatioPct: effectiveAssumptions.retirementExpenseRatioPct,
      appliedRatioPct,
      retirementTaxRatePct: taxRatePct,
      taxBaseMode: taxCalc.mode,
      taxableBaseNominal: taxCalc.taxableBaseNominal,
      taxableBaseReal: taxCalc.taxableBaseReal,
      taxIncomeSplittingEnabled: taxCalc.incomeSplittingEnabled,
      taxSplitPrimaryPct: taxCalc.primarySplitPct,
      taxSplitSpousePct: taxCalc.spouseSplitPct,
      taxPrimaryRatePct: taxCalc.primaryRatePct,
      taxSpouseRatePct: taxCalc.spouseRatePct,
      preTaxTotalNominal,
      preTaxTotalReal,
      taxNominal,
      taxReal,
      totalNominal: preTaxTotalNominal + taxNominal,
      totalReal: preTaxTotalReal + taxReal,
      baseTotalNominal: expenseBaseTotalNominal,
      baseTotalReal: expenseBaseTotalReal,
      eventsTotalNominal: expenseEventsTotalNominal,
      eventsTotalReal: expenseEventsTotalReal,
      baseLines: expenseBaseLines,
      eventLines: expenseEventLines,
      inactiveLines: expenseInactiveLines,
    },
  };
}

export interface IncomePersonSeries {
  key: string;
  label: string;
  color: string;
}

export interface IncomeBreakdownByPersonResult {
  series: IncomePersonSeries[];
  rows: Array<Record<string, number>>;
}

const PERSON_INCOME_COLORS = [
  '#059669', // emerald-600 (primary)
  '#0ea5e9', // sky-500 (spouse)
  '#8b5cf6', // violet-500
  '#d97706', // amber-600
  '#14b8a6', // teal-500
];

const HOUSEHOLD_INCOME_KEY = '__household__';
const HOUSEHOLD_INCOME_COLOR = '#65a30d'; // lime-600

export function computeIncomeByPersonForHorizon(
  fireDoc: FireDocument,
  rows: FireProjectionRow[],
  baseYear: number,
  isReal: boolean
): IncomeBreakdownByPersonResult {
  const { incomeWorksheet, yearOverrides } = fireDoc;
  const resolved = resolveProjectionInputs(fireDoc, baseYear);
  const { effectiveAssumptions, effectiveLifeEvents, sources } = resolved;

  const people = incomeWorksheet?.people ?? [];
  const personById = new Map(people.map((p) => [p.id, p]));
  const customPensionOwnerMap = new Map(
    (incomeWorksheet?.customPensions ?? []).map((cp) => [cp.id, cp.personId])
  );
  const windfallOwnerMap = new Map(
    (incomeWorksheet?.windfallItems ?? []).map((wf) => [wf.id, wf.personId ?? null])
  );

  // Order people deterministically: primary, spouse, then others
  const orderedPeople = [...people].sort((a, b) => {
    const rank = (role: string) => (role === 'primary' ? 0 : role === 'spouse' ? 1 : 2);
    return rank(a.role) - rank(b.role);
  });

  const personMeta = new Map<string, IncomePersonSeries>();
  orderedPeople.forEach((p) => {
    const fallbackLabel =
      p.role === 'primary' ? 'Primary' : p.role === 'spouse' ? 'Spouse' : 'Household Member';
    personMeta.set(p.id, {
      key: p.id,
      label: p.name.trim() || fallbackLabel,
      color: getPersonColor(p, orderedPeople),
    });
  });

  const getOwnerKeyFromLifeEvent = (eventId: string): string => {
    if (eventId.startsWith('evt_pension_cpp_')) {
      const pid = eventId.slice('evt_pension_cpp_'.length);
      return personById.has(pid) ? pid : HOUSEHOLD_INCOME_KEY;
    }
    if (eventId.startsWith('evt_pension_oas_')) {
      const pid = eventId.slice('evt_pension_oas_'.length);
      return personById.has(pid) ? pid : HOUSEHOLD_INCOME_KEY;
    }
    if (eventId.startsWith('evt_pension_custom_')) {
      const cpId = eventId.slice('evt_pension_custom_'.length);
      const pid = customPensionOwnerMap.get(cpId);
      return pid && personById.has(pid) ? pid : HOUSEHOLD_INCOME_KEY;
    }
    if (eventId.startsWith('evt_windfall_')) {
      const wfId = eventId.slice('evt_windfall_'.length);
      const pid = windfallOwnerMap.get(wfId);
      return pid && personById.has(pid) ? pid : HOUSEHOLD_INCOME_KEY;
    }
    return HOUSEHOLD_INCOME_KEY;
  };

  const totalsByKey = new Map<string, number>();
  const addToBucket = (bucket: Record<string, number>, key: string, value: number) => {
    if (value <= 0) return;
    bucket[key] = (bucket[key] ?? 0) + value;
    totalsByKey.set(key, (totalsByKey.get(key) ?? 0) + value);
  };

  const employmentItems = incomeWorksheet?.employmentItems ?? [];
  const hasEmploymentRows = !sources.incomeOverridden && employmentItems.length > 0;
  const fallbackGrowthRate = effectiveAssumptions.incomeGrowthRatePct / 100;

  const perRowBuckets = rows.map((row) => {
    const bucket: Record<string, number> = {};
    const override = yearOverrides[row.year];
    const hasIncomeOverride = Boolean(
      override && typeof override.annualIncome === 'number' && Number.isFinite(override.annualIncome)
    );
    const divisor = isReal ? row.inflationFactor : 1;

    if (hasIncomeOverride) {
      const baseVal = (Math.max(0, override!.annualIncome!) * row.inflationFactor) / divisor;
      addToBucket(bucket, HOUSEHOLD_INCOME_KEY, baseVal);
    } else if (hasEmploymentRows) {
      for (let i = 0; i < employmentItems.length; i += 1) {
        const item = employmentItems[i];
        if (item.startYear != null && row.year < item.startYear) continue;
        if (item.endYear != null && row.year > item.endYear) continue;
        const growthPct = Number.isFinite(item.annualGrowthPct) ? item.annualGrowthPct : 0;
        const indexed = item.inflationIndexed !== false;
        const nominalVal =
          Math.max(0, item.annualAmount) *
          Math.pow(1 + growthPct / 100, row.yearIndex) *
          (indexed ? row.inflationFactor : 1);
        const key =
          item.personId && personById.has(item.personId)
            ? item.personId
            : HOUSEHOLD_INCOME_KEY;
        addToBucket(bucket, key, nominalVal / divisor);
      }
    } else if (!row.isRetired) {
      const nominalVal =
        Math.max(0, effectiveAssumptions.annualIncome) *
        Math.pow(1 + fallbackGrowthRate, row.yearIndex);
      addToBucket(bucket, HOUSEHOLD_INCOME_KEY, nominalVal / divisor);
    }

    for (let i = 0; i < effectiveLifeEvents.length; i += 1) {
      const ev = effectiveLifeEvents[i];
      if (ev.type !== 'income') continue;
      if (row.age < ev.startAge) continue;
      if (ev.endAge !== null && row.age > ev.endAge) continue;
      const nominalVal = ev.inflationIndexed ? ev.amount * row.inflationFactor : ev.amount;
      const ownerKey = getOwnerKeyFromLifeEvent(ev.id);
      addToBucket(bucket, ownerKey, Math.max(0, nominalVal) / divisor);
    }

    return bucket;
  });

  const series: IncomePersonSeries[] = [];
  for (const p of orderedPeople) {
    if ((totalsByKey.get(p.id) ?? 0) > 0) {
      series.push(personMeta.get(p.id)!);
    }
  }
  if ((totalsByKey.get(HOUSEHOLD_INCOME_KEY) ?? 0) > 0) {
    series.push({
      key: HOUSEHOLD_INCOME_KEY,
      label: series.length === 0 ? sources.primaryName || 'Income' : 'Household / Other',
      color: series.length === 0 ? PERSON_INCOME_COLORS[0] : HOUSEHOLD_INCOME_COLOR,
    });
  }

  return { series, rows: perRowBuckets };
}

