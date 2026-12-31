import type {
  FireAssumptions,
  FireDocument,
  FireLifeEvent,
  FireTaxBaseMode,
  FireYearOverride,
} from "../types/fire";
import { getPersonColor } from "./fireDefaults";
import {
  getPeriodicItemLastYear,
  periodicItemOccursInYear,
  resolvePeriodicIsRecurring,
  summarizeExpenseWorksheet,
} from "./fireExpenseWorksheet";
import {
  buildPensionLifeEventsFromWorksheet,
  buildWindfallLifeEventsFromWorksheet,
  calculateAgeFromBirthYear,
  summarizeIncomeWorksheet,
} from "./fireIncomeWorksheet";
import { computeAnnualTax, computeRetirementNeedToday } from "./fireTax";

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

export type ProjectionInputSources = ResolvedProjectionInputs["sources"];

function resolveIncomeOverridesAndStreams(
  assumptions: FireAssumptions,
  incomeWorksheet: FireDocument["incomeWorksheet"],
  incomeSummary: ReturnType<typeof summarizeIncomeWorksheet> | null,
) {
  const hasEmploymentRows = Boolean(
    incomeWorksheet && incomeWorksheet.employmentItems.length > 0,
  );
  const rawOverride = assumptions.annualIncomeOverride;
  const incomeOverrideValue =
    typeof rawOverride === "number" && Number.isFinite(rawOverride)
      ? rawOverride
      : null;
  const incomeOverridden = incomeOverrideValue !== null;
  const normalAnnualIncome =
    hasEmploymentRows && incomeSummary
      ? incomeSummary.activeEmploymentTotal
      : assumptions.annualIncome;
  const employmentStreams: EmploymentStreamInput[] =
    hasEmploymentRows && !incomeOverridden && incomeWorksheet
      ? incomeWorksheet.employmentItems.map((item) => ({
          annualAmount: Math.max(0, item.annualAmount),
          annualGrowthPct: Number.isFinite(item.annualGrowthPct)
            ? item.annualGrowthPct
            : 0,
          inflationIndexed: item.inflationIndexed !== false,
          startYear: item.startYear ?? null,
          endYear: item.endYear ?? null,
          continueInRetirement: item.continueInRetirement === true,
        }))
      : [];

  return {
    hasEmploymentRows,
    incomeOverridden,
    normalAnnualIncome,
    employmentStreams,
    effectiveIncome:
      incomeOverrideValue !== null
        ? Math.max(0, incomeOverrideValue)
        : normalAnnualIncome,
    effectiveIncomeGrowthPct:
      hasEmploymentRows && !incomeOverridden && incomeSummary
        ? incomeSummary.weightedEmploymentGrowthPct
        : assumptions.incomeGrowthRatePct,
  };
}

function resolveProjectionReturnRates(
  assumptions: FireAssumptions,
  incomeWorksheet: FireDocument["incomeWorksheet"],
) {
  const growthFromInvestment = Boolean(
    incomeWorksheet && Number.isFinite(incomeWorksheet.portfolioGrowthPct),
  );
  const effectivePreReturnPct =
    growthFromInvestment && incomeWorksheet
      ? incomeWorksheet.portfolioGrowthPct
      : assumptions.preRetirementReturnPct;
  const defaultMatched = growthFromInvestment
    ? Boolean(incomeWorksheet?.applyGrowthToPostRetirement)
    : Math.abs(
        assumptions.postRetirementReturnPct -
          assumptions.preRetirementReturnPct,
      ) < 0.001;
  const isPostReturnMatched =
    assumptions.matchPreRetirementReturn ?? defaultMatched;
  const worksheetPostReturn =
    growthFromInvestment && incomeWorksheet?.applyGrowthToPostRetirement
      ? incomeWorksheet.portfolioGrowthPct
      : assumptions.postRetirementReturnPct;
  return {
    growthFromInvestment,
    effectivePreReturnPct,
    effectivePostReturnPct: isPostReturnMatched
      ? effectivePreReturnPct
      : worksheetPostReturn,
  };
}

function toPeriodicExpenseInput(
  item: NonNullable<FireDocument["expenseWorksheet"]>["periodicItems"][number],
  baseYear: number,
): PeriodicExpenseInput {
  return {
    id: item.id,
    name: item.name,
    estimatedCost: Math.max(0, item.estimatedCost || 0),
    isRecurring: item.isRecurring,
    frequencyYears: Math.max(1, Math.round(item.frequencyYears || 1)),
    startingYear: Math.round(item.startingYear || baseYear),
    occurrences:
      typeof item.occurrences === "number" &&
      Number.isFinite(item.occurrences) &&
      item.occurrences >= 1
        ? Math.round(item.occurrences)
        : null,
    endYear:
      typeof item.endYear === "number" && Number.isFinite(item.endYear)
        ? Math.round(item.endYear)
        : null,
  };
}

function resolveExpenseOverridesAndConfig(
  assumptions: FireAssumptions,
  expenseWorksheet: FireDocument["expenseWorksheet"],
  expenseSummary: ReturnType<typeof summarizeExpenseWorksheet>,
  baseYear: number,
) {
  const hasExpenseRows = Boolean(
    expenseWorksheet &&
      (expenseWorksheet.annualItems.length > 0 ||
        expenseWorksheet.periodicItems.length > 0),
  );
  const rawOverride = assumptions.annualExpensesOverride;
  const expensesOverrideValue =
    typeof rawOverride === "number" && Number.isFinite(rawOverride)
      ? rawOverride
      : null;
  const expensesOverridden = expensesOverrideValue !== null;
  const normalAnnualExpenses = hasExpenseRows
    ? expenseSummary.combinedAnnualExpenses
    : assumptions.annualExpenses;
  const effectiveExpenses =
    expensesOverrideValue !== null
      ? Math.max(0, expensesOverrideValue)
      : normalAnnualExpenses;
  const expenseConfig: ExpenseScheduleInput | null =
    hasExpenseRows && !expensesOverridden && expenseWorksheet
      ? {
          annualRecurringBaseline: expenseSummary.annualRecurringProjectedTotal,
          periodicItems: expenseWorksheet.periodicItems.map((item) =>
            toPeriodicExpenseInput(item, baseYear),
          ),
        }
      : null;
  return {
    hasExpenseRows,
    expensesOverridden,
    normalAnnualExpenses,
    effectiveExpenses,
    expenseConfig,
  };
}

function formatHouseholdSummaryLabel(
  people: NonNullable<FireDocument["incomeWorksheet"]>["people"],
  baseYear: number,
): string {
  return people
    .map((p) => {
      const age = calculateAgeFromBirthYear(p.birthYear, baseYear);
      const shortName =
        p.name.trim() || (p.role === "primary" ? "Primary" : p.role);
      return `${shortName} (${age})`;
    })
    .join(", ");
}

function resolveEffectiveLifeEventsList(
  incomeWorksheet: FireDocument["incomeWorksheet"],
  effectiveAge: number,
  baseYear: number,
): FireLifeEvent[] {
  if (!incomeWorksheet) return [];
  return [
    ...buildPensionLifeEventsFromWorksheet(
      incomeWorksheet,
      effectiveAge,
      baseYear,
    ),
    ...buildWindfallLifeEventsFromWorksheet(
      incomeWorksheet,
      effectiveAge,
      baseYear,
    ),
  ];
}

function buildResolvedProjectionSources(params: {
  ageFromPeople: boolean;
  incomeSummary: ReturnType<typeof summarizeIncomeWorksheet> | null;
  incomeWorksheet: FireDocument["incomeWorksheet"];
  expenseSummary: ReturnType<typeof summarizeExpenseWorksheet>;
  incomeResolved: ReturnType<typeof resolveIncomeOverridesAndStreams>;
  returnResolved: ReturnType<typeof resolveProjectionReturnRates>;
  expenseResolved: ReturnType<typeof resolveExpenseOverridesAndConfig>;
  baseYear: number;
}): ResolvedProjectionInputs["sources"] {
  const {
    ageFromPeople,
    incomeSummary,
    incomeWorksheet,
    expenseSummary,
    incomeResolved,
    returnResolved,
    expenseResolved,
    baseYear,
  } = params;
  const spousePerson = incomeSummary?.spousePerson;
  const pensionsFromWorksheet = Boolean(
    incomeWorksheet &&
      (incomeWorksheet.pensions.length > 0 ||
        (incomeWorksheet.customPensions?.length ?? 0) > 0),
  );

  return {
    ageFromPeople,
    incomeFromEmployment:
      incomeResolved.hasEmploymentRows && !incomeResolved.incomeOverridden,
    hasEmploymentWorksheet: incomeResolved.hasEmploymentRows,
    incomeOverridden: incomeResolved.incomeOverridden,
    normalAnnualIncome: incomeResolved.normalAnnualIncome,
    pensionsFromWorksheet,
    growthFromInvestment: returnResolved.growthFromInvestment,
    expensesFromWorksheet:
      expenseResolved.hasExpenseRows && !expenseResolved.expensesOverridden,
    hasExpenseWorksheet: expenseResolved.hasExpenseRows,
    expensesOverridden: expenseResolved.expensesOverridden,
    normalAnnualExpenses: expenseResolved.normalAnnualExpenses,
    expenseRecurringTotal: expenseSummary.annualRecurringProjectedTotal,
    expensePeriodicAmortizedTotal: expenseSummary.periodicAnnualAmortizedTotal,
    activeExpenseAnnualCount: expenseSummary.activeAnnualCount,
    activeExpensePeriodicCount: expenseSummary.activePeriodicCount,
    activeEmploymentCount: incomeSummary?.activeEmploymentCount ?? 0,
    pensionTotal: incomeSummary?.combinedPensionTotal ?? 0,
    householdSummaryLabel: formatHouseholdSummaryLabel(
      incomeWorksheet?.people ?? [],
      baseYear,
    ),
    primaryName:
      incomeSummary?.primaryPerson?.name?.trim() || "Primary Planner",
    spouseName: spousePerson
      ? spousePerson.name.trim() || "Spouse / Partner"
      : null,
    spouseBirthYear: spousePerson ? Math.round(spousePerson.birthYear) : null,
  };
}

export function resolveProjectionInputs(
  fireDoc: FireDocument,
  baseYear = new Date().getFullYear(),
): ResolvedProjectionInputs {
  const { assumptions, incomeWorksheet, expenseWorksheet } = fireDoc;
  const incomeSummary = incomeWorksheet
    ? summarizeIncomeWorksheet(incomeWorksheet, baseYear)
    : null;

  const ageFromPeople = Boolean(incomeSummary && incomeSummary.primaryAge >= 1);
  const effectiveAge =
    ageFromPeople && incomeSummary
      ? incomeSummary.primaryAge
      : assumptions.currentAge;
  const lifespanYears = Math.max(
    1,
    Math.round(assumptions.lifeExpectancyAge) - Math.round(effectiveAge) + 1,
  );
  const expenseSummary = summarizeExpenseWorksheet(expenseWorksheet, {
    currentYear: baseYear,
    lifespanYears,
  });

  const incomeResolved = resolveIncomeOverridesAndStreams(
    assumptions,
    incomeWorksheet,
    incomeSummary,
  );
  const returnResolved = resolveProjectionReturnRates(
    assumptions,
    incomeWorksheet,
  );
  const expenseResolved = resolveExpenseOverridesAndConfig(
    assumptions,
    expenseWorksheet,
    expenseSummary,
    baseYear,
  );
  const explicitRetirementAge = Math.max(
    effectiveAge,
    Math.round(assumptions.targetRetirementAge),
  );

  return {
    effectiveAssumptions: {
      ...assumptions,
      currentAge: effectiveAge,
      targetRetirementAge: explicitRetirementAge,
      lifeExpectancyAge: Math.max(
        explicitRetirementAge,
        assumptions.lifeExpectancyAge,
      ),
      annualIncome: incomeResolved.effectiveIncome,
      incomeGrowthRatePct: incomeResolved.effectiveIncomeGrowthPct,
      preRetirementReturnPct: returnResolved.effectivePreReturnPct,
      postRetirementReturnPct: returnResolved.effectivePostReturnPct,
      annualExpenses: expenseResolved.effectiveExpenses,
    },
    effectiveLifeEvents: resolveEffectiveLifeEventsList(
      incomeWorksheet,
      effectiveAge,
      baseYear,
    ),
    employmentStreams: incomeResolved.employmentStreams,
    expenseConfig: expenseResolved.expenseConfig,
    sources: buildResolvedProjectionSources({
      ageFromPeople,
      incomeSummary,
      incomeWorksheet,
      expenseSummary,
      incomeResolved,
      returnResolved,
      expenseResolved,
      baseYear,
    }),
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

function isStreamActiveInYear(
  stream: EmploymentStreamInput,
  year: number,
  isRetired: boolean,
): boolean {
  if (stream.startYear != null && year < stream.startYear) return false;
  if (stream.endYear != null && year > stream.endYear) return false;
  return !(isRetired && !stream.continueInRetirement);
}

function computeBaseIncomeNominalForYear(
  employmentStreams: EmploymentStreamInput[] | undefined,
  assumptions: FireAssumptions,
  incomeGrowth: number,
  year: number,
  yearIndex: number,
  isRetired: boolean,
  inflationFactor: number,
): number {
  if (!employmentStreams || employmentStreams.length === 0) {
    return isRetired
      ? 0
      : assumptions.annualIncome * (1 + incomeGrowth) ** yearIndex;
  }
  let baseIncomeNominal = 0;
  for (const stream of employmentStreams) {
    if (!isStreamActiveInYear(stream, year, isRetired)) continue;
    const indexed = stream.inflationIndexed !== false;
    baseIncomeNominal +=
      stream.annualAmount *
      (1 + stream.annualGrowthPct / 100) ** yearIndex *
      (indexed ? inflationFactor : 1);
  }
  return baseIncomeNominal;
}

function computeBaseExpensesNominalForYear(
  expenseConfig: ExpenseScheduleInput | null | undefined,
  assumptions: FireAssumptions,
  year: number,
  isRetired: boolean,
  retirementExpenseRatio: number,
  inflationFactor: number,
): number {
  const ratio = isRetired ? retirementExpenseRatio : 1;
  if (!expenseConfig) {
    return assumptions.annualExpenses * ratio * inflationFactor;
  }
  const recurringNominal =
    expenseConfig.annualRecurringBaseline * ratio * inflationFactor;
  let periodicNominal = 0;
  for (const item of expenseConfig.periodicItems) {
    if (periodicItemOccursInYear(item, year)) {
      periodicNominal += item.estimatedCost * inflationFactor;
    }
  }
  return recurringNominal + periodicNominal;
}

function applyYearOverrideToCashflow(
  override: FireYearOverride | undefined,
  inflationFactor: number,
  baseIncomeNominal: number,
  baseExpensesNominal: number,
): { baseIncomeNominal: number; baseExpensesNominal: number } {
  if (!override) return { baseIncomeNominal, baseExpensesNominal };
  const nextIncome =
    typeof override.annualIncome === "number" &&
    Number.isFinite(override.annualIncome)
      ? Math.max(0, override.annualIncome) * inflationFactor
      : baseIncomeNominal;
  const nextExpenses =
    typeof override.annualExpenses === "number" &&
    Number.isFinite(override.annualExpenses)
      ? Math.max(0, override.annualExpenses) * inflationFactor
      : baseExpensesNominal;
  return { baseIncomeNominal: nextIncome, baseExpensesNominal: nextExpenses };
}

function accumulateLifeEventsNominalForAge(
  lifeEvents: FireLifeEvent[],
  age: number,
  inflationFactor: number,
) {
  const sums: Record<FireLifeEvent["type"], number> = {
    income: 0,
    expense: 0,
    contribution: 0,
    withdrawal: 0,
  };

  for (const ev of lifeEvents) {
    if (age < ev.startAge || (ev.endAge !== null && age > ev.endAge)) continue;
    const amt = ev.inflationIndexed ? ev.amount * inflationFactor : ev.amount;
    sums[ev.type] += amt;
  }

  return {
    eventIncomeNominal: sums.income,
    eventExpenseNominal: sums.expense,
    directContributionNominal: sums.contribution,
    directWithdrawalNominal: sums.withdrawal,
  };
}

function computePortfolioGrowthStep(
  startingPortfolioNominal: number,
  netPortfolioFlowNominal: number,
  rate: number,
) {
  if (startingPortfolioNominal <= 0 && netPortfolioFlowNominal <= 0) {
    return {
      growthNominal: 0,
      endingPortfolioNominal: 0,
      shortfallNominal: Math.abs(netPortfolioFlowNominal),
    };
  }
  const effectiveBase = Math.max(
    0,
    startingPortfolioNominal + netPortfolioFlowNominal * 0.5,
  );
  const growthNominal = effectiveBase * rate;
  const rawEnd =
    startingPortfolioNominal + netPortfolioFlowNominal + growthNominal;
  if (rawEnd < 0) {
    return {
      growthNominal,
      endingPortfolioNominal: 0,
      shortfallNominal: Math.abs(rawEnd),
    };
  }
  return {
    growthNominal,
    endingPortfolioNominal: rawEnd,
    shortfallNominal: 0,
  };
}

function computeFiProgressPct(
  endingPortfolioNominal: number,
  fiTargetNominal: number,
): number {
  if (fiTargetNominal > 0) {
    return (endingPortfolioNominal / fiTargetNominal) * 100;
  }
  return endingPortfolioNominal > 0 ? 100 : 0;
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
  expenseConfig?: ExpenseScheduleInput | null,
): FireProjectionRow[] {
  const currentAge = Math.max(1, Math.round(assumptions.currentAge));
  const lifeExpectancyAge = Math.max(
    currentAge,
    Math.round(assumptions.lifeExpectancyAge),
  );
  const retirementAge = Math.max(
    currentAge,
    Math.round(assumptions.targetRetirementAge),
  );

  const inflationRate =
    Math.max(
      -2,
      assumptions.inflationRatePct + (scenario.inflationDeltaPct ?? 0),
    ) / 100;
  const preReturn =
    Math.max(
      -10,
      assumptions.preRetirementReturnPct + (scenario.returnDeltaPct ?? 0),
    ) / 100;
  const postReturnBasePct = assumptions.matchPreRetirementReturn
    ? assumptions.preRetirementReturnPct
    : assumptions.postRetirementReturnPct;
  const postReturn =
    Math.max(-10, postReturnBasePct + (scenario.returnDeltaPct ?? 0)) / 100;
  const incomeGrowth = assumptions.incomeGrowthRatePct / 100;
  const swr = Math.max(0.5, assumptions.safeWithdrawalRatePct) / 100;
  const retirementExpenseRatio =
    Math.max(0, assumptions.retirementExpenseRatioPct) / 100;
  const fiTargetReal =
    computeRetirementNeedToday(assumptions).totalNeedToday / swr;

  const rows: FireProjectionRow[] = [];
  let balance = Math.max(0, startingPortfolio);

  for (let age = currentAge; age <= lifeExpectancyAge; age += 1) {
    const yearIndex = age - currentAge;
    const year = baseYear + yearIndex;
    const inflationFactor = (1 + inflationRate) ** yearIndex;
    const isRetired = age >= retirementAge;
    const override = yearOverrides[year];

    const overriddenBase = applyYearOverrideToCashflow(
      override,
      inflationFactor,
      computeBaseIncomeNominalForYear(
        employmentStreams,
        assumptions,
        incomeGrowth,
        year,
        yearIndex,
        isRetired,
        inflationFactor,
      ),
      computeBaseExpensesNominalForYear(
        expenseConfig,
        assumptions,
        year,
        isRetired,
        retirementExpenseRatio,
        inflationFactor,
      ),
    );
    const events = accumulateLifeEventsNominalForAge(
      lifeEvents,
      age,
      inflationFactor,
    );

    const totalIncomeNominal = Math.max(
      0,
      overriddenBase.baseIncomeNominal + events.eventIncomeNominal,
    );
    const preTaxExpensesNominal = Math.max(
      0,
      overriddenBase.baseExpensesNominal + events.eventExpenseNominal,
    );
    const taxCalc = computeAnnualTax(
      assumptions,
      totalIncomeNominal,
      preTaxExpensesNominal,
      inflationFactor,
    );
    const totalExpensesNominal = preTaxExpensesNominal + taxCalc.taxNominal;
    const netPortfolioFlowNominal =
      totalIncomeNominal -
      totalExpensesNominal +
      events.directContributionNominal -
      events.directWithdrawalNominal;

    const step = computePortfolioGrowthStep(
      balance,
      netPortfolioFlowNominal,
      isRetired ? postReturn : preReturn,
    );
    const fiTargetNominal = fiTargetReal * inflationFactor;

    rows.push({
      year,
      age,
      spouseAge:
        spouseBirthYear != null ? Math.max(0, year - spouseBirthYear) : null,
      yearIndex,
      isRetired,
      inflationFactor,
      hasOverride: Boolean(
        override &&
          (override.annualIncome !== undefined ||
            override.annualExpenses !== undefined),
      ),
      overrideNote: override?.note,
      startingPortfolioNominal: balance,
      incomeNominal: totalIncomeNominal,
      expensesNominal: totalExpensesNominal,
      netCashflowNominal: netPortfolioFlowNominal,
      investmentGrowthNominal: step.growthNominal,
      endingPortfolioNominal: step.endingPortfolioNominal,
      shortfallNominal: step.shortfallNominal,
      fiTargetNominal,
      startingPortfolioReal: balance / inflationFactor,
      incomeReal: totalIncomeNominal / inflationFactor,
      expensesReal: totalExpensesNominal / inflationFactor,
      netCashflowReal: netPortfolioFlowNominal / inflationFactor,
      investmentGrowthReal: step.growthNominal / inflationFactor,
      endingPortfolioReal: step.endingPortfolioNominal / inflationFactor,
      shortfallReal: step.shortfallNominal / inflationFactor,
      fiTargetReal,
      fiProgressPct: computeFiProgressPct(
        step.endingPortfolioNominal,
        fiTargetNominal,
      ),
      withdrawalPct:
        balance > 0 ? (totalExpensesNominal / balance) * 100 : null,
      reachedFi:
        step.endingPortfolioNominal >= fiTargetNominal && fiTargetNominal > 0,
    });

    balance = step.endingPortfolioNominal;
  }

  return rows;
}

function computeCoastFireTargetToday(
  assumptions: FireAssumptions,
  fiTargetToday: number,
): number {
  const yearsToRetirement = Math.max(
    0,
    assumptions.targetRetirementAge - assumptions.currentAge,
  );
  const realPreReturn =
    (1 + assumptions.preRetirementReturnPct / 100) /
      (1 + assumptions.inflationRatePct / 100) -
    1;
  if (yearsToRetirement === 0 || realPreReturn <= -0.99) {
    return fiTargetToday;
  }
  return fiTargetToday / (1 + realPreReturn) ** yearsToRetirement;
}

export function computeFireProjection(
  assumptions: FireAssumptions,
  startingPortfolio: number,
  lifeEvents: FireLifeEvent[],
  yearOverrides: Record<number, FireYearOverride>,
  baseYear = new Date().getFullYear(),
  employmentStreams?: EmploymentStreamInput[],
  spouseBirthYear?: number | null,
  expenseConfig?: ExpenseScheduleInput | null,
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
    expenseConfig,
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
    expenseConfig,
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
    expenseConfig,
  );

  const swr = Math.max(0.5, assumptions.safeWithdrawalRatePct) / 100;
  const fiTargetToday =
    computeRetirementNeedToday(assumptions).totalNeedToday / swr;
  const coastFireTargetToday = computeCoastFireTargetToday(
    assumptions,
    fiTargetToday,
  );

  const alreadyAtFi = startingPortfolio >= fiTargetToday && fiTargetToday > 0;
  const fiRow = rows.find((r) => r.reachedFi);
  const retirementRow =
    rows.find((r) => r.age >= assumptions.targetRetirementAge) ??
    rows[rows.length - 1];
  const lastRow = rows[rows.length - 1];
  const depletedRow = rows.find(
    (r) =>
      r.shortfallNominal > 0 || (r.isRetired && r.endingPortfolioNominal <= 0),
  );
  const firstRow = rows[0];
  const currentSavingsRatePct =
    firstRow && firstRow.incomeNominal > 0
      ? ((firstRow.incomeNominal - firstRow.expensesNominal) /
          firstRow.incomeNominal) *
        100
      : null;

  return {
    rows,
    conservativeEndingReal: conservativeRows.map((r) => r.endingPortfolioReal),
    optimisticEndingReal: optimisticRows.map((r) => r.endingPortfolioReal),
    conservativeEndingNominal: conservativeRows.map(
      (r) => r.endingPortfolioNominal,
    ),
    optimisticEndingNominal: optimisticRows.map(
      (r) => r.endingPortfolioNominal,
    ),
    startingPortfolio,
    fiTargetToday,
    coastFireTargetToday,
    isCoastFireReached:
      startingPortfolio >= coastFireTargetToday && fiTargetToday > 0,
    projectedFiAge: alreadyAtFi ? assumptions.currentAge : (fiRow?.age ?? null),
    projectedFiYear: alreadyAtFi ? baseYear : (fiRow?.year ?? null),
    portfolioAtRetirementReal:
      retirementRow?.endingPortfolioReal ?? startingPortfolio,
    portfolioAtRetirementNominal:
      retirementRow?.endingPortfolioNominal ?? startingPortfolio,
    endingPortfolioAtHorizonReal:
      lastRow?.endingPortfolioReal ?? startingPortfolio,
    endingPortfolioAtHorizonNominal:
      lastRow?.endingPortfolioNominal ?? startingPortfolio,
    depletionAge: depletedRow?.age ?? null,
    currentSavingsRatePct,
  };
}

export type ProjectionBreakdownCategory =
  | "override"
  | "employment"
  | "baseline"
  | "pension"
  | "life_event"
  | "expense_annual"
  | "expense_periodic"
  | "tax";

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
    sourceKind: "override" | "employment_worksheet" | "assumptions";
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
    sourceKind: "override" | "expense_worksheet" | "assumptions";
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

function buildEmploymentInactiveNote(
  item: NonNullable<FireDocument["incomeWorksheet"]>["employmentItems"][number],
  year: number,
  isRetired: boolean,
  targetRetirementAge: number,
): { formulaText: string; statusNote: string } | null {
  if (item.startYear != null && year < item.startYear) {
    return {
      formulaText: `Starts in ${item.startYear}`,
      statusNote: `Starts ${item.startYear}`,
    };
  }
  if (item.endYear != null && year > item.endYear) {
    return {
      formulaText: `Ended after ${item.endYear}`,
      statusNote: `Ended ${item.endYear}`,
    };
  }
  if (isRetired && !item.continueInRetirement) {
    return {
      formulaText: `Stopped at retirement age ${targetRetirementAge}`,
      statusNote: `Retired (${targetRetirementAge})`,
    };
  }
  return null;
}

function buildEmploymentBreakdownEntry(
  item: NonNullable<FireDocument["incomeWorksheet"]>["employmentItems"][number],
  earner: string,
  yearIndex: number,
  inflationFactor: number,
): ProjectionBreakdownLine {
  const amt = Math.max(0, item.annualAmount);
  const growthPct = Number.isFinite(item.annualGrowthPct)
    ? item.annualGrowthPct
    : 0;
  const nominalVal = amt * (1 + growthPct / 100) ** yearIndex;
  const rangeParts = [
    item.startYear != null ? `Starts ${item.startYear}` : null,
    item.endYear != null ? `Ends ${item.endYear}` : null,
    item.continueInRetirement ? "Continues in retirement" : null,
  ].filter(Boolean);
  const rangeSuffix =
    rangeParts.length > 0 ? ` · ${rangeParts.join(" · ")}` : "";

  return {
    id: item.id,
    label: item.label,
    sourceLabel: `Employment · ${earner}${rangeSuffix}`,
    category: "employment",
    baseAmount: amt,
    nominalAmount: nominalVal,
    realAmount: nominalVal / inflationFactor,
    formulaText:
      yearIndex === 0
        ? "Base year (yr 0)"
        : `(1 + ${growthPct.toFixed(1)}%)^${yearIndex}`,
  };
}

function appendEmploymentBreakdownLines(
  items: NonNullable<FireDocument["incomeWorksheet"]>["employmentItems"],
  peopleById: Map<string, { name: string }>,
  year: number,
  yearIndex: number,
  isRetired: boolean,
  inflationFactor: number,
  targetRetirementAge: number,
  baseLines: ProjectionBreakdownLine[],
  inactiveLines: ProjectionBreakdownLine[],
): void {
  for (const item of items) {
    const earner = item.personId
      ? peopleById.get(item.personId)?.name || "Earner"
      : "Household";
    const inactive = buildEmploymentInactiveNote(
      item,
      year,
      isRetired,
      targetRetirementAge,
    );
    if (inactive) {
      inactiveLines.push({
        id: item.id,
        label: item.label,
        sourceLabel: `Employment · ${earner}`,
        category: "employment",
        baseAmount: Math.max(0, item.annualAmount),
        nominalAmount: 0,
        realAmount: 0,
        formulaText: inactive.formulaText,
        statusNote: inactive.statusNote,
      });
      continue;
    }
    baseLines.push(
      buildEmploymentBreakdownEntry(item, earner, yearIndex, inflationFactor),
    );
  }
}

function appendBaselineIncomeBreakdownLine(
  effectiveAssumptions: FireAssumptions,
  incomeOverridden: boolean,
  yearIndex: number,
  isRetired: boolean,
  inflationFactor: number,
  baseLines: ProjectionBreakdownLine[],
  inactiveLines: ProjectionBreakdownLine[],
): void {
  const amt = Math.max(0, effectiveAssumptions.annualIncome);
  const growthPct = effectiveAssumptions.incomeGrowthRatePct;
  if (isRetired) {
    inactiveLines.push({
      id: "inc_baseline_retired",
      label: "Baseline Annual Income",
      sourceLabel: "Assumptions",
      category: "baseline",
      baseAmount: amt,
      nominalAmount: 0,
      realAmount: 0,
      formulaText: `Stopped at retirement age ${effectiveAssumptions.targetRetirementAge}`,
      statusNote: "Retired",
    });
    return;
  }
  const nominalVal = amt * (1 + growthPct / 100) ** yearIndex;
  baseLines.push({
    id: "inc_baseline",
    label: incomeOverridden
      ? "Annual Income Override"
      : "Baseline Annual Income",
    sourceLabel: incomeOverridden ? "Override" : "Assumptions",
    category: incomeOverridden ? "override" : "baseline",
    baseAmount: amt,
    nominalAmount: nominalVal,
    realAmount: nominalVal / inflationFactor,
    formulaText:
      yearIndex === 0
        ? "Base year (yr 0)"
        : `(1 + ${growthPct.toFixed(1)}%)^${yearIndex}`,
  });
}

function buildInactiveIncomeEventLine(
  ev: FireLifeEvent,
  age: number,
  currentAge: number,
  baseYear: number,
  sourceLabel: string,
  category: ProjectionBreakdownCategory,
): ProjectionBreakdownLine {
  const startCalendarYear = baseYear + (ev.startAge - currentAge);
  const beforeStart = age < ev.startAge;
  return {
    id: ev.id,
    label: ev.name,
    sourceLabel,
    category,
    baseAmount: ev.amount,
    nominalAmount: 0,
    realAmount: 0,
    formulaText: beforeStart
      ? `Starts at primary age ${ev.startAge} (${startCalendarYear})`
      : `Ended at age ${ev.endAge}`,
    statusNote: beforeStart
      ? `Starts age ${ev.startAge}`
      : `Ended age ${ev.endAge}`,
  };
}

function buildActiveIncomeEventLine(
  ev: FireLifeEvent,
  yearIndex: number,
  inflationFactor: number,
  sourceLabel: string,
  category: ProjectionBreakdownCategory,
): ProjectionBreakdownLine {
  const nominalVal = ev.inflationIndexed
    ? ev.amount * inflationFactor
    : ev.amount;
  const indexedFormula =
    yearIndex === 0
      ? "Today’s $ (inflation-indexed)"
      : `Today’s $ × ${inflationFactor.toFixed(3)}× inflation`;
  return {
    id: ev.id,
    label: ev.name,
    sourceLabel,
    category,
    baseAmount: ev.amount,
    nominalAmount: nominalVal,
    realAmount: nominalVal / inflationFactor,
    formulaText: ev.inflationIndexed
      ? indexedFormula
      : "Fixed nominal (not inflation-indexed)",
  };
}

function appendIncomeEventBreakdownLines(
  effectiveLifeEvents: FireLifeEvent[],
  age: number,
  yearIndex: number,
  inflationFactor: number,
  currentAge: number,
  baseYear: number,
  eventLines: ProjectionBreakdownLine[],
  inactiveLines: ProjectionBreakdownLine[],
): void {
  for (const ev of effectiveLifeEvents) {
    if (ev.type !== "income") continue;
    const isPension = ev.id.startsWith("evt_pension_");
    const sourceLabel = isPension
      ? "Income Worksheet · Pensions"
      : "Life Event";
    const category = isPension ? "pension" : "life_event";
    const isActive =
      age >= ev.startAge && (ev.endAge === null || age <= ev.endAge);

    if (!isActive) {
      inactiveLines.push(
        buildInactiveIncomeEventLine(
          ev,
          age,
          currentAge,
          baseYear,
          sourceLabel,
          category,
        ),
      );
      continue;
    }

    eventLines.push(
      buildActiveIncomeEventLine(
        ev,
        yearIndex,
        inflationFactor,
        sourceLabel,
        category,
      ),
    );
  }
}

function buildIncomeBreakdownSection(params: {
  override: FireYearOverride | undefined;
  year: number;
  age: number;
  yearIndex: number;
  isRetired: boolean;
  inflationFactor: number;
  baseYear: number;
  resolved: ResolvedProjectionInputs;
  incomeWorksheet: FireDocument["incomeWorksheet"];
  peopleById: Map<string, { name: string }>;
}): ProjectionYearBreakdown["income"] {
  const {
    override,
    year,
    age,
    yearIndex,
    isRetired,
    inflationFactor,
    baseYear,
    resolved,
    incomeWorksheet,
    peopleById,
  } = params;
  const { effectiveAssumptions, effectiveLifeEvents, sources } = resolved;
  const overrideVal =
    override &&
    typeof override.annualIncome === "number" &&
    Number.isFinite(override.annualIncome)
      ? override.annualIncome
      : null;
  const hasOverride = overrideVal !== null;

  const baseLines: ProjectionBreakdownLine[] = [];
  const eventLines: ProjectionBreakdownLine[] = [];
  const inactiveLines: ProjectionBreakdownLine[] = [];

  if (overrideVal !== null) {
    const todayVal = Math.max(0, overrideVal);
    baseLines.push({
      id: `inc_override_${year}`,
      label: override?.note?.trim()
        ? `Year Override (${override.note.trim()})`
        : `Custom Year ${year} Income`,
      sourceLabel: "Year Override",
      category: "override",
      baseAmount: todayVal,
      nominalAmount: todayVal * inflationFactor,
      realAmount: todayVal,
      formulaText:
        yearIndex === 0
          ? "Custom income in today’s dollars"
          : `Custom today’s $ × ${inflationFactor.toFixed(3)}× inflation`,
    });
  } else if (sources.incomeFromEmployment && incomeWorksheet) {
    appendEmploymentBreakdownLines(
      incomeWorksheet.employmentItems,
      peopleById,
      year,
      yearIndex,
      isRetired,
      inflationFactor,
      effectiveAssumptions.targetRetirementAge,
      baseLines,
      inactiveLines,
    );
  } else {
    appendBaselineIncomeBreakdownLine(
      effectiveAssumptions,
      sources.incomeOverridden,
      yearIndex,
      isRetired,
      inflationFactor,
      baseLines,
      inactiveLines,
    );
  }

  appendIncomeEventBreakdownLines(
    effectiveLifeEvents,
    age,
    yearIndex,
    inflationFactor,
    effectiveAssumptions.currentAge,
    baseYear,
    eventLines,
    inactiveLines,
  );

  const baseTotalNominal = baseLines.reduce((s, l) => s + l.nominalAmount, 0);
  const baseTotalReal = baseLines.reduce((s, l) => s + l.realAmount, 0);
  const eventsTotalNominal = eventLines.reduce(
    (s, l) => s + l.nominalAmount,
    0,
  );
  const eventsTotalReal = eventLines.reduce((s, l) => s + l.realAmount, 0);

  return {
    hasOverride,
    sourceKind: hasOverride
      ? "override"
      : sources.incomeFromEmployment
        ? "employment_worksheet"
        : "assumptions",
    totalNominal: Math.max(0, baseTotalNominal + eventsTotalNominal),
    totalReal: Math.max(0, baseTotalReal + eventsTotalReal),
    baseTotalNominal,
    baseTotalReal,
    eventsTotalNominal,
    eventsTotalReal,
    baseLines,
    eventLines,
    inactiveLines,
  };
}

function formatExpenseFormulaParts(
  isRetired: boolean,
  appliedRatioPct: number,
  yearIndex: number,
  infExpr: string,
): string {
  const ratioPart =
    isRetired && appliedRatioPct !== 100 ? `${appliedRatioPct}% ratio` : "";
  const defaultPart = yearIndex === 0 ? "Base year baseline" : "Baseline";
  return [ratioPart || defaultPart, infExpr].filter(Boolean).join(" ");
}

function buildInactivePeriodicExpenseLine(
  item: NonNullable<FireDocument["expenseWorksheet"]>["periodicItems"][number],
  year: number,
  cost: number,
  isRecurring: boolean,
  freq: number,
  firstYear: number,
): ProjectionBreakdownLine {
  const lastYear = getPeriodicItemLastYear(item);
  const isCompleted = lastYear !== null && year > lastYear;
  const cycleNext =
    year < firstYear ? firstYear : year + (freq - ((year - firstYear) % freq));
  const nextYear = isRecurring ? cycleNext : firstYear;
  const endsSuffix = lastYear !== null ? ` until ${lastYear}` : "";
  const yrPlural = freq === 1 ? "" : "s";
  const roundedCost = Math.round(cost).toLocaleString();

  return {
    id: item.id,
    label: item.name,
    sourceLabel: isRecurring
      ? `Expense Worksheet · Every ${freq} yr${yrPlural}`
      : `Expense Worksheet · One-time (${firstYear})`,
    category: "expense_periodic",
    baseAmount: cost,
    nominalAmount: 0,
    realAmount: 0,
    formulaText: isRecurring
      ? `Occurs every ${freq} yr${yrPlural} from ${firstYear}${endsSuffix} ($${roundedCost} base)`
      : `One-time expense in ${firstYear} ($${roundedCost} base)`,
    statusNote: isCompleted ? `Ended ${lastYear}` : `Next: ${nextYear}`,
  };
}

function appendPeriodicExpenseBreakdownItem(
  item: NonNullable<FireDocument["expenseWorksheet"]>["periodicItems"][number],
  year: number,
  yearIndex: number,
  baseYear: number,
  inflationFactor: number,
  infExpr: string,
  baseLines: ProjectionBreakdownLine[],
  inactiveLines: ProjectionBreakdownLine[],
): void {
  const cost = Math.max(0, item.estimatedCost || 0);
  const isRecurring = resolvePeriodicIsRecurring(item);
  const freq = Math.max(1, Math.round(item.frequencyYears || 1));
  const firstYear = Math.round(item.startingYear || baseYear);

  if (!periodicItemOccursInYear(item, year)) {
    inactiveLines.push(
      buildInactivePeriodicExpenseLine(
        item,
        year,
        cost,
        isRecurring,
        freq,
        firstYear,
      ),
    );
    return;
  }

  baseLines.push({
    id: item.id,
    label: item.name,
    sourceLabel: isRecurring
      ? `Expense Worksheet · Scheduled (${freq} yr cycle)`
      : `Expense Worksheet · One-time (${firstYear})`,
    category: "expense_periodic",
    baseAmount: cost,
    nominalAmount: cost * inflationFactor,
    realAmount: cost,
    formulaText:
      yearIndex === 0
        ? `Scheduled in ${year}`
        : `Scheduled in ${year} ${infExpr}`,
  });
}

function appendWorksheetExpenseBreakdownLines(
  expenseWorksheet: NonNullable<FireDocument["expenseWorksheet"]>,
  year: number,
  yearIndex: number,
  baseYear: number,
  isRetired: boolean,
  appliedRatioPct: number,
  ratioFactor: number,
  inflationFactor: number,
  infExpr: string,
  baseLines: ProjectionBreakdownLine[],
  inactiveLines: ProjectionBreakdownLine[],
): void {
  const formulaText = formatExpenseFormulaParts(
    isRetired,
    appliedRatioPct,
    yearIndex,
    infExpr,
  );
  for (const item of expenseWorksheet.annualItems) {
    const baseAmt = Math.max(0, item.projectedAnnualAmount || 0);
    const realVal = baseAmt * ratioFactor;
    baseLines.push({
      id: item.id,
      label: item.name,
      sourceLabel: "Expense Worksheet · Recurring",
      category: "expense_annual",
      baseAmount: baseAmt,
      nominalAmount: realVal * inflationFactor,
      realAmount: realVal,
      formulaText,
    });
  }
  for (const item of expenseWorksheet.periodicItems) {
    appendPeriodicExpenseBreakdownItem(
      item,
      year,
      yearIndex,
      baseYear,
      inflationFactor,
      infExpr,
      baseLines,
      inactiveLines,
    );
  }
  baseLines.sort((a, b) => b.realAmount - a.realAmount);
}

function populateExpenseBreakdownLines(params: {
  override: FireYearOverride | undefined;
  overrideVal: number | null;
  year: number;
  yearIndex: number;
  baseYear: number;
  isRetired: boolean;
  appliedRatioPct: number;
  ratioFactor: number;
  inflationFactor: number;
  infExpr: string;
  resolved: ResolvedProjectionInputs;
  expenseWorksheet: FireDocument["expenseWorksheet"];
  baseLines: ProjectionBreakdownLine[];
  inactiveLines: ProjectionBreakdownLine[];
}): void {
  const {
    override,
    overrideVal,
    year,
    yearIndex,
    baseYear,
    isRetired,
    appliedRatioPct,
    ratioFactor,
    inflationFactor,
    infExpr,
    resolved,
    expenseWorksheet,
    baseLines,
    inactiveLines,
  } = params;
  const { effectiveAssumptions, sources } = resolved;

  if (overrideVal !== null) {
    const todayVal = Math.max(0, overrideVal);
    baseLines.push({
      id: `exp_override_${year}`,
      label: override?.note?.trim()
        ? `Year Override (${override.note.trim()})`
        : `Custom Year ${year} Expenses`,
      sourceLabel: "Year Override",
      category: "override",
      baseAmount: todayVal,
      nominalAmount: todayVal * inflationFactor,
      realAmount: todayVal,
      formulaText:
        yearIndex === 0
          ? "Custom expenses in today’s dollars"
          : `Custom today’s $ ${infExpr} (${inflationFactor.toFixed(3)}×)`,
    });
    return;
  }

  if (sources.expensesFromWorksheet && expenseWorksheet) {
    appendWorksheetExpenseBreakdownLines(
      expenseWorksheet,
      year,
      yearIndex,
      baseYear,
      isRetired,
      appliedRatioPct,
      ratioFactor,
      inflationFactor,
      infExpr,
      baseLines,
      inactiveLines,
    );
    return;
  }

  const baseAmt = Math.max(0, effectiveAssumptions.annualExpenses);
  const realVal = baseAmt * ratioFactor;
  baseLines.push({
    id: "exp_baseline",
    label: sources.expensesOverridden
      ? "Annual Expenses Override"
      : "Baseline Annual Expenses",
    sourceLabel: sources.expensesOverridden ? "Override" : "Assumptions",
    category: sources.expensesOverridden ? "override" : "baseline",
    baseAmount: baseAmt,
    nominalAmount: realVal * inflationFactor,
    realAmount: realVal,
    formulaText: formatExpenseFormulaParts(
      isRetired,
      appliedRatioPct,
      yearIndex,
      infExpr,
    ),
  });
}

function buildExpenseBreakdownSection(params: {
  override: FireYearOverride | undefined;
  year: number;
  yearIndex: number;
  isRetired: boolean;
  inflationFactor: number;
  baseYear: number;
  incomeTotalNominal: number;
  resolved: ResolvedProjectionInputs;
  expenseWorksheet: FireDocument["expenseWorksheet"];
}): ProjectionYearBreakdown["expenses"] {
  const {
    override,
    year,
    yearIndex,
    isRetired,
    inflationFactor,
    baseYear,
    incomeTotalNominal,
    resolved,
    expenseWorksheet,
  } = params;
  const { effectiveAssumptions, sources } = resolved;
  const overrideVal =
    override &&
    typeof override.annualExpenses === "number" &&
    Number.isFinite(override.annualExpenses)
      ? override.annualExpenses
      : null;
  const hasOverride = overrideVal !== null;
  const appliedRatioPct = isRetired
    ? effectiveAssumptions.retirementExpenseRatioPct
    : 100;
  const ratioFactor = Math.max(0, appliedRatioPct) / 100;
  const infExpr =
    yearIndex === 0
      ? ""
      : `× (1 + ${effectiveAssumptions.inflationRatePct.toFixed(1)}%)^${yearIndex}`;

  const baseLines: ProjectionBreakdownLine[] = [];
  const eventLines: ProjectionBreakdownLine[] = [];
  const inactiveLines: ProjectionBreakdownLine[] = [];

  populateExpenseBreakdownLines({
    override,
    overrideVal,
    year,
    yearIndex,
    baseYear,
    isRetired,
    appliedRatioPct,
    ratioFactor,
    inflationFactor,
    infExpr,
    resolved,
    expenseWorksheet,
    baseLines,
    inactiveLines,
  });

  const baseTotalNominal = baseLines.reduce((s, l) => s + l.nominalAmount, 0);
  const baseTotalReal = baseLines.reduce((s, l) => s + l.realAmount, 0);
  const preTaxTotalNominal = Math.max(0, baseTotalNominal);
  const preTaxTotalReal = Math.max(0, baseTotalReal);
  const taxCalc = computeAnnualTax(
    effectiveAssumptions,
    incomeTotalNominal,
    preTaxTotalNominal,
    inflationFactor,
  );

  return {
    hasOverride,
    sourceKind: hasOverride
      ? "override"
      : sources.expensesFromWorksheet
        ? "expense_worksheet"
        : "assumptions",
    retirementExpenseRatioPct: effectiveAssumptions.retirementExpenseRatioPct,
    appliedRatioPct,
    retirementTaxRatePct: taxCalc.effectiveRatePct,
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
    taxNominal: taxCalc.taxNominal,
    taxReal: taxCalc.taxReal,
    totalNominal: preTaxTotalNominal + taxCalc.taxNominal,
    totalReal: preTaxTotalReal + taxCalc.taxReal,
    baseTotalNominal,
    baseTotalReal,
    eventsTotalNominal: 0,
    eventsTotalReal: 0,
    baseLines,
    eventLines,
    inactiveLines,
  };
}

export function buildProjectionYearBreakdown(
  fireDoc: FireDocument,
  row: FireProjectionRow,
  baseYear = new Date().getFullYear(),
): ProjectionYearBreakdown {
  const resolved = resolveProjectionInputs(fireDoc, baseYear);
  const { effectiveAssumptions, sources } = resolved;
  const { yearOverrides, incomeWorksheet, expenseWorksheet } = fireDoc;
  const { year, age, yearIndex, isRetired, inflationFactor } = row;
  const override = yearOverrides[year];
  const peopleById = new Map(
    (incomeWorksheet?.people ?? []).map((p) => [p.id, p]),
  );

  const income = buildIncomeBreakdownSection({
    override,
    year,
    age,
    yearIndex,
    isRetired,
    inflationFactor,
    baseYear,
    resolved,
    incomeWorksheet,
    peopleById,
  });

  const expenses = buildExpenseBreakdownSection({
    override,
    year,
    yearIndex,
    isRetired,
    inflationFactor,
    baseYear,
    incomeTotalNominal: income.totalNominal,
    resolved,
    expenseWorksheet,
  });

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
    income,
    expenses,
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
  "#059669", // emerald-600 (primary)
  "#0ea5e9", // sky-500 (spouse)
  "#8b5cf6", // violet-500
  "#d97706", // amber-600
  "#14b8a6", // teal-500
];

const HOUSEHOLD_INCOME_KEY = "__household__";
const HOUSEHOLD_INCOME_COLOR = "#65a30d"; // lime-600

function getPersonRoleRank(role: string): number {
  if (role === "primary") return 0;
  return role === "spouse" ? 1 : 2;
}

function getFallbackPersonLabel(role: string): string {
  if (role === "primary") return "Primary";
  return role === "spouse" ? "Spouse" : "Household Member";
}

function resolveLifeEventIncomeOwnerKey(
  eventId: string,
  personById: ReadonlyMap<string, unknown>,
  customPensionOwnerMap: ReadonlyMap<string, string | null | undefined>,
  windfallOwnerMap: ReadonlyMap<string, string | null>,
): string {
  const prefixRules: Array<{
    prefix: string;
    lookupPid: (suffix: string) => string | null | undefined;
  }> = [
    { prefix: "evt_pension_cpp_", lookupPid: (pid) => pid },
    { prefix: "evt_pension_oas_", lookupPid: (pid) => pid },
    {
      prefix: "evt_pension_custom_",
      lookupPid: (id) => customPensionOwnerMap.get(id),
    },
    { prefix: "evt_windfall_", lookupPid: (id) => windfallOwnerMap.get(id) },
  ];
  for (const rule of prefixRules) {
    if (!eventId.startsWith(rule.prefix)) continue;
    const pid = rule.lookupPid(eventId.slice(rule.prefix.length));
    return pid && personById.has(pid) ? pid : HOUSEHOLD_INCOME_KEY;
  }
  return HOUSEHOLD_INCOME_KEY;
}

function recordIncomeBucketValue(
  bucket: Record<string, number>,
  totalsByKey: Map<string, number>,
  key: string,
  value: number,
): void {
  if (value <= 0) return;
  bucket[key] = (bucket[key] ?? 0) + value;
  totalsByKey.set(key, (totalsByKey.get(key) ?? 0) + value);
}

function addEmploymentIncomeToBucket(
  employmentItems: NonNullable<
    FireDocument["incomeWorksheet"]
  >["employmentItems"],
  row: FireProjectionRow,
  divisor: number,
  personById: ReadonlyMap<string, unknown>,
  bucket: Record<string, number>,
  totalsByKey: Map<string, number>,
): void {
  for (const item of employmentItems) {
    if (item.startYear != null && row.year < item.startYear) continue;
    if (item.endYear != null && row.year > item.endYear) continue;
    const growthPct = Number.isFinite(item.annualGrowthPct)
      ? item.annualGrowthPct
      : 0;
    const indexed = item.inflationIndexed !== false;
    const nominalVal =
      Math.max(0, item.annualAmount) *
      (1 + growthPct / 100) ** row.yearIndex *
      (indexed ? row.inflationFactor : 1);
    const key =
      item.personId && personById.has(item.personId)
        ? item.personId
        : HOUSEHOLD_INCOME_KEY;
    recordIncomeBucketValue(bucket, totalsByKey, key, nominalVal / divisor);
  }
}

function addLifeEventIncomeToBucket(
  effectiveLifeEvents: FireLifeEvent[],
  row: FireProjectionRow,
  divisor: number,
  ownerKeyFn: (eventId: string) => string,
  bucket: Record<string, number>,
  totalsByKey: Map<string, number>,
): void {
  for (const ev of effectiveLifeEvents) {
    if (ev.type !== "income") continue;
    if (row.age < ev.startAge) continue;
    if (ev.endAge !== null && row.age > ev.endAge) continue;
    const nominalVal = ev.inflationIndexed
      ? ev.amount * row.inflationFactor
      : ev.amount;
    recordIncomeBucketValue(
      bucket,
      totalsByKey,
      ownerKeyFn(ev.id),
      Math.max(0, nominalVal) / divisor,
    );
  }
}

function computeRowIncomeBucket(params: {
  row: FireProjectionRow;
  isReal: boolean;
  override: FireYearOverride | undefined;
  hasEmploymentRows: boolean;
  employmentItems: NonNullable<
    FireDocument["incomeWorksheet"]
  >["employmentItems"];
  effectiveAssumptions: FireAssumptions;
  effectiveLifeEvents: FireLifeEvent[];
  personById: ReadonlyMap<string, unknown>;
  ownerKeyFn: (eventId: string) => string;
  totalsByKey: Map<string, number>;
}): Record<string, number> {
  const {
    row,
    isReal,
    override,
    hasEmploymentRows,
    employmentItems,
    effectiveAssumptions,
    effectiveLifeEvents,
    personById,
    ownerKeyFn,
    totalsByKey,
  } = params;
  const bucket: Record<string, number> = {};
  const divisor = isReal ? row.inflationFactor : 1;
  const overrideIncome =
    override &&
    typeof override.annualIncome === "number" &&
    Number.isFinite(override.annualIncome)
      ? override.annualIncome
      : null;

  if (overrideIncome !== null) {
    const baseVal =
      (Math.max(0, overrideIncome) * row.inflationFactor) / divisor;
    recordIncomeBucketValue(bucket, totalsByKey, HOUSEHOLD_INCOME_KEY, baseVal);
  } else if (hasEmploymentRows) {
    addEmploymentIncomeToBucket(
      employmentItems,
      row,
      divisor,
      personById,
      bucket,
      totalsByKey,
    );
  } else if (!row.isRetired) {
    const growthRate = effectiveAssumptions.incomeGrowthRatePct / 100;
    const nominalVal =
      Math.max(0, effectiveAssumptions.annualIncome) *
      (1 + growthRate) ** row.yearIndex;
    recordIncomeBucketValue(
      bucket,
      totalsByKey,
      HOUSEHOLD_INCOME_KEY,
      nominalVal / divisor,
    );
  }

  addLifeEventIncomeToBucket(
    effectiveLifeEvents,
    row,
    divisor,
    ownerKeyFn,
    bucket,
    totalsByKey,
  );
  return bucket;
}

function buildOrderedPersonIncomeMeta(
  people: NonNullable<FireDocument["incomeWorksheet"]>["people"],
) {
  const orderedPeople = [...people].sort(
    (a, b) => getPersonRoleRank(a.role) - getPersonRoleRank(b.role),
  );
  const personMeta = new Map<string, IncomePersonSeries>();
  for (const p of orderedPeople) {
    personMeta.set(p.id, {
      key: p.id,
      label: p.name.trim() || getFallbackPersonLabel(p.role),
      color: getPersonColor(p, orderedPeople),
    });
  }
  return { orderedPeople, personMeta };
}

function finalizeIncomePersonSeries(
  orderedPeople: NonNullable<FireDocument["incomeWorksheet"]>["people"],
  totalsByKey: Map<string, number>,
  personMeta: Map<string, IncomePersonSeries>,
  primaryName: string,
): IncomePersonSeries[] {
  const series: IncomePersonSeries[] = [];
  for (const p of orderedPeople) {
    const meta = (totalsByKey.get(p.id) ?? 0) > 0 ? personMeta.get(p.id) : null;
    if (meta) series.push(meta);
  }
  if ((totalsByKey.get(HOUSEHOLD_INCOME_KEY) ?? 0) > 0) {
    series.push({
      key: HOUSEHOLD_INCOME_KEY,
      label:
        series.length === 0 ? primaryName || "Income" : "Household / Other",
      color:
        series.length === 0 ? PERSON_INCOME_COLORS[0] : HOUSEHOLD_INCOME_COLOR,
    });
  }
  return series;
}

export function computeIncomeByPersonForHorizon(
  fireDoc: FireDocument,
  rows: FireProjectionRow[],
  baseYear: number,
  isReal: boolean,
): IncomeBreakdownByPersonResult {
  const { incomeWorksheet, yearOverrides } = fireDoc;
  const resolved = resolveProjectionInputs(fireDoc, baseYear);
  const { effectiveAssumptions, effectiveLifeEvents, sources } = resolved;

  const people = incomeWorksheet?.people ?? [];
  const personById = new Map(people.map((p) => [p.id, p]));
  const customPensionOwnerMap = new Map(
    (incomeWorksheet?.customPensions ?? []).map((cp) => [cp.id, cp.personId]),
  );
  const windfallOwnerMap = new Map(
    (incomeWorksheet?.windfallItems ?? []).map((wf) => [
      wf.id,
      wf.personId ?? null,
    ]),
  );
  const { orderedPeople, personMeta } = buildOrderedPersonIncomeMeta(people);

  const ownerKeyFn = (eventId: string) =>
    resolveLifeEventIncomeOwnerKey(
      eventId,
      personById,
      customPensionOwnerMap,
      windfallOwnerMap,
    );

  const totalsByKey = new Map<string, number>();
  const employmentItems = incomeWorksheet?.employmentItems ?? [];
  const hasEmploymentRows =
    !sources.incomeOverridden && employmentItems.length > 0;

  const perRowBuckets = rows.map((row) =>
    computeRowIncomeBucket({
      row,
      isReal,
      override: yearOverrides[row.year],
      hasEmploymentRows,
      employmentItems,
      effectiveAssumptions,
      effectiveLifeEvents,
      personById,
      ownerKeyFn,
      totalsByKey,
    }),
  );

  return {
    series: finalizeIncomePersonSeries(
      orderedPeople,
      totalsByKey,
      personMeta,
      sources.primaryName,
    ),
    rows: perRowBuckets,
  };
}
