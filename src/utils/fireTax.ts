import type {
  FireAssumptions,
  FireTaxBaseMode,
  FireTaxBracket,
} from "../types/fire";

export const DEFAULT_TAX_BASE_MODE: FireTaxBaseMode =
  "higher_of_income_or_expenses";
export const DEFAULT_TAX_SPLIT_PRIMARY_PCT = 50;

export type CanadianProvinceCode =
  | "AB"
  | "BC"
  | "MB"
  | "NB"
  | "NL"
  | "NS"
  | "NT"
  | "NU"
  | "ON"
  | "PE"
  | "QC"
  | "SK"
  | "YT";

interface MarginalBracket {
  upTo: number | null;
  rate: number;
}

interface ProvinceTaxConfig2026 {
  code: CanadianProvinceCode;
  name: string;
  bpa: number;
  brackets: MarginalBracket[];
  surtaxTiers?: Array<{ threshold: number; rate: number }>;
  quebecAbatement?: boolean;
  ontarioHealthPremium?: boolean;
}

export const CANADIAN_PROVINCES_2026: ReadonlyArray<{
  code: CanadianProvinceCode;
  name: string;
}> = [
  { code: "AB", name: "Alberta" },
  { code: "BC", name: "British Columbia" },
  { code: "MB", name: "Manitoba" },
  { code: "NB", name: "New Brunswick" },
  { code: "NL", name: "Newfoundland & Labrador" },
  { code: "NT", name: "Northwest Territories" },
  { code: "NS", name: "Nova Scotia" },
  { code: "NU", name: "Nunavut" },
  { code: "ON", name: "Ontario" },
  { code: "PE", name: "Prince Edward Island" },
  { code: "QC", name: "Quebec" },
  { code: "SK", name: "Saskatchewan" },
  { code: "YT", name: "Yukon" },
];

const FEDERAL_BRACKETS_2026: MarginalBracket[] = [
  { upTo: 58523, rate: 0.14 },
  { upTo: 117045, rate: 0.205 },
  { upTo: 181440, rate: 0.26 },
  { upTo: 258482, rate: 0.29 },
  { upTo: null, rate: 0.33 },
];

const PROVINCE_TAX_CONFIG_2026: Record<
  CanadianProvinceCode,
  ProvinceTaxConfig2026
> = {
  AB: {
    code: "AB",
    name: "Alberta",
    bpa: 22769,
    brackets: [
      { upTo: 60044, rate: 0.08 },
      { upTo: 120088, rate: 0.1 },
      { upTo: 150000, rate: 0.12 },
      { upTo: 200000, rate: 0.13 },
      { upTo: 353547, rate: 0.14 },
      { upTo: null, rate: 0.15 },
    ],
  },
  BC: {
    code: "BC",
    name: "British Columbia",
    bpa: 13216,
    brackets: [
      { upTo: 50363, rate: 0.056 },
      { upTo: 100728, rate: 0.077 },
      { upTo: 115648, rate: 0.105 },
      { upTo: 140430, rate: 0.1229 },
      { upTo: 190405, rate: 0.147 },
      { upTo: 265545, rate: 0.168 },
      { upTo: null, rate: 0.205 },
    ],
  },
  MB: {
    code: "MB",
    name: "Manitoba",
    bpa: 15780,
    brackets: [
      { upTo: 47000, rate: 0.108 },
      { upTo: 100000, rate: 0.1275 },
      { upTo: null, rate: 0.174 },
    ],
  },
  NB: {
    code: "NB",
    name: "New Brunswick",
    bpa: 13664,
    brackets: [
      { upTo: 52333, rate: 0.094 },
      { upTo: 104667, rate: 0.14 },
      { upTo: 183702, rate: 0.16 },
      { upTo: 250000, rate: 0.195 },
      { upTo: null, rate: 0.2184 },
    ],
  },
  NL: {
    code: "NL",
    name: "Newfoundland & Labrador",
    bpa: 13094,
    brackets: [
      { upTo: 44678, rate: 0.087 },
      { upTo: 89354, rate: 0.145 },
      { upTo: 159528, rate: 0.158 },
      { upTo: 223340, rate: 0.178 },
      { upTo: 285319, rate: 0.198 },
      { upTo: 570638, rate: 0.208 },
      { upTo: 1141275, rate: 0.213 },
      { upTo: null, rate: 0.218 },
    ],
  },
  NT: {
    code: "NT",
    name: "Northwest Territories",
    bpa: 18198,
    brackets: [
      { upTo: 51947, rate: 0.059 },
      { upTo: 103897, rate: 0.086 },
      { upTo: 168891, rate: 0.122 },
      { upTo: null, rate: 0.1405 },
    ],
  },
  NS: {
    code: "NS",
    name: "Nova Scotia",
    bpa: 11932,
    brackets: [
      { upTo: 30995, rate: 0.0879 },
      { upTo: 61991, rate: 0.1495 },
      { upTo: 97417, rate: 0.1667 },
      { upTo: 157124, rate: 0.175 },
      { upTo: null, rate: 0.21 },
    ],
  },
  NU: {
    code: "NU",
    name: "Nunavut",
    bpa: 19659,
    brackets: [
      { upTo: 55801, rate: 0.04 },
      { upTo: 111602, rate: 0.07 },
      { upTo: 181439, rate: 0.09 },
      { upTo: null, rate: 0.115 },
    ],
  },
  ON: {
    code: "ON",
    name: "Ontario",
    bpa: 12989,
    brackets: [
      { upTo: 53891, rate: 0.0505 },
      { upTo: 107785, rate: 0.0915 },
      { upTo: 150000, rate: 0.1116 },
      { upTo: 220000, rate: 0.1216 },
      { upTo: null, rate: 0.1316 },
    ],
    surtaxTiers: [
      { threshold: 5818, rate: 0.2 },
      { threshold: 7446, rate: 0.36 },
    ],
    ontarioHealthPremium: true,
  },
  PE: {
    code: "PE",
    name: "Prince Edward Island",
    bpa: 15000,
    brackets: [
      { upTo: 33928, rate: 0.095 },
      { upTo: 65820, rate: 0.1347 },
      { upTo: 106890, rate: 0.166 },
      { upTo: 142520, rate: 0.1762 },
      { upTo: 200000, rate: 0.19 },
      { upTo: null, rate: 0.2 },
    ],
  },
  QC: {
    code: "QC",
    name: "Quebec",
    bpa: 18952,
    brackets: [
      { upTo: 54345, rate: 0.14 },
      { upTo: 108680, rate: 0.19 },
      { upTo: 132245, rate: 0.24 },
      { upTo: null, rate: 0.2575 },
    ],
    quebecAbatement: true,
  },
  SK: {
    code: "SK",
    name: "Saskatchewan",
    bpa: 20381,
    brackets: [
      { upTo: 54532, rate: 0.105 },
      { upTo: 155805, rate: 0.125 },
      { upTo: null, rate: 0.145 },
    ],
  },
  YT: {
    code: "YT",
    name: "Yukon",
    bpa: 16452,
    brackets: [
      { upTo: 58523, rate: 0.064 },
      { upTo: 117045, rate: 0.09 },
      { upTo: 181440, rate: 0.109 },
      { upTo: 258482, rate: 0.1293 },
      { upTo: 500000, rate: 0.128 },
      { upTo: null, rate: 0.15 },
    ],
  },
};

function computeProgressiveBracketTax(
  income: number,
  brackets: MarginalBracket[],
): number {
  let prevCap = 0;
  let total = 0;
  for (const bracket of brackets) {
    if (income <= prevCap) break;
    const ceiling = bracket.upTo ?? income;
    const taxableInBand = Math.max(0, Math.min(income, ceiling) - prevCap);
    total += taxableInBand * bracket.rate;
    if (bracket.upTo === null) break;
    prevCap = bracket.upTo;
  }
  return total;
}

function computeOntarioHealthPremium(income: number): number {
  if (income <= 20000) return 0;
  if (income <= 25000) return Math.min(300, (income - 20000) * 0.06);
  if (income <= 36000) return 300;
  if (income <= 38500) return Math.min(450, 300 + (income - 36000) * 0.06);
  if (income <= 48000) return 450;
  if (income <= 48600) return Math.min(600, 450 + (income - 48000) * 0.25);
  if (income <= 72000) return 600;
  if (income <= 72600) return Math.min(750, 600 + (income - 72000) * 0.25);
  if (income <= 200000) return 750;
  if (income <= 200600) return Math.min(900, 750 + (income - 200000) * 0.25);
  return 900;
}

function compute2026CombinedAverageRatePct(
  province: CanadianProvinceCode,
  taxableIncome: number,
): number {
  if (taxableIncome <= 0) return 0;
  const cfg = PROVINCE_TAX_CONFIG_2026[province];

  // Federal BPA phases out between $181,440 and $258,482 in 2026 ($16,452 -> $14,829)
  let fedBpa = 16452;
  if (taxableIncome >= 258482) {
    fedBpa = 14829;
  } else if (taxableIncome > 181440) {
    const phaseRatio = (taxableIncome - 181440) / (258482 - 181440);
    fedBpa = 16452 - phaseRatio * (16452 - 14829);
  }

  const fedGross = computeProgressiveBracketTax(
    taxableIncome,
    FEDERAL_BRACKETS_2026,
  );
  const fedBasic = Math.max(
    0,
    fedGross - fedBpa * FEDERAL_BRACKETS_2026[0].rate,
  );
  const fedTax = cfg.quebecAbatement ? fedBasic * (1 - 0.165) : fedBasic;

  const provGross = computeProgressiveBracketTax(taxableIncome, cfg.brackets);
  const provBasic = Math.max(0, provGross - cfg.bpa * cfg.brackets[0].rate);
  let provSurtax = 0;
  if (cfg.surtaxTiers) {
    for (const tier of cfg.surtaxTiers) {
      if (provBasic > tier.threshold) {
        provSurtax += (provBasic - tier.threshold) * tier.rate;
      }
    }
  }
  const healthPremium = cfg.ontarioHealthPremium
    ? computeOntarioHealthPremium(taxableIncome)
    : 0;
  const provTax = provBasic + provSurtax + healthPremium;

  const totalTax = Math.max(0, fedTax + provTax);
  return Math.min(75, Math.round((totalTax / taxableIncome) * 1000) / 10);
}

const PROVINCIAL_BRACKET_TIERS_2026: ReadonlyArray<{
  upToAmount: number | null;
  evalIncome: number;
}> = [
  { upToAmount: 25000, evalIncome: 22500 },
  { upToAmount: 50000, evalIncome: 40000 },
  { upToAmount: 75000, evalIncome: 65000 },
  { upToAmount: 100000, evalIncome: 90000 },
  { upToAmount: 150000, evalIncome: 125000 },
  { upToAmount: 220000, evalIncome: 185000 },
  { upToAmount: null, evalIncome: 280000 },
];

export function build2026ProvincialAverageTaxBrackets(
  province: CanadianProvinceCode,
): FireTaxBracket[] {
  return PROVINCIAL_BRACKET_TIERS_2026.map((tier, idx) => ({
    id: `tb_2026_${province.toLowerCase()}_${tier.upToAmount ?? "top"}_${idx + 1}`,
    upToAmount: tier.upToAmount,
    ratePct: compute2026CombinedAverageRatePct(province, tier.evalIncome),
  }));
}

export function normalizeTaxBrackets(
  raw: FireTaxBracket[] | undefined,
): FireTaxBracket[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }

  const finiteRows: FireTaxBracket[] = [];
  let topRow: FireTaxBracket | null = null;

  raw.forEach((b, idx) => {
    if (!b || typeof b !== "object") return;
    const ratePct = Math.min(
      80,
      Math.max(
        0,
        typeof b.ratePct === "number" && Number.isFinite(b.ratePct)
          ? b.ratePct
          : 0,
      ),
    );
    const id =
      typeof b.id === "string" && b.id.trim() ? b.id.trim() : `tb_${idx + 1}`;
    if (b.upToAmount === null || b.upToAmount === undefined) {
      topRow = { id, upToAmount: null, ratePct };
    } else if (
      typeof b.upToAmount === "number" &&
      Number.isFinite(b.upToAmount)
    ) {
      finiteRows.push({
        id,
        upToAmount: Math.max(0, Math.round(b.upToAmount)),
        ratePct,
      });
    }
  });

  finiteRows.sort((a, b) => (a.upToAmount ?? 0) - (b.upToAmount ?? 0));

  // Deduplicate identical thresholds keeping the latest defined entry
  const dedupedFinite: FireTaxBracket[] = [];
  for (const row of finiteRows) {
    const existingIdx = dedupedFinite.findIndex(
      (r) => r.upToAmount === row.upToAmount,
    );
    if (existingIdx >= 0) {
      dedupedFinite[existingIdx] = row;
    } else {
      dedupedFinite.push(row);
    }
  }

  if (topRow) {
    dedupedFinite.push(topRow);
  } else if (dedupedFinite.length > 0) {
    const last = dedupedFinite[dedupedFinite.length - 1];
    dedupedFinite.push({
      id: `${last.id}_top`,
      upToAmount: null,
      ratePct: last.ratePct,
    });
  }

  return dedupedFinite;
}

export function getTaxBaseMode(
  assumptions: Pick<FireAssumptions, "taxBaseMode">,
): FireTaxBaseMode {
  if (
    assumptions.taxBaseMode === "income" ||
    assumptions.taxBaseMode === "expenses" ||
    assumptions.taxBaseMode === "higher_of_income_or_expenses"
  ) {
    return assumptions.taxBaseMode;
  }
  return DEFAULT_TAX_BASE_MODE;
}

export function getTaxBaseModeLabel(mode: FireTaxBaseMode): string {
  switch (mode) {
    case "income":
      return "Total Annual Income";
    case "expenses":
      return "Total Annual Expenses";
    default:
      return "Higher of Annual Total Income or Expenses";
  }
}

export function getTaxBaseModeShortLabel(mode: FireTaxBaseMode): string {
  switch (mode) {
    case "income":
      return "total annual income";
    case "expenses":
      return "pre-tax expenses";
    default:
      return "higher of income or expenses";
  }
}

export function getTaxBaseAmount(
  incomeAmount: number,
  expensesAmount: number,
  mode: FireTaxBaseMode,
): number {
  const safeIncome = Math.max(
    0,
    Number.isFinite(incomeAmount) ? incomeAmount : 0,
  );
  const safeExpenses = Math.max(
    0,
    Number.isFinite(expensesAmount) ? expensesAmount : 0,
  );
  if (mode === "income") return safeIncome;
  if (mode === "expenses") return safeExpenses;
  return Math.max(safeIncome, safeExpenses);
}

export function resolveTaxRateForBase(
  assumptions: Pick<
    FireAssumptions,
    "retirementTaxRatePct" | "taxBracketsEnabled" | "taxBrackets"
  >,
  taxableBaseReal: number,
): {
  ratePct: number;
  isBracketed: boolean;
  matchedBracket: FireTaxBracket | null;
} {
  const safeBaseReal = Math.max(
    0,
    Number.isFinite(taxableBaseReal) ? taxableBaseReal : 0,
  );
  const flatRate = Math.min(
    80,
    Math.max(
      0,
      Number.isFinite(assumptions.retirementTaxRatePct)
        ? assumptions.retirementTaxRatePct
        : 0,
    ),
  );

  if (
    !assumptions.taxBracketsEnabled ||
    !assumptions.taxBrackets ||
    assumptions.taxBrackets.length === 0
  ) {
    return { ratePct: flatRate, isBracketed: false, matchedBracket: null };
  }

  const normalized = normalizeTaxBrackets(assumptions.taxBrackets);
  if (normalized.length === 0) {
    return { ratePct: flatRate, isBracketed: false, matchedBracket: null };
  }

  for (const bracket of normalized) {
    if (bracket.upToAmount === null || safeBaseReal <= bracket.upToAmount) {
      return {
        ratePct: Math.min(80, Math.max(0, bracket.ratePct)),
        isBracketed: true,
        matchedBracket: bracket,
      };
    }
  }

  const last = normalized[normalized.length - 1];
  return {
    ratePct: Math.min(80, Math.max(0, last.ratePct)),
    isBracketed: true,
    matchedBracket: last,
  };
}

export function getTaxSplitPrimaryPct(
  assumptions: Pick<FireAssumptions, "taxSplitPrimaryPct">,
): number {
  const raw = assumptions.taxSplitPrimaryPct;
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return DEFAULT_TAX_SPLIT_PRIMARY_PCT;
  }
  return Math.min(100, Math.max(0, Math.round(raw * 10) / 10));
}

export type TaxCalculationAssumptions = Pick<
  FireAssumptions,
  | "retirementTaxRatePct"
  | "taxBaseMode"
  | "taxBracketsEnabled"
  | "taxBrackets"
  | "taxIncomeSplittingEnabled"
  | "taxSplitPrimaryPct"
>;

export interface AnnualTaxCalculation {
  mode: FireTaxBaseMode;
  taxableBaseNominal: number;
  taxableBaseReal: number;
  effectiveRatePct: number;
  taxNominal: number;
  taxReal: number;
  isBracketed: boolean;
  matchedBracket: FireTaxBracket | null;
  incomeSplittingEnabled: boolean;
  primarySplitPct: number;
  spouseSplitPct: number;
  primaryBaseReal: number;
  spouseBaseReal: number;
  primaryRatePct: number;
  spouseRatePct: number;
  primaryTaxReal: number;
  spouseTaxReal: number;
  primaryMatchedBracket: FireTaxBracket | null;
  spouseMatchedBracket: FireTaxBracket | null;
}

export function computeAnnualTax(
  assumptions: TaxCalculationAssumptions,
  incomeNominal: number,
  preTaxExpensesNominal: number,
  inflationFactor = 1,
): AnnualTaxCalculation {
  const safeInf =
    Number.isFinite(inflationFactor) && inflationFactor > 0
      ? inflationFactor
      : 1;
  const mode = getTaxBaseMode(assumptions);
  const taxableBaseNominal = getTaxBaseAmount(
    incomeNominal,
    preTaxExpensesNominal,
    mode,
  );
  const taxableBaseReal = taxableBaseNominal / safeInf;
  const primarySplitPct = getTaxSplitPrimaryPct(assumptions);
  const spouseSplitPct = Math.round((100 - primarySplitPct) * 10) / 10;

  if (assumptions.taxIncomeSplittingEnabled) {
    const primaryBaseReal = taxableBaseReal * (primarySplitPct / 100);
    const spouseBaseReal = taxableBaseReal * (spouseSplitPct / 100);
    const primaryRate = resolveTaxRateForBase(assumptions, primaryBaseReal);
    const spouseRate = resolveTaxRateForBase(assumptions, spouseBaseReal);
    const primaryTaxReal = primaryBaseReal * (primaryRate.ratePct / 100);
    const spouseTaxReal = spouseBaseReal * (spouseRate.ratePct / 100);
    const taxReal = primaryTaxReal + spouseTaxReal;
    const taxNominal = taxReal * safeInf;
    const effectiveRatePct =
      taxableBaseReal > 0
        ? (taxReal / taxableBaseReal) * 100
        : primaryRate.ratePct * (primarySplitPct / 100) +
          spouseRate.ratePct * (spouseSplitPct / 100);

    return {
      mode,
      taxableBaseNominal,
      taxableBaseReal,
      effectiveRatePct,
      taxNominal,
      taxReal,
      isBracketed: primaryRate.isBracketed || spouseRate.isBracketed,
      matchedBracket: primaryRate.matchedBracket,
      incomeSplittingEnabled: true,
      primarySplitPct,
      spouseSplitPct,
      primaryBaseReal,
      spouseBaseReal,
      primaryRatePct: primaryRate.ratePct,
      spouseRatePct: spouseRate.ratePct,
      primaryTaxReal,
      spouseTaxReal,
      primaryMatchedBracket: primaryRate.matchedBracket,
      spouseMatchedBracket: spouseRate.matchedBracket,
    };
  }

  const resolvedRate = resolveTaxRateForBase(assumptions, taxableBaseReal);
  const taxNominal = taxableBaseNominal * (resolvedRate.ratePct / 100);
  const taxReal = taxNominal / safeInf;

  return {
    mode,
    taxableBaseNominal,
    taxableBaseReal,
    effectiveRatePct: resolvedRate.ratePct,
    taxNominal,
    taxReal,
    isBracketed: resolvedRate.isBracketed,
    matchedBracket: resolvedRate.matchedBracket,
    incomeSplittingEnabled: false,
    primarySplitPct,
    spouseSplitPct,
    primaryBaseReal: taxableBaseReal,
    spouseBaseReal: 0,
    primaryRatePct: resolvedRate.ratePct,
    spouseRatePct: 0,
    primaryTaxReal: taxReal,
    spouseTaxReal: 0,
    primaryMatchedBracket: resolvedRate.matchedBracket,
    spouseMatchedBracket: null,
  };
}

export function computeRetirementNeedToday(
  assumptions: Pick<
    FireAssumptions,
    | "annualExpenses"
    | "retirementExpenseRatioPct"
    | "retirementTaxRatePct"
    | "taxBaseMode"
    | "taxBracketsEnabled"
    | "taxBrackets"
    | "taxIncomeSplittingEnabled"
    | "taxSplitPrimaryPct"
  >,
): {
  preTaxExpensesToday: number;
  taxRatePct: number;
  taxToday: number;
  totalNeedToday: number;
} {
  const retirementExpenseRatio =
    Math.max(0, assumptions.retirementExpenseRatioPct) / 100;
  const preTaxExpensesToday = Math.max(
    0,
    assumptions.annualExpenses * retirementExpenseRatio,
  );
  const mode = getTaxBaseMode(assumptions);
  if (mode === "income") {
    return {
      preTaxExpensesToday,
      taxRatePct: 0,
      taxToday: 0,
      totalNeedToday: preTaxExpensesToday,
    };
  }
  const taxCalc = computeAnnualTax(
    { ...assumptions, taxBaseMode: "expenses" },
    0,
    preTaxExpensesToday,
    1,
  );
  return {
    preTaxExpensesToday,
    taxRatePct: taxCalc.effectiveRatePct,
    taxToday: taxCalc.taxReal,
    totalNeedToday: preTaxExpensesToday + taxCalc.taxReal,
  };
}
