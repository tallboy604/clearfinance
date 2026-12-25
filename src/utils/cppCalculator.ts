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

export type CppEarningsBasis = 'todays_dollars' | 'historical_dollars';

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
  const stopAge = Math.min(70, Math.max(startAge, Math.round(params.stopWorkingAge)));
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

export function calculateStatutoryCpp(input: CppCalculationInput): CppCalculationResult {
  const birthYear = Math.round(input.birthYear);
  const cppStartAge = Math.min(70, Math.max(60, Math.round(input.cppStartAge)));
  const startYear = birthYear + cppStartAge;

  // Build annual slots from max(age 18, 1966) through age cppStartAge - 1 (up to age 69)
  const rawSlots: Array<{
    year: number;
    age: number;
    earnings: number;
    ympe: number;
    yampe: number;
    tier1Ratio: number;
    tier2Ratio: number;
    firstAddWeight: number;
    isPost65: boolean;
  }> = [];

  for (let age = 18; age < cppStartAge; age += 1) {
    const year = birthYear + age;
    if (year < 1966) continue;
    const rawEarnings = Math.max(0, Number(input.earningsByYear[year] ?? 0) || 0);
    const ympe =
      input.earningsBasis === 'historical_dollars' && year <= CPP_CURRENT_YEAR
        ? getYmpeForYear(year)
        : CPP_2026_YMPE;
    const yampe =
      input.earningsBasis === 'historical_dollars' && year <= CPP_CURRENT_YEAR
        ? getYampeForYear(year)
        : CPP_2026_YAMPE;

    // Below YBE ($3,500 in 2026$, or scaled ~YBE) no CPP is contributed,
    // though under statutory AMPE the full earnings up to YMPE are divided by YMPE once > YBE
    const effectiveYbe =
      input.earningsBasis === 'historical_dollars' && year <= CPP_CURRENT_YEAR
        ? Math.min(CPP_2026_YBE, Math.round(ympe * 0.05))
        : CPP_2026_YBE;
    const pensionable = rawEarnings >= effectiveYbe ? rawEarnings : 0;

    const tier1Ratio = ympe > 0 ? Math.min(1, pensionable / ympe) : 0;
    const tier2CapRatio = ympe > 0 && yampe > ympe ? (yampe - ympe) / ympe : 0;
    const tier2Ratio =
      year >= 2024 && ympe > 0 && pensionable > ympe
        ? Math.min(tier2CapRatio, (pensionable - ympe) / ympe)
        : 0;

    rawSlots.push({
      year,
      age,
      earnings: rawEarnings,
      ympe: input.earningsBasis === 'historical_dollars' ? getYmpeForYear(year) : CPP_2026_YMPE,
      yampe: input.earningsBasis === 'historical_dollars' ? getYampeForYear(year) : CPP_2026_YAMPE,
      tier1Ratio,
      tier2Ratio,
      firstAddWeight: getFirstAdditionalWeight(year),
      isPost65: age >= 65,
    });
  }

  // --- Base CPP Contributory Period & Dropouts (s. 49) ---
  // Pre-65 slots form the core contributory base (max 47 yrs = 564 months).
  // Post-65 slots (ages 65..69) only replace lower pre-65 slots if they improve the average (over-65 dropout).
  const pre65Indices = rawSlots
    .map((s, idx) => (!s.isPost65 ? idx : -1))
    .filter((idx) => idx >= 0);
  const post65Indices = rawSlots
    .map((s, idx) => (s.isPost65 ? idx : -1))
    .filter((idx) => idx >= 0);

  const pre65TotalMonths = pre65Indices.length * 12;
  // Minimum contributory period under CPP Act s. 49 is 120 months (10 years)
  const maxDroppableForMinPeriod = Math.max(0, pre65TotalMonths - 120);
  const requestedCrdoMonths = Math.max(0, Math.round(input.childRearingYears * 12));
  const crdoMonths = Math.min(requestedCrdoMonths, maxDroppableForMinPeriod);

  // Sort pre-65 indices ascending by tier1Ratio to identify lowest-earning years dropped by CRDO
  const pre65SortedAsc = [...pre65Indices].sort(
    (a, b) => rawSlots[a].tier1Ratio - rawSlots[b].tier1Ratio || a - b
  );
  const crdoYearCount = Math.min(pre65SortedAsc.length, Math.floor(crdoMonths / 12));
  // Track partial month weights per slot (12 months per year)
  const keptMonthsPerSlot = rawSlots.map((s) => (s.isPost65 ? 0 : 12));

  let remainingCrdoToDrop = crdoMonths;
  for (const idx of pre65SortedAsc) {
    if (remainingCrdoToDrop <= 0) break;
    // Only drop low/zero years (or lowest years) for CRDO
    const drop = Math.min(keptMonthsPerSlot[idx], remainingCrdoToDrop);
    keptMonthsPerSlot[idx] -= drop;
    remainingCrdoToDrop -= drop;
  }
  void crdoYearCount;

  const remainingPre65Months = pre65TotalMonths - crdoMonths;
  // General 17% dropout (s. 49(e)): floor(remainingMonths * 0.17), maintaining >= 120 months
  const rawGeneralDropout = Math.floor(remainingPre65Months * 0.17);
  const generalDropoutMonths = Math.min(
    rawGeneralDropout,
    Math.max(0, remainingPre65Months - 120)
  );

  // Apply general 17% dropout to the lowest remaining pre-65 slots
  let remainingGenDrop = generalDropoutMonths;
  for (const idx of pre65SortedAsc) {
    if (remainingGenDrop <= 0) break;
    if (keptMonthsPerSlot[idx] <= 0) continue;
    const drop = Math.min(keptMonthsPerSlot[idx], remainingGenDrop);
    keptMonthsPerSlot[idx] -= drop;
    remainingGenDrop -= drop;
  }

  // Over-65 substitution (s. 49(b)(iii)): if working ages 65..69 earned more than lowest kept pre-65 months, substitute
  if (post65Indices.length > 0) {
    const post65Desc = [...post65Indices]
      .filter((idx) => rawSlots[idx].tier1Ratio > 0)
      .sort((a, b) => rawSlots[b].tier1Ratio - rawSlots[a].tier1Ratio);

    for (const pIdx of post65Desc) {
      let availablePostMonths = 12;
      while (availablePostMonths > 0) {
        // Find lowest kept pre-65 slot
        let lowestPreIdx = -1;
        let lowestRatio = Infinity;
        for (const preIdx of pre65Indices) {
          if (keptMonthsPerSlot[preIdx] > 0 && rawSlots[preIdx].tier1Ratio < lowestRatio) {
            lowestRatio = rawSlots[preIdx].tier1Ratio;
            lowestPreIdx = preIdx;
          }
        }
        if (lowestPreIdx < 0 || rawSlots[pIdx].tier1Ratio <= lowestRatio) break;
        const swapMonths = Math.min(availablePostMonths, keptMonthsPerSlot[lowestPreIdx]);
        keptMonthsPerSlot[lowestPreIdx] -= swapMonths;
        keptMonthsPerSlot[pIdx] += swapMonths;
        availablePostMonths -= swapMonths;
      }
    }
  }

  let keptBaseMonths = 0;
  let keptRatioMonthSum = 0;
  for (let i = 0; i < rawSlots.length; i += 1) {
    const m = keptMonthsPerSlot[i];
    if (m > 0) {
      keptBaseMonths += m;
      keptRatioMonthSum += m * rawSlots[i].tier1Ratio;
    }
  }

  const avgBaseRatio = keptBaseMonths > 0 ? keptRatioMonthSum / keptBaseMonths : 0;
  const maxBaseMonthly2026 = (0.25 * CPP_2026_AYMPE) / 12; // ~$1,441.25/mo
  const baseMonthlyBeforeAdj = maxBaseMonthly2026 * avgBaseRatio;

  // --- First Additional CPP (+8.333% over 40 yrs / 480 mos, NO 17% dropout) ---
  // Best 480 weighted-months count if contributory span > 40 years post-2019
  const firstAddMonthlyValues: number[] = [];
  const secondAddMonthlyValues: number[] = [];
  for (const slot of rawSlots) {
    if (slot.firstAddWeight > 0 && slot.tier1Ratio > 0) {
      const annualContributionScore = slot.tier1Ratio * slot.firstAddWeight;
      for (let m = 0; m < 12; m += 1) {
        firstAddMonthlyValues.push(annualContributionScore);
      }
    }
    if (slot.year >= 2024 && slot.tier2Ratio > 0) {
      for (let m = 0; m < 12; m += 1) {
        secondAddMonthlyValues.push(slot.tier2Ratio);
      }
    }
  }

  firstAddMonthlyValues.sort((a, b) => b - a);
  secondAddMonthlyValues.sort((a, b) => b - a);

  const firstAddSum480 = firstAddMonthlyValues.slice(0, 480).reduce((s, v) => s + v, 0);
  const secondAddSum480 = secondAddMonthlyValues.slice(0, 480).reduce((s, v) => s + v, 0);

  // First Additional replaces 8.3333% (1/12th) of AYMPE at 480 full months
  const firstAdditionalMonthlyBeforeAdj =
    ((CPP_2026_AYMPE / 12) / 12) * (firstAddSum480 / 480);

  // Second Additional (CPP2) replaces 33.3333% (1/3rd) of the Tier 2 band above YMPE
  const secondAdditionalMonthlyBeforeAdj =
    ((CPP_2026_AYMPE / 12) / 3) * (secondAddSum480 / 480);

  const unreducedMonthlyAt65Equiv =
    baseMonthlyBeforeAdj + firstAdditionalMonthlyBeforeAdj + secondAdditionalMonthlyBeforeAdj;

  const actuarialAdjustmentPct = getActuarialAdjustmentPct(cppStartAge);
  const actuarialMultiplier = 1 + actuarialAdjustmentPct / 100;

  const adjustedMonthly = Math.max(0, unreducedMonthlyAt65Equiv * actuarialMultiplier);
  const adjustedAnnual = adjustedMonthly * 12;

  // Compute maximum possible pension at this start age for the same birthYear (100% YMPE + YAMPE every year)
  let maxPossibleMonthlyForAge = adjustedMonthly;
  {
    // Direct closed-form max for same birthYear & cppStartAge (avoids infinite recursion)
    let maxFirstSum = 0;
    let maxSecondSum = 0;
    for (let age = 18; age < cppStartAge; age += 1) {
      const y = birthYear + age;
      if (y < 1966) continue;
      const w = getFirstAdditionalWeight(y);
      if (w > 0) maxFirstSum += Math.min(12, 12) * w;
      if (y >= 2024) {
        const yYmpe = y <= CPP_CURRENT_YEAR ? getYmpeForYear(y) : CPP_2026_YMPE;
        const yYampe = y <= CPP_CURRENT_YEAR ? getYampeForYear(y) : CPP_2026_YAMPE;
        const t2 = yYmpe > 0 ? Math.max(0, (yYampe - yYmpe) / yYmpe) : 0;
        maxSecondSum += 12 * t2;
      }
    }
    const maxFirstMonthly =
      ((CPP_2026_AYMPE / 12) / 12) * (Math.min(480, maxFirstSum) / 480);
    const maxSecondMonthly =
      ((CPP_2026_AYMPE / 12) / 3) * (Math.min(480, maxSecondSum) / 480);
    maxPossibleMonthlyForAge =
      (maxBaseMonthly2026 + maxFirstMonthly + maxSecondMonthly) * actuarialMultiplier;
  }

  const pctOfMaxForAge =
    maxPossibleMonthlyForAge > 0
      ? Math.min(100, (adjustedMonthly / maxPossibleMonthlyForAge) * 100)
      : 0;

  const workingYearsCount = rawSlots.filter((s) => s.tier1Ratio > 0).length;
  const zeroYearsBeforeStart = rawSlots.filter((s) => !s.isPost65 && s.tier1Ratio === 0).length;

  const yearEvaluations: CppYearEvaluation[] = rawSlots.map((slot, idx) => ({
    ...slot,
    isDroppedBase: keptMonthsPerSlot[idx] === 0,
  }));

  return {
    cppStartAge,
    startYear,
    actuarialAdjustmentPct,
    actuarialMultiplier,
    totalContributoryMonthsBase: pre65TotalMonths,
    childRearingMonthsDropped: crdoMonths,
    generalDropoutMonths,
    keptBaseMonths,
    workingYearsCount,
    zeroYearsBeforeStart,
    avgBaseRatio,
    baseMonthlyBeforeAdj,
    firstAdditionalMonthlyBeforeAdj,
    secondAdditionalMonthlyBeforeAdj,
    unreducedMonthlyAt65Equiv,
    adjustedMonthly,
    adjustedAnnual,
    maxPossibleMonthlyForAge,
    pctOfMaxForAge,
    yearEvaluations,
  };
}

function findBreakevenAge(
  startAgeA: number,
  annualA: number,
  startAgeB: number,
  annualB: number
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
  baseInput: Omit<CppCalculationInput, 'cppStartAge'>
): CppAgeComparisonRow[] {
  const resultsByAge = new Map<number, CppCalculationResult>();
  for (let age = 60; age <= 70; age += 1) {
    resultsByAge.set(
      age,
      calculateStatutoryCpp({
        ...baseInput,
        cppStartAge: age,
      })
    );
  }

  const res60 = resultsByAge.get(60)!;
  const res65 = resultsByAge.get(65)!;

  const rows: CppAgeComparisonRow[] = [];
  for (let age = 60; age <= 70; age += 1) {
    const r = resultsByAge.get(age)!;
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
        age > 60 ? findBreakevenAge(60, res60.adjustedAnnual, age, r.adjustedAnnual) : null,
      breakevenVs65Age:
        age > 65 ? findBreakevenAge(65, res65.adjustedAnnual, age, r.adjustedAnnual) : null,
    });
  }
  return rows;
}
