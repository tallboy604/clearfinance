import type {
  FireAssumptions,
  FireDocument,
  FireGeographyId,
  FireModelingSettings,
  FirePortfolio,
} from "../types/fire";
import {
  isStandardAssetClassId,
  isStandardGeographyId,
  STANDARD_GEOGRAPHIES,
} from "./fireDefaults";
import { periodicItemOccursInYear } from "./fireExpenseWorksheet";
import {
  buildSecurityByIdMap,
  resolveEffectiveAssetAllocations,
} from "./firePortfolio";
import { resolveProjectionInputs } from "./fireProjection";
import { computeAnnualTax, computeRetirementNeedToday } from "./fireTax";
import {
  HISTORICAL_MARKET_YEARS,
  NOTABLE_HISTORICAL_EVENTS,
} from "./historicalMarketData";

export const DEFAULT_FIRE_MODELING_SETTINGS: FireModelingSettings = {
  usePortfolioMix: true,
  customEquityPct: 75,
  customBondPct: 20,
  customCashPct: 5,
  equityMeanPct: 8.5,
  equityStdDevPct: 16.5,
  bondMeanPct: 4.2,
  bondStdDevPct: 6.2,
  cashMeanPct: 2.5,
  cashStdDevPct: 1.0,
  inflationStdDevPct: 1.5,
  equityBondCorr: 0.15,
  trialCount: 1000,
  seed: 202604,
  wrapHistoricalPeriods: true,
};

export interface MarketRegimePreset {
  id:
    | "pessimistic"
    | "moderate"
    | "optimistic"
    | "historical"
    | "balanced"
    | "stagflation";
  label: string;
  description: string;
  patch: Pick<
    FireModelingSettings,
    | "equityMeanPct"
    | "equityStdDevPct"
    | "bondMeanPct"
    | "bondStdDevPct"
    | "cashMeanPct"
    | "cashStdDevPct"
    | "inflationStdDevPct"
    | "equityBondCorr"
  >;
}

export const MODELING_REGIME_PRESETS: ReadonlyArray<MarketRegimePreset> = [
  {
    id: "pessimistic",
    label: "Pessimistic",
    description:
      "5.5% equity / 3.0% bond nominal returns with 21.0% equity volatility & 2.5% inflation swings",
    patch: {
      equityMeanPct: 5.5,
      equityStdDevPct: 21.0,
      bondMeanPct: 3.0,
      bondStdDevPct: 8.0,
      cashMeanPct: 2.0,
      cashStdDevPct: 1.5,
      inflationStdDevPct: 2.5,
      equityBondCorr: 0.3,
    },
  },
  {
    id: "moderate",
    label: "Moderate",
    description:
      "7.5% equity / 4.0% bond nominal returns with 16.0% equity volatility & 1.5% inflation swings",
    patch: {
      equityMeanPct: 7.5,
      equityStdDevPct: 16.0,
      bondMeanPct: 4.0,
      bondStdDevPct: 6.0,
      cashMeanPct: 2.5,
      cashStdDevPct: 1.0,
      inflationStdDevPct: 1.5,
      equityBondCorr: 0.15,
    },
  },
  {
    id: "optimistic",
    label: "Optimistic",
    description:
      "10.0% equity / 5.0% bond nominal returns with 14.5% equity volatility & 1.0% inflation swings",
    patch: {
      equityMeanPct: 10.0,
      equityStdDevPct: 14.5,
      bondMeanPct: 5.0,
      bondStdDevPct: 5.0,
      cashMeanPct: 3.2,
      cashStdDevPct: 0.8,
      inflationStdDevPct: 1.0,
      equityBondCorr: 0.05,
    },
  },
  {
    id: "historical",
    label: "Long-Term Average",
    description:
      "8.5% equity / 4.2% bond nominal returns with 16.5% equity volatility",
    patch: {
      equityMeanPct: 8.5,
      equityStdDevPct: 16.5,
      bondMeanPct: 4.2,
      bondStdDevPct: 6.2,
      cashMeanPct: 2.5,
      cashStdDevPct: 1.0,
      inflationStdDevPct: 1.5,
      equityBondCorr: 0.15,
    },
  },
  {
    id: "balanced",
    label: "Moderated Forward",
    description:
      "7.2% equity / 4.5% bond nominal returns with 15.0% equity volatility",
    patch: {
      equityMeanPct: 7.2,
      equityStdDevPct: 15.0,
      bondMeanPct: 4.5,
      bondStdDevPct: 5.5,
      cashMeanPct: 3.0,
      cashStdDevPct: 0.8,
      inflationStdDevPct: 1.2,
      equityBondCorr: 0.1,
    },
  },
  {
    id: "stagflation",
    label: "High-Vol Stress",
    description:
      "6.5% equity / 3.5% bond with 20% equity volatility & 2.5% inflation swings",
    patch: {
      equityMeanPct: 6.5,
      equityStdDevPct: 20.0,
      bondMeanPct: 3.5,
      bondStdDevPct: 8.5,
      cashMeanPct: 3.2,
      cashStdDevPct: 1.5,
      inflationStdDevPct: 2.5,
      equityBondCorr: 0.35,
    },
  },
];

export interface DerivedGeographyExposure {
  id: FireGeographyId;
  name: string;
  shortName: string;
  color: string;
  pct: number;
}

export interface DerivedPortfolioMix {
  hasPortfolioData: boolean;
  totalPortfolioValue: number;
  equityPct: number;
  bondPct: number;
  cashPct: number;
  allocatedClassCount: number;
  usedTypeFallbackAmount: number;
  geographyMix: DerivedGeographyExposure[];
  geographyClassifiedPct: number;
  sourceDescription: string;
}

function computeUsableAllocPct(
  rawPercentage: number,
  allocatedPct: number,
): number {
  const pct = Number.isFinite(rawPercentage)
    ? Math.max(0, Math.min(100, rawPercentage))
    : 0;
  return Math.min(pct, Math.max(0, 100 - allocatedPct));
}

function classifyFallbackAllocation(
  assetType: FirePortfolio["assets"][number]["type"],
  fallbackAmt: number,
): { equityAmt: number; bondAmt: number } {
  if (assetType === "term_deposit")
    return { equityAmt: 0, bondAmt: fallbackAmt };
  if (assetType !== "cash_savings")
    return { equityAmt: fallbackAmt, bondAmt: 0 };
  return { equityAmt: 0, bondAmt: 0 };
}

function accumulateAssetClassMixForAsset(
  asset: FirePortfolio["assets"][number],
  val: number,
  seenClasses: Set<string>,
  securityById: ReadonlyMap<
    string,
    NonNullable<FirePortfolio["securities"]>[number]
  >,
): { equityAmt: number; bondAmt: number; fallbackAmt: number } {
  let equityAmt = 0;
  let bondAmt = 0;
  let allocatedPct = 0;
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);

  for (const alloc of resolved.allocations ?? []) {
    if (!isStandardAssetClassId(alloc.assetClassId)) continue;
    const usablePct = computeUsableAllocPct(alloc.percentage, allocatedPct);
    if (usablePct <= 0) continue;
    allocatedPct += usablePct;
    seenClasses.add(alloc.assetClassId);
    const amt = val * (usablePct / 100);
    if (alloc.assetClassId === "bonds") bondAmt += amt;
    else if (alloc.assetClassId !== "cash") equityAmt += amt;
  }

  const remPct = Math.max(0, 100 - allocatedPct);
  const fallbackAmt = remPct > 0.01 ? val * (remPct / 100) : 0;
  const fallbackSplit = classifyFallbackAllocation(asset.type, fallbackAmt);
  return {
    equityAmt: equityAmt + fallbackSplit.equityAmt,
    bondAmt: bondAmt + fallbackSplit.bondAmt,
    fallbackAmt,
  };
}

function accumulateGeographyMixForAsset(
  asset: FirePortfolio["assets"][number],
  val: number,
  geoAmounts: Record<FireGeographyId, number>,
  securityById: ReadonlyMap<
    string,
    NonNullable<FirePortfolio["securities"]>[number]
  >,
): number {
  let geoAllocPct = 0;
  let added = 0;
  const resolved = resolveEffectiveAssetAllocations(asset, securityById);
  for (const geo of resolved.geographyAllocations ?? []) {
    if (!isStandardGeographyId(geo.geographyId)) continue;
    const pct = Number.isFinite(geo.percentage)
      ? Math.max(0, Math.min(100, geo.percentage))
      : 0;
    const usablePct = Math.min(pct, Math.max(0, 100 - geoAllocPct));
    if (usablePct <= 0) continue;
    geoAllocPct += usablePct;
    const amt = val * (usablePct / 100);
    geoAmounts[geo.geographyId] += amt;
    added += amt;
  }
  return added;
}

function resolveMixSourceDescription(
  allocatedClassCount: number,
  usedTypeFallbackAmount: number,
  totalPortfolioValue: number,
): string {
  if (
    allocatedClassCount > 0 &&
    usedTypeFallbackAmount < totalPortfolioValue * 0.05
  ) {
    return "Synced directly from Portfolio Equities / Bonds / Cash weights";
  }
  if (allocatedClassCount > 0) {
    return "Synced from Portfolio asset classifications + account type fallback";
  }
  return "Inferred from account types (assign asset classifications in Assets for precision)";
}

export function derivePortfolioAssetMix(
  portfolio: FirePortfolio | undefined,
): DerivedPortfolioMix {
  const assets = portfolio?.assets ?? [];
  const securityById = buildSecurityByIdMap(portfolio?.securities);

  let equityAmt = 0;
  let bondAmt = 0;
  let totalPortfolioValue = 0;
  let usedTypeFallbackAmount = 0;
  const seenClasses = new Set<string>();
  const geoAmounts: Record<FireGeographyId, number> = {
    canada: 0,
    us: 0,
    intl_developed: 0,
    emerging: 0,
  };
  let geoTotalAmt = 0;

  for (const asset of assets) {
    const val = Number.isFinite(asset.value) ? Math.max(0, asset.value) : 0;
    if (val <= 0) continue;
    totalPortfolioValue += val;
    const classMix = accumulateAssetClassMixForAsset(
      asset,
      val,
      seenClasses,
      securityById,
    );
    equityAmt += classMix.equityAmt;
    bondAmt += classMix.bondAmt;
    usedTypeFallbackAmount += classMix.fallbackAmt;
    geoTotalAmt += accumulateGeographyMixForAsset(
      asset,
      val,
      geoAmounts,
      securityById,
    );
  }

  if (totalPortfolioValue <= 0) {
    return {
      hasPortfolioData: false,
      totalPortfolioValue: 0,
      equityPct: DEFAULT_FIRE_MODELING_SETTINGS.customEquityPct,
      bondPct: DEFAULT_FIRE_MODELING_SETTINGS.customBondPct,
      cashPct: DEFAULT_FIRE_MODELING_SETTINGS.customCashPct,
      allocatedClassCount: 0,
      usedTypeFallbackAmount: 0,
      geographyMix: [],
      geographyClassifiedPct: 0,
      sourceDescription:
        "No portfolio balances yet · using 75% / 20% / 5% default mix",
    };
  }

  const normalizedEq = Math.min(
    100,
    Math.round((equityAmt / totalPortfolioValue) * 100),
  );
  const normalizedBo = Math.min(
    100 - normalizedEq,
    Math.round((bondAmt / totalPortfolioValue) * 100),
  );
  const normalizedCa = Math.max(0, 100 - normalizedEq - normalizedBo);
  const allocatedClassCount = seenClasses.size;

  const geographyClassifiedPct = (geoTotalAmt / totalPortfolioValue) * 100;
  const geographyMix: DerivedGeographyExposure[] =
    geoTotalAmt > 0.5
      ? STANDARD_GEOGRAPHIES.map((g) => ({
          id: g.id,
          name: g.name,
          shortName: g.shortName,
          color: g.color,
          pct: (geoAmounts[g.id] / totalPortfolioValue) * 100,
        })).filter((item) => item.pct > 0.05)
      : [];

  return {
    hasPortfolioData: true,
    totalPortfolioValue,
    equityPct: normalizedEq,
    bondPct: normalizedBo,
    cashPct: normalizedCa,
    allocatedClassCount,
    usedTypeFallbackAmount,
    geographyMix,
    geographyClassifiedPct,
    sourceDescription: resolveMixSourceDescription(
      allocatedClassCount,
      usedTypeFallbackAmount,
      totalPortfolioValue,
    ),
  };
}

export function resolveEffectiveWeights(
  settings: FireModelingSettings,
  derivedMix: DerivedPortfolioMix,
): { equityPct: number; bondPct: number; cashPct: number; rawSum: number } {
  if (settings.usePortfolioMix) {
    return {
      equityPct: derivedMix.equityPct,
      bondPct: derivedMix.bondPct,
      cashPct: derivedMix.cashPct,
      rawSum: 100,
    };
  }
  const e = Math.max(0, settings.customEquityPct);
  const b = Math.max(0, settings.customBondPct);
  const c = Math.max(0, settings.customCashPct);
  const sum = e + b + c;
  if (sum <= 0) {
    return { equityPct: 100, bondPct: 0, cashPct: 0, rawSum: 0 };
  }
  return {
    equityPct: (e / sum) * 100,
    bondPct: (b / sum) * 100,
    cashPct: (c / sum) * 100,
    rawSum: sum,
  };
}

export type EffectiveAssetWeights = ReturnType<typeof resolveEffectiveWeights>;

export interface AnnualCashflowSlot {
  yearIndex: number;
  year: number;
  age: number;
  isRetired: boolean;
  /** Real (today's dollars) inflation-indexed net portfolio flow (+ contribution, - withdrawal) */
  indexedNetFlowReal: number;
  /** Fixed nominal life-event net flow (deflated by realized inflation in each trial) */
  fixedNominalNetFlow: number;
  /** Pre-tax retirement tax multiplier already baked into recurring/event expense flows */
  fiTargetToday: number;
}

function computeRealIncomeGrowthFactor(
  ratePct: number,
  yearIndex: number,
  baselineInflation: number,
): number {
  const nomFactor = (1 + ratePct / 100) ** yearIndex;
  const baseInfFactor = (1 + baselineInflation) ** yearIndex;
  return baseInfFactor > 0 ? nomFactor / baseInfFactor : nomFactor;
}

function isEmploymentStreamActiveForYear(
  stream: NonNullable<
    ReturnType<typeof resolveProjectionInputs>["employmentStreams"]
  >[number],
  year: number,
  isRetired: boolean,
): boolean {
  if (stream.startYear != null && year < stream.startYear) return false;
  if (stream.endYear != null && year > stream.endYear) return false;
  return !(isRetired && !stream.continueInRetirement);
}

function computeStreamRealIncomeForYear(
  stream: NonNullable<
    ReturnType<typeof resolveProjectionInputs>["employmentStreams"]
  >[number],
  yearIndex: number,
  baselineInflation: number,
): number {
  const indexed = stream.inflationIndexed !== false;
  const growthFactor = indexed
    ? (1 + stream.annualGrowthPct / 100) ** yearIndex
    : computeRealIncomeGrowthFactor(
        stream.annualGrowthPct,
        yearIndex,
        baselineInflation,
      );
  return stream.annualAmount * growthFactor;
}

function computeScheduleBaseIncomeReal(
  employmentStreams: ReturnType<
    typeof resolveProjectionInputs
  >["employmentStreams"],
  effectiveAssumptions: FireAssumptions,
  year: number,
  yearIndex: number,
  isRetired: boolean,
  baselineInflation: number,
): number {
  if (!employmentStreams || employmentStreams.length === 0) {
    if (isRetired) return 0;
    return (
      effectiveAssumptions.annualIncome *
      computeRealIncomeGrowthFactor(
        effectiveAssumptions.incomeGrowthRatePct,
        yearIndex,
        baselineInflation,
      )
    );
  }
  let total = 0;
  for (const stream of employmentStreams) {
    if (!isEmploymentStreamActiveForYear(stream, year, isRetired)) continue;
    total += computeStreamRealIncomeForYear(
      stream,
      yearIndex,
      baselineInflation,
    );
  }
  return total;
}

function computeScheduleBaseExpensesReal(
  expenseConfig: ReturnType<typeof resolveProjectionInputs>["expenseConfig"],
  effectiveAssumptions: FireAssumptions,
  year: number,
  isRetired: boolean,
  retirementExpenseRatio: number,
): number {
  const factor = isRetired ? retirementExpenseRatio : 1;
  if (!expenseConfig) {
    return effectiveAssumptions.annualExpenses * factor;
  }
  const recurringReal = expenseConfig.annualRecurringBaseline * factor;
  let periodicReal = 0;
  for (const item of expenseConfig.periodicItems) {
    if (periodicItemOccursInYear(item, year)) {
      periodicReal += item.estimatedCost;
    }
  }
  return recurringReal + periodicReal;
}

function accumulateScheduleLifeEventsForAge(
  effectiveLifeEvents: FireDocument["lifeEvents"],
  age: number,
) {
  const indexed = { income: 0, expense: 0, contribution: 0, withdrawal: 0 };
  const fixed = { income: 0, expense: 0, contribution: 0, withdrawal: 0 };
  for (const ev of effectiveLifeEvents) {
    if (age < ev.startAge) continue;
    if (ev.endAge !== null && age > ev.endAge) continue;
    const bucket = ev.inflationIndexed ? indexed : fixed;
    bucket[ev.type] += ev.amount;
  }
  return { indexed, fixed };
}

function buildScheduleYearSlot(params: {
  age: number;
  yearIndex: number;
  year: number;
  isRetired: boolean;
  resolved: ReturnType<typeof resolveProjectionInputs>;
  override: FireDocument["yearOverrides"][number] | undefined;
  baselineInflation: number;
  retirementExpenseRatio: number;
  fiTargetToday: number;
}): AnnualCashflowSlot {
  const {
    age,
    yearIndex,
    year,
    isRetired,
    resolved,
    override,
    baselineInflation,
    retirementExpenseRatio,
    fiTargetToday,
  } = params;
  const {
    effectiveAssumptions,
    effectiveLifeEvents,
    employmentStreams,
    expenseConfig,
  } = resolved;

  let baseIncomeReal = computeScheduleBaseIncomeReal(
    employmentStreams,
    effectiveAssumptions,
    year,
    yearIndex,
    isRetired,
    baselineInflation,
  );
  let baseExpensesReal = computeScheduleBaseExpensesReal(
    expenseConfig,
    effectiveAssumptions,
    year,
    isRetired,
    retirementExpenseRatio,
  );

  if (override) {
    if (
      typeof override.annualIncome === "number" &&
      Number.isFinite(override.annualIncome)
    ) {
      baseIncomeReal = Math.max(0, override.annualIncome);
    }
    if (
      typeof override.annualExpenses === "number" &&
      Number.isFinite(override.annualExpenses)
    ) {
      baseExpensesReal = Math.max(0, override.annualExpenses);
    }
  }

  const { indexed, fixed } = accumulateScheduleLifeEventsForAge(
    effectiveLifeEvents,
    age,
  );

  const totalIndexedIncomeReal = Math.max(0, baseIncomeReal + indexed.income);
  const totalIndexedPreTaxExpensesReal = Math.max(
    0,
    baseExpensesReal + indexed.expense,
  );
  const indexedTaxCalc = computeAnnualTax(
    effectiveAssumptions,
    totalIndexedIncomeReal,
    totalIndexedPreTaxExpensesReal,
    1,
  );
  const indexedExpensesAfterTaxReal =
    totalIndexedPreTaxExpensesReal + indexedTaxCalc.taxReal;

  const indexedNetFlowReal =
    totalIndexedIncomeReal -
    indexedExpensesAfterTaxReal +
    indexed.contribution -
    indexed.withdrawal;

  const baseInfFactor = Math.max(0.01, (1 + baselineInflation) ** yearIndex);
  const fullTaxCalc =
    fixed.income !== 0 || fixed.expense !== 0
      ? computeAnnualTax(
          effectiveAssumptions,
          totalIndexedIncomeReal + fixed.income / baseInfFactor,
          totalIndexedPreTaxExpensesReal + fixed.expense / baseInfFactor,
          1,
        )
      : indexedTaxCalc;
  const fixedTaxNom = Math.max(
    0,
    (fullTaxCalc.taxReal - indexedTaxCalc.taxReal) * baseInfFactor,
  );

  const fixedNominalNetFlow =
    fixed.income -
    fixed.expense -
    fixedTaxNom +
    fixed.contribution -
    fixed.withdrawal;

  return {
    yearIndex,
    year,
    age,
    isRetired,
    indexedNetFlowReal,
    fixedNominalNetFlow,
    fiTargetToday,
  };
}

export function buildAnnualCashflowSchedule(
  fireDoc: FireDocument,
  baseYear: number,
): {
  slots: AnnualCashflowSlot[];
  fiTargetToday: number;
  currentAge: number;
  targetRetirementAge: number;
  lifeExpectancyAge: number;
  inflationMeanPct: number;
} {
  const resolved = resolveProjectionInputs(fireDoc, baseYear);
  const { effectiveAssumptions } = resolved;
  const { yearOverrides } = fireDoc;

  const currentAge = Math.max(1, Math.round(effectiveAssumptions.currentAge));
  const lifeExpectancyAge = Math.max(
    currentAge,
    Math.round(effectiveAssumptions.lifeExpectancyAge),
  );
  const retirementAge = Math.max(
    currentAge,
    Math.round(effectiveAssumptions.targetRetirementAge),
  );

  const baselineInflation =
    Math.max(-2, effectiveAssumptions.inflationRatePct) / 100;
  const swr = Math.max(0.5, effectiveAssumptions.safeWithdrawalRatePct) / 100;
  const retirementExpenseRatio =
    Math.max(0, effectiveAssumptions.retirementExpenseRatioPct) / 100;
  const fiTargetToday =
    computeRetirementNeedToday(effectiveAssumptions).totalNeedToday / swr;

  const slots: AnnualCashflowSlot[] = [];
  for (let age = currentAge; age <= lifeExpectancyAge; age += 1) {
    const yearIndex = age - currentAge;
    const year = baseYear + yearIndex;
    slots.push(
      buildScheduleYearSlot({
        age,
        yearIndex,
        year,
        isRetired: age >= retirementAge,
        resolved,
        override: yearOverrides[year],
        baselineInflation,
        retirementExpenseRatio,
        fiTargetToday,
      }),
    );
  }

  return {
    slots,
    fiTargetToday,
    currentAge,
    targetRetirementAge: retirementAge,
    lifeExpectancyAge,
    inflationMeanPct: effectiveAssumptions.inflationRatePct,
  };
}

// Fast deterministic PRNG (Mulberry32)
function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStandardNormalSampler(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const val = spare;
      spare = null;
      return val;
    }
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = rand();
    while (v <= 1e-12) v = rand();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const angle = 2.0 * Math.PI * v;
    spare = mag * Math.sin(angle);
    return mag * Math.cos(angle);
  };
}

function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[Math.min(sorted.length - 1, base + 1)];
  return sorted[base] + rest * (next - sorted[base]);
}

function logNormalYearReturn(
  meanPct: number,
  stdDevPct: number,
  z: number,
): number {
  const mu = meanPct / 100;
  const sigma = Math.max(0, stdDevPct) / 100;
  const baseMean = 1 + mu;
  if (baseMean <= 0.05) {
    return Math.max(-0.95, mu + sigma * z);
  }
  if (sigma <= 1e-6) {
    return mu;
  }
  const sigmaLnSq = Math.log(1 + (sigma * sigma) / (baseMean * baseMean));
  const sigmaLn = Math.sqrt(sigmaLnSq);
  const muLn = Math.log(baseMean) - 0.5 * sigmaLnSq;
  return Math.max(-0.95, Math.exp(muLn + sigmaLn * z) - 1);
}

export interface ModelingYearPercentile {
  yearIndex: number;
  year: number;
  age: number;
  p10Real: number;
  p25Real: number;
  p50Real: number;
  p75Real: number;
  p90Real: number;
  p10Nominal: number;
  p25Nominal: number;
  p50Nominal: number;
  p75Nominal: number;
  p90Nominal: number;
  fiTargetReal: number;
  fiTargetNominal: number;
  survivalPct: number;
}

export interface MonteCarloSummary {
  trialCount: number;
  horizonAge: number;
  horizonYear: number;
  successRatePct: number;
  survivedCount: number;
  failedCount: number;
  fiSuccessRatePct: number;
  fiReachedNow: boolean;
  fiYearP10: number | null;
  fiYearMedian: number | null;
  fiYearP90: number | null;
  fiAgeP10: number | null;
  fiAgeMedian: number | null;
  fiAgeP90: number | null;
  medianTerminalReal: number;
  p10TerminalReal: number;
  p90TerminalReal: number;
  medianTerminalNominal: number;
  p10TerminalNominal: number;
  p90TerminalNominal: number;
  expectedNominalReturnPct: number;
  expectedRealReturnPct: number;
  estimatedPortfolioVolPct: number;
  yearlyPercentiles: ModelingYearPercentile[];
  samplePathsReal: number[][];
  samplePathsNominal: number[][];
}

function advanceBalanceYear(
  balReal: number,
  netFlowReal: number,
  realReturn: number,
): { balReal: number; depleted: boolean } {
  if (balReal <= 0 && netFlowReal <= 0) {
    return { balReal: 0, depleted: true };
  }
  const effBase = Math.max(0, balReal + netFlowReal * 0.5);
  const endBal = balReal + netFlowReal + effBase * realReturn;
  if (endBal <= 0) return { balReal: 0, depleted: true };
  return { balReal: endBal, depleted: false };
}

function buildModelingYearlyPercentiles(
  slots: AnnualCashflowSlot[],
  realBalancesByYear: number[][],
  nomBalancesByYear: number[][],
  fiTargetNomByYear: number[][],
  aliveCountByYear: number[],
  totalCount: number,
): ModelingYearPercentile[] {
  return slots.map((slot, y) => {
    const reals = [...realBalancesByYear[y]].sort((a, b) => a - b);
    const noms = [...nomBalancesByYear[y]].sort((a, b) => a - b);
    const targetsNom = [...fiTargetNomByYear[y]].sort((a, b) => a - b);
    return {
      yearIndex: slot.yearIndex,
      year: slot.year,
      age: slot.age,
      p10Real: quantileSorted(reals, 0.1),
      p25Real: quantileSorted(reals, 0.25),
      p50Real: quantileSorted(reals, 0.5),
      p75Real: quantileSorted(reals, 0.75),
      p90Real: quantileSorted(reals, 0.9),
      p10Nominal: quantileSorted(noms, 0.1),
      p25Nominal: quantileSorted(noms, 0.25),
      p50Nominal: quantileSorted(noms, 0.5),
      p75Nominal: quantileSorted(noms, 0.75),
      p90Nominal: quantileSorted(noms, 0.9),
      fiTargetReal: slot.fiTargetToday,
      fiTargetNominal: quantileSorted(targetsNom, 0.5),
      survivalPct:
        totalCount > 0 ? (aliveCountByYear[y] / totalCount) * 100 : 0,
    };
  });
}

function computeRoundedQuantileTriple(values: number[]): {
  p10: number | null;
  p50: number | null;
  p90: number | null;
} {
  if (values.length === 0) return { p10: null, p50: null, p90: null };
  return {
    p10: Math.round(quantileSorted(values, 0.1)),
    p50: Math.round(quantileSorted(values, 0.5)),
    p90: Math.round(quantileSorted(values, 0.9)),
  };
}

interface MonteCarloParams {
  wEq: number;
  wBond: number;
  wCash: number;
  corr: number;
  corrComplement: number;
  infMean: number;
  infStd: number;
  settings: FireModelingSettings;
}

function sampleMonteCarloYearRates(
  mc: MonteCarloParams,
  nextNormal: () => number,
): { realReturn: number; infSample: number } {
  const zEq = nextNormal();
  const zBondInd = nextNormal();
  const zInf = nextNormal();
  const zCash = nextNormal();

  const rEq = logNormalYearReturn(
    mc.settings.equityMeanPct,
    mc.settings.equityStdDevPct,
    zEq,
  );
  const rBond = logNormalYearReturn(
    mc.settings.bondMeanPct,
    mc.settings.bondStdDevPct,
    mc.corr * zEq + mc.corrComplement * zBondInd,
  );
  const rCash = logNormalYearReturn(
    mc.settings.cashMeanPct,
    mc.settings.cashStdDevPct,
    zCash,
  );
  const infSample = Math.max(
    -0.04,
    Math.min(0.18, mc.infMean + mc.infStd * (zInf * 0.988 - zEq * 0.15)),
  );
  const nomReturn = mc.wEq * rEq + mc.wBond * rBond + mc.wCash * rCash;
  return { realReturn: (1 + nomReturn) / (1 + infSample) - 1, infSample };
}

function advanceTrialSlotBalance(
  balReal: number,
  depleted: boolean,
  slot: AnnualCashflowSlot,
  cumInflation: number,
  realReturn: number,
): { balReal: number; depleted: boolean } {
  if (depleted) return { balReal: 0, depleted: true };
  const fixedFlowReal =
    cumInflation > 0 ? slot.fixedNominalNetFlow / cumInflation : 0;
  return advanceBalanceYear(
    balReal,
    slot.indexedNetFlowReal + fixedFlowReal,
    realReturn,
  );
}

function runSingleMonteCarloTrial(
  trialIndex: number,
  startBal: number,
  baseYear: number,
  currentAge: number,
  fiTargetToday: number,
  fiReachedNow: boolean,
  slots: AnnualCashflowSlot[],
  mc: MonteCarloParams,
  nextNormal: () => number,
  buffers: {
    realBalancesByYear: number[][];
    nomBalancesByYear: number[][];
    fiTargetNomByYear: number[][];
    aliveCountByYear: number[];
  },
) {
  const yearsCount = slots.length;
  let balReal = startBal;
  let cumInflation = 1;
  let depleted = false;
  let fiYear: number | null = fiReachedNow ? baseYear : null;
  let fiAge: number | null = fiReachedNow ? currentAge : null;

  const realPath = new Array<number>(yearsCount);
  const nomPath = new Array<number>(yearsCount);

  for (let y = 0; y < yearsCount; y += 1) {
    const slot = slots[y];
    const { realReturn, infSample } = sampleMonteCarloYearRates(mc, nextNormal);
    cumInflation = y === 0 ? 1 + infSample : cumInflation * (1 + infSample);

    const step = advanceTrialSlotBalance(
      balReal,
      depleted,
      slot,
      cumInflation,
      realReturn,
    );
    balReal = step.balReal;
    depleted = step.depleted;
    if (!depleted) buffers.aliveCountByYear[y] += 1;

    const balNom = balReal * cumInflation;
    buffers.realBalancesByYear[y][trialIndex] = balReal;
    buffers.nomBalancesByYear[y][trialIndex] = balNom;
    buffers.fiTargetNomByYear[y][trialIndex] = fiTargetToday * cumInflation;
    realPath[y] = balReal;
    nomPath[y] = balNom;

    if (fiYear === null && fiTargetToday > 0 && balReal >= fiTargetToday) {
      fiYear = slot.year;
      fiAge = slot.age;
    }
  }

  return {
    index: trialIndex,
    endingReal: balReal,
    endingNominal: realPath.length > 0 ? nomPath[nomPath.length - 1] : startBal,
    survived: !depleted,
    fiYear,
    fiAge,
    realPath,
    nomPath,
  };
}

function pickSampleModelingPaths(
  trialMeta: Array<{
    endingReal: number;
    realPath: number[];
    nomPath: number[];
  }>,
  trialCount: number,
) {
  const sortedByEnding = [...trialMeta].sort(
    (a, b) => a.endingReal - b.endingReal,
  );
  const sampleCount = Math.min(12, trialCount);
  const samplePathsReal: number[][] = [];
  const samplePathsNominal: number[][] = [];
  for (let i = 0; i < sampleCount; i += 1) {
    const rankIdx = Math.min(
      sortedByEnding.length - 1,
      Math.round(((i + 0.5) / sampleCount) * (sortedByEnding.length - 1)),
    );
    samplePathsReal.push(sortedByEnding[rankIdx].realPath);
    samplePathsNominal.push(sortedByEnding[rankIdx].nomPath);
  }
  return { samplePathsReal, samplePathsNominal };
}

export function runMonteCarloSimulation(
  fireDoc: FireDocument,
  startingPortfolio: number,
  settings: FireModelingSettings,
  derivedMix: DerivedPortfolioMix,
  baseYear: number,
): MonteCarloSummary {
  const schedule = buildAnnualCashflowSchedule(fireDoc, baseYear);
  const {
    slots,
    fiTargetToday,
    currentAge,
    lifeExpectancyAge,
    inflationMeanPct,
  } = schedule;
  const yearsCount = slots.length;
  const trialCount = Math.min(
    10000,
    Math.max(100, Math.round(settings.trialCount || 1000)),
  );
  const startBal = Math.max(0, startingPortfolio);

  const weights = resolveEffectiveWeights(settings, derivedMix);
  const wEq = weights.equityPct / 100;
  const wBond = weights.bondPct / 100;
  const wCash = weights.cashPct / 100;

  const corr = Math.max(-0.95, Math.min(0.95, settings.equityBondCorr));
  const infMean = inflationMeanPct / 100;
  const expectedNominalReturnPct =
    wEq * settings.equityMeanPct +
    wBond * settings.bondMeanPct +
    wCash * settings.cashMeanPct;
  const expectedRealReturnPct =
    ((1 + expectedNominalReturnPct / 100) / Math.max(0.5, 1 + infMean) - 1) *
    100;

  const varEq = (wEq * settings.equityStdDevPct) ** 2;
  const varBond = (wBond * settings.bondStdDevPct) ** 2;
  const varCash = (wCash * settings.cashStdDevPct) ** 2;
  const covEqBond =
    2 * wEq * wBond * corr * settings.equityStdDevPct * settings.bondStdDevPct;
  const estimatedPortfolioVolPct = Math.sqrt(
    Math.max(0, varEq + varBond + varCash + covEqBond),
  );

  const nextNormal = createStandardNormalSampler(
    createMulberry32(settings.seed || DEFAULT_FIRE_MODELING_SETTINGS.seed),
  );
  const buffers = {
    realBalancesByYear: Array.from(
      { length: yearsCount },
      () => new Array<number>(trialCount),
    ),
    nomBalancesByYear: Array.from(
      { length: yearsCount },
      () => new Array<number>(trialCount),
    ),
    fiTargetNomByYear: Array.from(
      { length: yearsCount },
      () => new Array<number>(trialCount),
    ),
    aliveCountByYear: new Array<number>(yearsCount).fill(0),
  };

  const mcParams: MonteCarloParams = {
    wEq,
    wBond,
    wCash,
    corr,
    corrComplement: Math.sqrt(Math.max(0, 1 - corr * corr)),
    infMean,
    infStd: Math.max(0, settings.inflationStdDevPct) / 100,
    settings,
  };

  const fiReachedNow = fiTargetToday > 0 && startBal >= fiTargetToday;
  const trialMeta = Array.from({ length: trialCount }, (_, t) =>
    runSingleMonteCarloTrial(
      t,
      startBal,
      baseYear,
      currentAge,
      fiTargetToday,
      fiReachedNow,
      slots,
      mcParams,
      nextNormal,
      buffers,
    ),
  );

  const yearlyPercentiles = buildModelingYearlyPercentiles(
    slots,
    buffers.realBalancesByYear,
    buffers.nomBalancesByYear,
    buffers.fiTargetNomByYear,
    buffers.aliveCountByYear,
    trialCount,
  );

  const survivedCount = trialMeta.filter((m) => m.survived).length;
  const fiAchievers = trialMeta.filter((m) => m.fiYear !== null);
  const fiYears = computeRoundedQuantileTriple(
    fiAchievers
      .flatMap((m) => (m.fiYear !== null ? [m.fiYear] : []))
      .sort((a, b) => a - b),
  );
  const fiAges = computeRoundedQuantileTriple(
    fiAchievers
      .flatMap((m) => (m.fiAge !== null ? [m.fiAge] : []))
      .sort((a, b) => a - b),
  );
  const { samplePathsReal, samplePathsNominal } = pickSampleModelingPaths(
    trialMeta,
    trialCount,
  );
  const lastPct = yearlyPercentiles[yearlyPercentiles.length - 1];

  return {
    trialCount,
    horizonAge: lifeExpectancyAge,
    horizonYear: slots[slots.length - 1]?.year ?? baseYear,
    successRatePct: (survivedCount / trialCount) * 100,
    survivedCount,
    failedCount: trialCount - survivedCount,
    fiSuccessRatePct: (fiAchievers.length / trialCount) * 100,
    fiReachedNow,
    fiYearP10: fiYears.p10,
    fiYearMedian: fiYears.p50,
    fiYearP90: fiYears.p90,
    fiAgeP10: fiAges.p10,
    fiAgeMedian: fiAges.p50,
    fiAgeP90: fiAges.p90,
    medianTerminalReal: lastPct?.p50Real ?? startBal,
    p10TerminalReal: lastPct?.p10Real ?? startBal,
    p90TerminalReal: lastPct?.p90Real ?? startBal,
    medianTerminalNominal: lastPct?.p50Nominal ?? startBal,
    p10TerminalNominal: lastPct?.p10Nominal ?? startBal,
    p90TerminalNominal: lastPct?.p90Nominal ?? startBal,
    expectedNominalReturnPct,
    expectedRealReturnPct,
    estimatedPortfolioVolPct,
    yearlyPercentiles,
    samplePathsReal,
    samplePathsNominal,
  };
}

export interface HistoricalCohortResult {
  startYear: number;
  endCalendarYear: number;
  isWrapped: boolean;
  survived: boolean;
  depletionAge: number | null;
  depletionYear: number | null;
  fiYear: number | null;
  fiAge: number | null;
  endingReal: number;
  endingNominal: number;
  first5YrRealCagrPct: number;
  first5YrRealReturns: Array<{ year: number; returnPct: number }>;
  notableEventLabel: string | null;
  notableEventShort: string | null;
  realPath: number[];
  nominalPath: number[];
}

export interface HistoricalBacktestSummary {
  horizonYears: number;
  horizonAge: number;
  horizonYear: number;
  totalCohorts: number;
  fullCohortsCount: number;
  wrappedCohortsCount: number;
  wrapActive: boolean;
  survivedCount: number;
  failedCount: number;
  successRatePct: number;
  fiSuccessRatePct: number;
  fiReachedNow: boolean;
  fiYearP10: number | null;
  fiYearMedian: number | null;
  fiYearP90: number | null;
  medianEndingReal: number;
  p10EndingReal: number;
  worstCohort: HistoricalCohortResult | null;
  medianCohort: HistoricalCohortResult | null;
  bestCohort: HistoricalCohortResult | null;
  yearlyPercentiles: ModelingYearPercentile[];
  cohorts: HistoricalCohortResult[];
}

function computeHistoricalMarketRealReturn(
  m: (typeof HISTORICAL_MARKET_YEARS)[number],
  wEq: number,
  wBond: number,
  wCash: number,
): { realRet: number; infStep: number } {
  const nomRet =
    wEq * (m.equityPct / 100) +
    wBond * (m.bondPct / 100) +
    wCash * (m.cashPct / 100);
  const infStep = Math.max(0.5, 1 + m.inflationPct / 100);
  return { realRet: (1 + nomRet) / infStep - 1, infStep };
}

function advanceCohortYearStep(
  balReal: number,
  depleted: boolean,
  slot: AnnualCashflowSlot,
  cumInflation: number,
  realRet: number,
): {
  balReal: number;
  depleted: boolean;
  newlyDepleted: boolean;
} {
  if (depleted) {
    return { balReal: 0, depleted: true, newlyDepleted: false };
  }
  const fixedFlowReal =
    cumInflation > 0 ? slot.fixedNominalNetFlow / cumInflation : 0;
  const step = advanceBalanceYear(
    balReal,
    slot.indexedNetFlowReal + fixedFlowReal,
    realRet,
  );
  return {
    balReal: step.balReal,
    depleted: step.depleted,
    newlyDepleted: step.depleted,
  };
}

function recordHistoricalCohortYearBuffers(
  buffers: {
    realBalancesByYear: number[][];
    nomBalancesByYear: number[][];
    fiTargetNomByYear: number[][];
  },
  yearIndex: number,
  balReal: number,
  balNom: number,
  fiTargetNom: number,
  realPath: number[],
  nominalPath: number[],
): void {
  realPath[yearIndex] = balReal;
  nominalPath[yearIndex] = balNom;
  buffers.realBalancesByYear[yearIndex].push(balReal);
  buffers.nomBalancesByYear[yearIndex].push(balNom);
  buffers.fiTargetNomByYear[yearIndex].push(fiTargetNom);
}

function buildHistoricalCohortResult(params: {
  startIdx: number;
  startYear: number;
  horizonYears: number;
  historyLen: number;
  startBal: number;
  balReal: number;
  depleted: boolean;
  depletionAge: number | null;
  depletionYear: number | null;
  fiYear: number | null;
  fiAge: number | null;
  first5Window: number;
  first5Compounded: number;
  first5YrRealReturns: Array<{ year: number; returnPct: number }>;
  notable: (typeof NOTABLE_HISTORICAL_EVENTS)[number] | undefined;
  realPath: number[];
  nominalPath: number[];
}): HistoricalCohortResult {
  const {
    startIdx,
    startYear,
    horizonYears,
    historyLen,
    startBal,
    balReal,
    depleted,
    depletionAge,
    depletionYear,
    fiYear,
    fiAge,
    first5Window,
    first5Compounded,
    first5YrRealReturns,
    notable,
    realPath,
    nominalPath,
  } = params;
  return {
    startYear,
    endCalendarYear: startYear + horizonYears - 1,
    isWrapped: startIdx + horizonYears > historyLen,
    survived: !depleted,
    depletionAge,
    depletionYear,
    fiYear,
    fiAge,
    endingReal: balReal,
    endingNominal: nominalPath[nominalPath.length - 1] ?? startBal,
    first5YrRealCagrPct:
      first5Window > 0 ? (first5Compounded ** (1 / first5Window) - 1) * 100 : 0,
    first5YrRealReturns,
    notableEventLabel: notable?.label ?? null,
    notableEventShort: notable?.shortLabel ?? null,
    realPath,
    nominalPath,
  };
}

function evaluateSingleHistoricalCohort(params: {
  startIdx: number;
  startBal: number;
  baseYear: number;
  currentAge: number;
  fiTargetToday: number;
  fiReachedNow: boolean;
  slots: AnnualCashflowSlot[];
  wEq: number;
  wBond: number;
  wCash: number;
  notableMap: Map<number, (typeof NOTABLE_HISTORICAL_EVENTS)[number]>;
  buffers: {
    realBalancesByYear: number[][];
    nomBalancesByYear: number[][];
    fiTargetNomByYear: number[][];
    aliveByYear: number[];
  };
}): HistoricalCohortResult {
  const {
    startIdx,
    startBal,
    baseYear,
    currentAge,
    fiTargetToday,
    fiReachedNow,
    slots,
    wEq,
    wBond,
    wCash,
    notableMap,
    buffers,
  } = params;
  const history = HISTORICAL_MARKET_YEARS;
  const historyLen = history.length;
  const horizonYears = Math.max(1, slots.length);
  const startYear = history[startIdx].year;

  let balReal = startBal;
  let cumInflation = 1;
  let depleted = false;
  let depletionAge: number | null = null;
  let depletionYear: number | null = null;
  let fiYear: number | null = fiReachedNow ? baseYear : null;
  let fiAge: number | null = fiReachedNow ? currentAge : null;
  let first5Compounded = 1;
  const first5Window = Math.min(5, horizonYears);
  const first5YrRealReturns: Array<{ year: number; returnPct: number }> = [];
  const realPath = new Array<number>(horizonYears);
  const nominalPath = new Array<number>(horizonYears);

  for (let y = 0; y < horizonYears; y += 1) {
    const m = history[(startIdx + y) % historyLen];
    const slot = slots[y];
    const { realRet, infStep } = computeHistoricalMarketRealReturn(
      m,
      wEq,
      wBond,
      wCash,
    );
    cumInflation = y === 0 ? infStep : cumInflation * infStep;

    if (y < first5Window) {
      first5Compounded *= Math.max(0.05, 1 + realRet);
      first5YrRealReturns.push({ year: m.year, returnPct: realRet * 100 });
    }

    const step = advanceCohortYearStep(
      balReal,
      depleted,
      slot,
      cumInflation,
      realRet,
    );
    balReal = step.balReal;
    depleted = step.depleted;
    if (step.newlyDepleted) {
      depletionAge = slot.age;
      depletionYear = slot.year;
    } else if (!depleted) {
      buffers.aliveByYear[y] += 1;
    }

    recordHistoricalCohortYearBuffers(
      buffers,
      y,
      balReal,
      balReal * cumInflation,
      fiTargetToday * cumInflation,
      realPath,
      nominalPath,
    );

    if (fiYear === null && fiTargetToday > 0 && balReal >= fiTargetToday) {
      fiYear = slot.year;
      fiAge = slot.age;
    }
  }

  return buildHistoricalCohortResult({
    startIdx,
    startYear,
    horizonYears,
    historyLen,
    startBal,
    balReal,
    depleted,
    depletionAge,
    depletionYear,
    fiYear,
    fiAge,
    first5Window,
    first5Compounded,
    first5YrRealReturns,
    notable: notableMap.get(startYear),
    realPath,
    nominalPath,
  });
}

export function runHistoricalBacktest(
  fireDoc: FireDocument,
  startingPortfolio: number,
  settings: FireModelingSettings,
  derivedMix: DerivedPortfolioMix,
  baseYear: number,
): HistoricalBacktestSummary {
  const schedule = buildAnnualCashflowSchedule(fireDoc, baseYear);
  const { slots, fiTargetToday, currentAge, lifeExpectancyAge } = schedule;
  const horizonYears = Math.max(1, slots.length);
  const startBal = Math.max(0, startingPortfolio);

  const weights = resolveEffectiveWeights(settings, derivedMix);
  const wEq = weights.equityPct / 100;
  const wBond = weights.bondPct / 100;
  const wCash = weights.cashPct / 100;

  const historyLen = HISTORICAL_MARKET_YEARS.length;
  const notableMap = new Map(
    NOTABLE_HISTORICAL_EVENTS.map((e) => [e.startYear, e]),
  );
  const fiReachedNow = fiTargetToday > 0 && startBal >= fiTargetToday;

  const fullStartLimit = historyLen - horizonYears;
  const wrapActive = settings.wrapHistoricalPeriods || fullStartLimit < 0;
  const maxStartIdx = wrapActive ? historyLen - 1 : fullStartLimit;

  const buffers = {
    realBalancesByYear: Array.from({ length: horizonYears }, () => []),
    nomBalancesByYear: Array.from({ length: horizonYears }, () => []),
    fiTargetNomByYear: Array.from({ length: horizonYears }, () => []),
    aliveByYear: new Array<number>(horizonYears).fill(0),
  };

  const cohorts: HistoricalCohortResult[] = [];
  for (let startIdx = 0; startIdx <= maxStartIdx; startIdx += 1) {
    cohorts.push(
      evaluateSingleHistoricalCohort({
        startIdx,
        startBal,
        baseYear,
        currentAge,
        fiTargetToday,
        fiReachedNow,
        slots,
        wEq,
        wBond,
        wCash,
        notableMap,
        buffers,
      }),
    );
  }

  const totalCohorts = cohorts.length;
  const fullCohortsCount = cohorts.filter((c) => !c.isWrapped).length;
  const survivedCount = cohorts.filter((c) => c.survived).length;
  const fiAchievers = cohorts.filter((c) => c.fiYear !== null);
  const fiYears = computeRoundedQuantileTriple(
    fiAchievers
      .flatMap((c) => (c.fiYear !== null ? [c.fiYear] : []))
      .sort((a, b) => a - b),
  );

  const yearlyPercentiles = buildModelingYearlyPercentiles(
    slots,
    buffers.realBalancesByYear,
    buffers.nomBalancesByYear,
    buffers.fiTargetNomByYear,
    buffers.aliveByYear,
    totalCohorts,
  );

  const sortedCohorts = [...cohorts].sort(
    (a, b) =>
      a.endingReal - b.endingReal ||
      (a.depletionAge ?? 999) - (b.depletionAge ?? 999),
  );
  const lastPct = yearlyPercentiles[yearlyPercentiles.length - 1];

  return {
    horizonYears,
    horizonAge: lifeExpectancyAge,
    horizonYear: slots[slots.length - 1]?.year ?? baseYear,
    totalCohorts,
    fullCohortsCount,
    wrappedCohortsCount: totalCohorts - fullCohortsCount,
    wrapActive,
    survivedCount,
    failedCount: totalCohorts - survivedCount,
    successRatePct: totalCohorts > 0 ? (survivedCount / totalCohorts) * 100 : 0,
    fiSuccessRatePct:
      totalCohorts > 0 ? (fiAchievers.length / totalCohorts) * 100 : 0,
    fiReachedNow,
    fiYearP10: fiYears.p10,
    fiYearMedian: fiYears.p50,
    fiYearP90: fiYears.p90,
    medianEndingReal: lastPct?.p50Real ?? startBal,
    p10EndingReal: lastPct?.p10Real ?? startBal,
    worstCohort: sortedCohorts[0] ?? null,
    medianCohort:
      sortedCohorts.length > 0
        ? sortedCohorts[Math.floor(sortedCohorts.length / 2)]
        : null,
    bestCohort: sortedCohorts[sortedCohorts.length - 1] ?? null,
    yearlyPercentiles,
    cohorts,
  };
}

export interface TrinitySummary {
  swrPct: number;
  fiTargetToday: number;
  annualRetirementNeedToday: number;
  currentCoveragePct: number;
  currentMaxWithdrawal: number;
  targetRetirementAge: number;
  retirementPortfolioReal: number;
  retirementSwrCapacity: number;
  retirementCoveragePct: number;
  impliedSwrAtRetirementPct: number | null;
  passesRuleAtRetirement: boolean;
  retirementSpanYears: number;
  historicalBenchmarkSuccessPct: number;
  historicalBenchmarkSurvived: number;
  historicalBenchmarkTotal: number;
  actualImpliedSuccessPct: number;
}

function evaluateTrinityHistoricalRate(
  withdrawalRate: number,
  spanYears: number,
  wEq: number,
  wBond: number,
  wCash: number,
  wrapPeriods: boolean,
): { successPct: number; survived: number; total: number } {
  if (withdrawalRate <= 0) {
    return {
      successPct: 100,
      survived: HISTORICAL_MARKET_YEARS.length,
      total: HISTORICAL_MARKET_YEARS.length,
    };
  }
  const history = HISTORICAL_MARKET_YEARS;
  const historyLen = history.length;
  const fullLimit = historyLen - spanYears;
  const canDoFullOnly = fullLimit >= 0;
  const wrapActive = wrapPeriods || !canDoFullOnly;
  const maxStartIdx = wrapActive ? historyLen - 1 : fullLimit;

  let survived = 0;
  let total = 0;

  for (let startIdx = 0; startIdx <= maxStartIdx; startIdx += 1) {
    total += 1;
    let bal = 1.0;
    let depleted = false;

    for (let y = 0; y < spanYears; y += 1) {
      const m = history[(startIdx + y) % historyLen];
      const nomRet =
        wEq * (m.equityPct / 100) +
        wBond * (m.bondPct / 100) +
        wCash * (m.cashPct / 100);
      const inf = m.inflationPct / 100;
      const realRet = (1 + nomRet) / Math.max(0.5, 1 + inf) - 1;
      const effBase = Math.max(0, bal - withdrawalRate * 0.5);
      bal = bal - withdrawalRate + effBase * realRet;
      if (bal <= 0) {
        depleted = true;
        break;
      }
    }

    if (!depleted) survived += 1;
  }

  return {
    successPct: total > 0 ? (survived / total) * 100 : 0,
    survived,
    total,
  };
}

export function computeTrinitySummary(
  effectiveAssumptions: FireAssumptions,
  startingPortfolio: number,
  retirementPortfolioReal: number,
  fiTargetToday: number,
  settings: FireModelingSettings,
  derivedMix: DerivedPortfolioMix,
): TrinitySummary {
  const swrPct = Math.max(0.5, effectiveAssumptions.safeWithdrawalRatePct);
  const swr = swrPct / 100;
  const annualRetirementNeedToday =
    computeRetirementNeedToday(effectiveAssumptions).totalNeedToday;

  const safeStart = Math.max(0, startingPortfolio);
  const safeRetireBal = Math.max(0, retirementPortfolioReal);
  const currentMaxWithdrawal = safeStart * swr;
  const currentCoveragePct =
    fiTargetToday > 0 ? (safeStart / fiTargetToday) * 100 : 100;

  const retirementSwrCapacity = safeRetireBal * swr;
  const retirementCoveragePct =
    fiTargetToday > 0 ? (safeRetireBal / fiTargetToday) * 100 : 100;
  const impliedSwrAtRetirementPct =
    annualRetirementNeedToday <= 0
      ? 0
      : safeRetireBal > 0
        ? (annualRetirementNeedToday / safeRetireBal) * 100
        : null;

  const passesRuleAtRetirement =
    fiTargetToday <= 0 ||
    safeStart >= fiTargetToday ||
    safeRetireBal >= fiTargetToday;

  const targetRetirementAge = Math.round(
    effectiveAssumptions.targetRetirementAge,
  );
  const horizonAge = Math.max(
    targetRetirementAge,
    Math.round(effectiveAssumptions.lifeExpectancyAge),
  );
  const retirementSpanYears = Math.max(1, horizonAge - targetRetirementAge + 1);

  const weights = resolveEffectiveWeights(settings, derivedMix);
  const wEq = weights.equityPct / 100;
  const wBond = weights.bondPct / 100;
  const wCash = weights.cashPct / 100;

  const benchmark = evaluateTrinityHistoricalRate(
    swr,
    retirementSpanYears,
    wEq,
    wBond,
    wCash,
    settings.wrapHistoricalPeriods,
  );

  const actualRate =
    annualRetirementNeedToday <= 0
      ? 0
      : safeRetireBal > 0
        ? annualRetirementNeedToday / safeRetireBal
        : 1;
  const actualEval =
    Math.abs(actualRate - swr) < 1e-5
      ? benchmark
      : evaluateTrinityHistoricalRate(
          actualRate,
          retirementSpanYears,
          wEq,
          wBond,
          wCash,
          settings.wrapHistoricalPeriods,
        );

  return {
    swrPct,
    fiTargetToday,
    annualRetirementNeedToday,
    currentCoveragePct,
    currentMaxWithdrawal,
    targetRetirementAge,
    retirementPortfolioReal: safeRetireBal,
    retirementSwrCapacity,
    retirementCoveragePct,
    impliedSwrAtRetirementPct,
    passesRuleAtRetirement,
    retirementSpanYears,
    historicalBenchmarkSuccessPct: benchmark.successPct,
    historicalBenchmarkSurvived: benchmark.survived,
    historicalBenchmarkTotal: benchmark.total,
    actualImpliedSuccessPct: actualEval.successPct,
  };
}
