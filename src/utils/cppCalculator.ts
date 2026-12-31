/**
 * Canada Pension Plan (R.S.C., 1985, c. C-8) statutory retirement pension calculator.
 * Models Base CPP (25%), First Additional CPP (+8.333% phased 2019–2023),
 * Second Additional CPP / CPP2 (33.333% on earnings between YMPE and YAMPE, 2024+),
 * Child-Rearing Dropout (s. 49(d)), General 17% Dropout (s. 49(e)),
 * Post-65 exclusion of low/zero-earning months (s. 49(b)(iii)),
 * and Early/Delayed Actuarial Adjustments (-0.6%/mo < 65, +0.7%/mo > 65).
 */

export const CPP_CURRENT_YEAR = 2026;
export const CPP_2026_YMPE = 74600;
export const CPP_2026_YAMPE = 85000;
/** 5-year average YMPE ending in 2026: (64900 + 66600 + 68500 + 71300 + 74600) / 5 */
export const CPP_2026_AYMPE = 69180;
export const CPP_2026_YBE = 3500;

/** Historical Year's Maximum Pensionable Earnings (YMPE) from 1966 to 2026 */
export const HISTORICAL_YMPE: Record<number, number> = {
  1966: 5000,
  1967: 5000,
  1968: 5100,
  1969: 5200,
  1970: 5300,
  1971: 5400,
  1972: 5500,
  1973: 5600,
  1974: 6600,
  1975: 7400,
  1976: 8300,
  1977: 9300,
  1978: 10400,
  1979: 11700,
  1980: 13100,
  1981: 14700,
  1982: 16500,
  1983: 18500,
  1984: 20800,
  1985: 23400,
  1986: 25800,
  1987: 25900,
  1988: 26500,
  1989: 27700,
  1990: 28900,
  1991: 30500,
  1992: 32200,
  1993: 33400,
  1994: 34400,
  1995: 34900,
  1996: 35400,
  1997: 35800,
  1998: 36900,
  1999: 37400,
  2000: 37600,
  2001: 38300,
  2002: 39100,
  2003: 39700,
  2004: 40500,
  2005: 41100,
  2006: 42100,
  2007: 43700,
  2008: 44900,
  2009: 46300,
  2010: 47200,
  2011: 48300,
  2012: 50100,
  2013: 51100,
  2014: 52500,
  2015: 53600,
  2016: 54900,
  2017: 55300,
  2018: 55900,
  2019: 57400,
  2020: 58700,
  2021: 61600,
  2022: 64900,
  2023: 66600,
  2024: 68500,
  2025: 71300,
  2026: 74600,
};

/** Year's Additional Maximum Pensionable Earnings (YAMPE / CPP2 ceiling) */
export function getYampeForYear(year: number): number {
  if (year < 2024) return getYmpeForYear(year);
  if (year === 2024) return 73200; // ~7% above 2024 YMPE
  if (year === 2025) return 81200; // ~14% above 2025 YMPE
  if (year === 2026) return 85000; // ~14% above 2026 YMPE
  // Future years expressed in constant 2026 dollars (~14% above YMPE)
  return CPP_2026_YAMPE;
}

export function getYmpeForYear(year: number): number {
  if (year <= 1966) return 5000;
  if (HISTORICAL_YMPE[year] !== undefined) return HISTORICAL_YMPE[year];
  // Future years expressed in constant 2026 dollars
  return CPP_2026_YMPE;
}

/** First Additional CPP phase-in factor (15% in 2019 -> 100% in 2023+) */
export function getFirstAdditionalWeight(year: number): number {
  if (year < 2019) return 0;
  if (year === 2019) return 0.15;
  if (year === 2020) return 0.3;
  if (year === 2021) return 0.5;
  if (year === 2022) return 0.75;
  return 1.0;
}

export type CppEarningsBasis = "todays_dollars" | "historical_dollars";

export interface CppAnnualYearInput {
  year: number;
  age: number;
  earnings: number;
}

export interface CppYearEvaluation {
  year: number;
  age: number;
  earnings: number;
  ympe: number;
  yampe: number;
  /** Ratio 0..1 of Tier 1 pensionable earnings to that year's YMPE */
  tier1Ratio: number;
  /** Ratio 0..0.14 of Tier 2 earnings (between YMPE and YAMPE) relative to YMPE */
  tier2Ratio: number;
  firstAddWeight: number;
  isPost65: boolean;
  /** Whether this year fell into the 17% low-earnings dropout (or post-65 exclusion) for Base CPP */
  isDroppedBase: boolean;
}

export interface CppCalculationInput {
  birthYear: number;
  cppStartAge: number;
  childRearingYears: number;
  earningsBasis: CppEarningsBasis;
  /** Annual earnings keyed by calendar year (covers ages 18 through 69) */
  earningsByYear: Record<number, number>;
}

export interface CppCalculationResult {
  cppStartAge: number;
  startYear: number;
  actuarialAdjustmentPct: number;
  actuarialMultiplier: number;
  totalContributoryMonthsBase: number;
  childRearingMonthsDropped: number;
  generalDropoutMonths: number;
  keptBaseMonths: number;
  workingYearsCount: number;
  zeroYearsBeforeStart: number;
  avgBaseRatio: number;
  baseMonthlyBeforeAdj: number;
  firstAdditionalMonthlyBeforeAdj: number;
  secondAdditionalMonthlyBeforeAdj: number;
  unreducedMonthlyAt65Equiv: number;
  adjustedMonthly: number;
  adjustedAnnual: number;
  maxPossibleMonthlyForAge: number;
  pctOfMaxForAge: number;
  yearEvaluations: CppYearEvaluation[];
}

export interface CppAgeComparisonRow {
  age: number;
  year: number;
  monthly: number;
  annual: number;
  actuarialAdjustmentPct: number;
  baseMonthlyBeforeAdj: number;
  enhancedMonthlyBeforeAdj: number;
  /** Age at which cumulative payout catches up to taking CPP at age 60 (null if age <= 60) */
  breakevenVs60Age: number | null;
  /** Age at which cumulative payout catches up to taking CPP at age 65 (null if age <= 65) */
  breakevenVs65Age: number | null;
}

export function getActuarialAdjustmentPct(cppStartAge: number): number {
  const clampedAge = Math.min(70, Math.max(60, Math.round(cppStartAge)));
  const monthsDiff = (clampedAge - 65) * 12;
  if (monthsDiff < 0) {
    return monthsDiff * 0.6; // -0.6% per month before 65 (e.g. -36% at 60)
  }
  if (monthsDiff > 0) {
    return monthsDiff * 0.7; // +0.7% per month after 65 (e.g. +42% at 70)
  }
  return 0;
}

export function generateDefaultCareerEarnings(params: {
  birthYear: number;
  workStartAge: number;
  stopWorkingAge: number;
  annualEarnings: number;
}): Record<number, number> {
  const startAge = Math.min(69, Math.max(18, Math.round(params.workStartAge)));
  const stopAge = Math.min(
    70,
    Math.max(startAge, Math.round(params.stopWorkingAge)),
  );
  const cleanEarnings = Math.max(0, Math.round(params.annualEarnings));
  const map: Record<number, number> = {};
  for (let age = 18; age <= 69; age += 1) {
    const year = params.birthYear + age;
    if (year < 1966) continue;
    // Working years run from workStartAge up to the year before stopWorkingAge
    const isWorking = age >= startAge && age < stopAge;
    map[year] = isWorking ? cleanEarnings : 0;
  }
  return map;
}

interface CppRawSlot {
  year: number;
  age: number;
  earnings: number;
  ympe: number;
  yampe: number;
  tier1Ratio: number;
  tier2Ratio: number;
  firstAddWeight: number;
  isPost65: boolean;
}

const MAX_BASE_MONTHLY_2026 = (0.25 * CPP_2026_AYMPE) / 12;

function resolveEffectiveCeilings(
  year: number,
  earningsBasis: CppEarningsBasis,
): { ympe: number; yampe: number; effectiveYbe: number } {
  const isHistoricalCurrent =
    earningsBasis === "historical_dollars" && year <= CPP_CURRENT_YEAR;
  const ympe = isHistoricalCurrent ? getYmpeForYear(year) : CPP_2026_YMPE;
  const yampe = isHistoricalCurrent ? getYampeForYear(year) : CPP_2026_YAMPE;
  const effectiveYbe = isHistoricalCurrent
    ? Math.min(CPP_2026_YBE, Math.round(ympe * 0.05))
    : CPP_2026_YBE;
  return { ympe, yampe, effectiveYbe };
}

function buildCppRawSlotForYear(
  input: CppCalculationInput,
  year: number,
  age: number,
): CppRawSlot {
  const rawEarnings = Math.max(0, Number(input.earningsByYear[year] ?? 0) || 0);
  const { ympe, yampe, effectiveYbe } = resolveEffectiveCeilings(
    year,
    input.earningsBasis,
  );
  const pensionable = rawEarnings >= effectiveYbe ? rawEarnings : 0;
  const tier1Ratio = ympe > 0 ? Math.min(1, pensionable / ympe) : 0;
  const tier2CapRatio = ympe > 0 && yampe > ympe ? (yampe - ympe) / ympe : 0;
  const tier2Ratio =
    year >= 2024 && ympe > 0 && pensionable > ympe
      ? Math.min(tier2CapRatio, (pensionable - ympe) / ympe)
      : 0;
  const isHistorical = input.earningsBasis === "historical_dollars";

  return {
    year,
    age,
    earnings: rawEarnings,
    ympe: isHistorical ? getYmpeForYear(year) : CPP_2026_YMPE,
    yampe: isHistorical ? getYampeForYear(year) : CPP_2026_YAMPE,
    tier1Ratio,
    tier2Ratio,
    firstAddWeight: getFirstAdditionalWeight(year),
    isPost65: age >= 65,
  };
}

function buildCppRawSlots(
  input: CppCalculationInput,
  birthYear: number,
  cppStartAge: number,
): CppRawSlot[] {
  const rawSlots: CppRawSlot[] = [];

  for (let age = 18; age < cppStartAge; age += 1) {
    const year = birthYear + age;
    if (year < 1966) continue;
    rawSlots.push(buildCppRawSlotForYear(input, year, age));
  }

  return rawSlots;
}

function dropLowestMonths(
  sortedIndices: number[],
  keptMonthsPerSlot: number[],
  monthsToDrop: number,
): void {
  let remaining = monthsToDrop;
  for (const idx of sortedIndices) {
    if (remaining <= 0) break;
    if (keptMonthsPerSlot[idx] <= 0) continue;
    const drop = Math.min(keptMonthsPerSlot[idx], remaining);
    keptMonthsPerSlot[idx] -= drop;
    remaining -= drop;
  }
}

function findLowestKeptPre65Slot(
  rawSlots: CppRawSlot[],
  pre65Indices: number[],
  keptMonthsPerSlot: number[],
): { index: number; ratio: number } {
  let lowestIdx = -1;
  let lowestRatio = Infinity;
  for (const preIdx of pre65Indices) {
    if (
      keptMonthsPerSlot[preIdx] > 0 &&
      rawSlots[preIdx].tier1Ratio < lowestRatio
    ) {
      lowestRatio = rawSlots[preIdx].tier1Ratio;
      lowestIdx = preIdx;
    }
  }
  return { index: lowestIdx, ratio: lowestRatio };
}

function applyPost65Substitutions(
  rawSlots: CppRawSlot[],
  pre65Indices: number[],
  post65Indices: number[],
  keptMonthsPerSlot: number[],
): void {
  if (post65Indices.length === 0) return;

  const post65Desc = post65Indices
    .filter((idx) => rawSlots[idx].tier1Ratio > 0)
    .sort((a, b) => rawSlots[b].tier1Ratio - rawSlots[a].tier1Ratio);

  for (const pIdx of post65Desc) {
    let availablePostMonths = 12;
    while (availablePostMonths > 0) {
      const lowest = findLowestKeptPre65Slot(
        rawSlots,
        pre65Indices,
        keptMonthsPerSlot,
      );
      if (lowest.index < 0 || rawSlots[pIdx].tier1Ratio <= lowest.ratio) break;

      const swapMonths = Math.min(
        availablePostMonths,
        keptMonthsPerSlot[lowest.index],
      );
      keptMonthsPerSlot[lowest.index] -= swapMonths;
      keptMonthsPerSlot[pIdx] += swapMonths;
      availablePostMonths -= swapMonths;
    }
  }
}

function computeBaseCppMetrics(
  rawSlots: CppRawSlot[],
  childRearingYears: number,
): {
  pre65TotalMonths: number;
  crdoMonths: number;
  generalDropoutMonths: number;
  keptBaseMonths: number;
  avgBaseRatio: number;
  baseMonthlyBeforeAdj: number;
  keptMonthsPerSlot: number[];
} {
  const pre65Indices = rawSlots
    .map((s, idx) => (!s.isPost65 ? idx : -1))
    .filter((idx) => idx >= 0);
  const post65Indices = rawSlots
    .map((s, idx) => (s.isPost65 ? idx : -1))
    .filter((idx) => idx >= 0);

  const pre65TotalMonths = pre65Indices.length * 12;
  const maxDroppable = Math.max(0, pre65TotalMonths - 120);
  const crdoMonths = Math.min(
    Math.max(0, Math.round(childRearingYears * 12)),
    maxDroppable,
  );

  const pre65SortedAsc = [...pre65Indices].sort(
    (a, b) => rawSlots[a].tier1Ratio - rawSlots[b].tier1Ratio || a - b,
  );
  const keptMonthsPerSlot = rawSlots.map((s) => (s.isPost65 ? 0 : 12));

  dropLowestMonths(pre65SortedAsc, keptMonthsPerSlot, crdoMonths);

  const remainingPre65Months = pre65TotalMonths - crdoMonths;
  const generalDropoutMonths = Math.min(
    Math.floor(remainingPre65Months * 0.17),
    Math.max(0, remainingPre65Months - 120),
  );
  dropLowestMonths(pre65SortedAsc, keptMonthsPerSlot, generalDropoutMonths);
  applyPost65Substitutions(
    rawSlots,
    pre65Indices,
    post65Indices,
    keptMonthsPerSlot,
  );

  let keptBaseMonths = 0;
  let keptRatioMonthSum = 0;
  for (let i = 0; i < rawSlots.length; i += 1) {
    const m = keptMonthsPerSlot[i];
    if (m > 0) {
      keptBaseMonths += m;
      keptRatioMonthSum += m * rawSlots[i].tier1Ratio;
    }
  }

  const avgBaseRatio =
    keptBaseMonths > 0 ? keptRatioMonthSum / keptBaseMonths : 0;
  return {
    pre65TotalMonths,
    crdoMonths,
    generalDropoutMonths,
    keptBaseMonths,
    avgBaseRatio,
    baseMonthlyBeforeAdj: MAX_BASE_MONTHLY_2026 * avgBaseRatio,
    keptMonthsPerSlot,
  };
}

function pushRepeatedMonths(target: number[], value: number): void {
  for (let m = 0; m < 12; m += 1) {
    target.push(value);
  }
}

function computeEnhancedCppMonthly(rawSlots: CppRawSlot[]): {
  firstAdditionalMonthlyBeforeAdj: number;
  secondAdditionalMonthlyBeforeAdj: number;
} {
  const firstAddMonthlyValues: number[] = [];
  const secondAddMonthlyValues: number[] = [];

  for (const slot of rawSlots) {
    if (slot.firstAddWeight > 0 && slot.tier1Ratio > 0) {
      pushRepeatedMonths(
        firstAddMonthlyValues,
        slot.tier1Ratio * slot.firstAddWeight,
      );
    }
    if (slot.year >= 2024 && slot.tier2Ratio > 0) {
      pushRepeatedMonths(secondAddMonthlyValues, slot.tier2Ratio);
    }
  }

  firstAddMonthlyValues.sort((a, b) => b - a);
  secondAddMonthlyValues.sort((a, b) => b - a);

  const firstAddSum480 = firstAddMonthlyValues
    .slice(0, 480)
    .reduce((s, v) => s + v, 0);
  const secondAddSum480 = secondAddMonthlyValues
    .slice(0, 480)
    .reduce((s, v) => s + v, 0);

  return {
    firstAdditionalMonthlyBeforeAdj:
      (CPP_2026_AYMPE / 12 / 12) * (firstAddSum480 / 480),
    secondAdditionalMonthlyBeforeAdj:
      (CPP_2026_AYMPE / 12 / 3) * (secondAddSum480 / 480),
  };
}

function getMaxSecondTierRatioForYear(year: number): number {
  if (year < 2024) return 0;
  const yYmpe = year <= CPP_CURRENT_YEAR ? getYmpeForYear(year) : CPP_2026_YMPE;
  const yYampe =
    year <= CPP_CURRENT_YEAR ? getYampeForYear(year) : CPP_2026_YAMPE;
  return yYmpe > 0 ? Math.max(0, (yYampe - yYmpe) / yYmpe) : 0;
}

function computeMaxPossibleMonthly(
  birthYear: number,
  cppStartAge: number,
  actuarialMultiplier: number,
): number {
  let maxFirstSum = 0;
  let maxSecondSum = 0;
  for (let age = 18; age < cppStartAge; age += 1) {
    const y = birthYear + age;
    if (y < 1966) continue;
    maxFirstSum += 12 * getFirstAdditionalWeight(y);
    maxSecondSum += 12 * getMaxSecondTierRatioForYear(y);
  }
  const maxFirstMonthly =
    (CPP_2026_AYMPE / 12 / 12) * (Math.min(480, maxFirstSum) / 480);
  const maxSecondMonthly =
    (CPP_2026_AYMPE / 12 / 3) * (Math.min(480, maxSecondSum) / 480);
  return (
    (MAX_BASE_MONTHLY_2026 + maxFirstMonthly + maxSecondMonthly) *
    actuarialMultiplier
  );
}

export function calculateStatutoryCpp(
  input: CppCalculationInput,
): CppCalculationResult {
  const birthYear = Math.round(input.birthYear);
  const cppStartAge = Math.min(70, Math.max(60, Math.round(input.cppStartAge)));
  const startYear = birthYear + cppStartAge;
  const rawSlots = buildCppRawSlots(input, birthYear, cppStartAge);

  const base = computeBaseCppMetrics(rawSlots, input.childRearingYears);
  const enhanced = computeEnhancedCppMonthly(rawSlots);

  const unreducedMonthlyAt65Equiv =
    base.baseMonthlyBeforeAdj +
    enhanced.firstAdditionalMonthlyBeforeAdj +
    enhanced.secondAdditionalMonthlyBeforeAdj;

  const actuarialAdjustmentPct = getActuarialAdjustmentPct(cppStartAge);
  const actuarialMultiplier = 1 + actuarialAdjustmentPct / 100;
  const adjustedMonthly = Math.max(
    0,
    unreducedMonthlyAt65Equiv * actuarialMultiplier,
  );
  const adjustedAnnual = adjustedMonthly * 12;
  const maxPossibleMonthlyForAge = computeMaxPossibleMonthly(
    birthYear,
    cppStartAge,
    actuarialMultiplier,
  );
  const pctOfMaxForAge =
    maxPossibleMonthlyForAge > 0
      ? Math.min(100, (adjustedMonthly / maxPossibleMonthlyForAge) * 100)
      : 0;

  return {
    cppStartAge,
    startYear,
    actuarialAdjustmentPct,
    actuarialMultiplier,
    totalContributoryMonthsBase: base.pre65TotalMonths,
    childRearingMonthsDropped: base.crdoMonths,
    generalDropoutMonths: base.generalDropoutMonths,
    keptBaseMonths: base.keptBaseMonths,
    workingYearsCount: rawSlots.filter((s) => s.tier1Ratio > 0).length,
    zeroYearsBeforeStart: rawSlots.filter(
      (s) => !s.isPost65 && s.tier1Ratio === 0,
    ).length,
    avgBaseRatio: base.avgBaseRatio,
    baseMonthlyBeforeAdj: base.baseMonthlyBeforeAdj,
    firstAdditionalMonthlyBeforeAdj: enhanced.firstAdditionalMonthlyBeforeAdj,
    secondAdditionalMonthlyBeforeAdj: enhanced.secondAdditionalMonthlyBeforeAdj,
    unreducedMonthlyAt65Equiv,
    adjustedMonthly,
    adjustedAnnual,
    maxPossibleMonthlyForAge,
    pctOfMaxForAge,
    yearEvaluations: rawSlots.map((slot, idx) => ({
      ...slot,
      isDroppedBase: base.keptMonthsPerSlot[idx] === 0,
    })),
  };
}

function findBreakevenAge(
  startAgeA: number,
  annualA: number,
  startAgeB: number,
  annualB: number,
): number | null {
  if (startAgeB <= startAgeA || annualB <= annualA || annualB <= 0) return null;
  // At age T >= startAgeB:
  // cumA(T) = (T - startAgeA) * annualA
  // cumB(T) = (T - startAgeB) * annualB
  // Set equal: T * (annualB - annualA) = startAgeB * annualB - startAgeA * annualA
  const t = (startAgeB * annualB - startAgeA * annualA) / (annualB - annualA);
  if (!Number.isFinite(t) || t > 110) return null;
  return Number(t.toFixed(1));
}

export function compareCppStartAges(
  baseInput: Omit<CppCalculationInput, "cppStartAge">,
): CppAgeComparisonRow[] {
  const resultsByAge = new Map<number, CppCalculationResult>();
  for (let age = 60; age <= 70; age += 1) {
    resultsByAge.set(
      age,
      calculateStatutoryCpp({
        ...baseInput,
        cppStartAge: age,
      }),
    );
  }

  const res60 = resultsByAge.get(60);
  const res65 = resultsByAge.get(65);

  const rows: CppAgeComparisonRow[] = [];
  for (let age = 60; age <= 70; age += 1) {
    const r = resultsByAge.get(age);
    if (!r) continue;
    rows.push({
      age,
      year: r.startYear,
      monthly: r.adjustedMonthly,
      annual: r.adjustedAnnual,
      actuarialAdjustmentPct: r.actuarialAdjustmentPct,
      baseMonthlyBeforeAdj: r.baseMonthlyBeforeAdj,
      enhancedMonthlyBeforeAdj:
        r.firstAdditionalMonthlyBeforeAdj + r.secondAdditionalMonthlyBeforeAdj,
      breakevenVs60Age:
        age > 60 && res60
          ? findBreakevenAge(60, res60.adjustedAnnual, age, r.adjustedAnnual)
          : null,
      breakevenVs65Age:
        age > 65 && res65
          ? findBreakevenAge(65, res65.adjustedAnnual, age, r.adjustedAnnual)
          : null,
    });
  }
  return rows;
}
