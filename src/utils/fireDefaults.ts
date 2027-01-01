import type {
  FireAccount,
  FireAccountCategory,
  FireAccountTaxType,
  FireAssetClass,
  FireAssumptions,
  FireDocument,
  FireExpenseWorksheet,
  FireGeographyDefinition,
  FireGeographyId,
  FireIncomeWorksheet,
  FirePerson,
  FirePortfolio,
  FirePortfolioAssetType,
  FireStandardAssetClassId,
} from "../types/fire";

export type WorldAssumptionPresetId =
  "pessimistic" | "realistic" | "optimistic";

export type WorldAssumptionValues = Pick<
  FireAssumptions,
  | "lifeExpectancyAge"
  | "inflationRatePct"
  | "preRetirementReturnPct"
  | "postRetirementReturnPct"
  | "matchPreRetirementReturn"
  | "safeWithdrawalRatePct"
  | "retirementExpenseRatioPct"
  | "incomeGrowthRatePct"
>;

export const WORLD_ASSUMPTION_PRESETS: Record<
  WorldAssumptionPresetId,
  {
    id: WorldAssumptionPresetId;
    label: string;
    description: string;
    values: WorldAssumptionValues;
  }
> = {
  pessimistic: {
    id: "pessimistic",
    label: "Pessimistic",
    description:
      "Longer horizon, higher inflation, cautious returns & tighter withdrawal rate.",
    values: {
      lifeExpectancyAge: 95,
      inflationRatePct: 3.5,
      preRetirementReturnPct: 4.5,
      postRetirementReturnPct: 4.0,
      matchPreRetirementReturn: false,
      safeWithdrawalRatePct: 3.25,
      retirementExpenseRatioPct: 95,
      incomeGrowthRatePct: 1.5,
    },
  },
  realistic: {
    id: "realistic",
    label: "Realistic",
    description:
      "Average longevity, 2.5% inflation, moderate 6% return & 4% Trinity SWR.",
    values: {
      lifeExpectancyAge: 88,
      inflationRatePct: 2.5,
      preRetirementReturnPct: 6.0,
      postRetirementReturnPct: 6.0,
      matchPreRetirementReturn: true,
      safeWithdrawalRatePct: 4.0,
      retirementExpenseRatioPct: 80,
      incomeGrowthRatePct: 2.5,
    },
  },
  optimistic: {
    id: "optimistic",
    label: "Optimistic",
    description:
      "Lower inflation, stronger 7.5% growth, higher SWR & leaner retirement spend.",
    values: {
      lifeExpectancyAge: 85,
      inflationRatePct: 2.0,
      preRetirementReturnPct: 7.5,
      postRetirementReturnPct: 7.5,
      matchPreRetirementReturn: true,
      safeWithdrawalRatePct: 4.5,
      retirementExpenseRatioPct: 75,
      incomeGrowthRatePct: 3.5,
    },
  },
};

export const MODERATE_FIRE_ASSUMPTIONS: WorldAssumptionValues =
  WORLD_ASSUMPTION_PRESETS.realistic.values;

export const DEFAULT_FIRE_ASSUMPTIONS: FireAssumptions = {
  currentAge: 35,
  targetRetirementAge: 60,
  lifeExpectancyAge: 88,
  annualIncome: 0,
  annualExpenses: 0,
  retirementExpenseRatioPct: 80,
  incomeGrowthRatePct: 2.5,
  inflationRatePct: 2.5,
  preRetirementReturnPct: 6.0,
  postRetirementReturnPct: 6.0,
  matchPreRetirementReturn: true,
  safeWithdrawalRatePct: 4.0,
  retirementTaxRatePct: 12.0,
  taxBaseMode: "higher_of_income_or_expenses",
  taxBracketsEnabled: false,
  taxIncomeSplittingEnabled: false,
  taxSplitPrimaryPct: 50,
  annualIncomeOverride: null,
  annualExpensesOverride: null,
  startingPortfolioOverride: null,
  displayInRealDollars: false,
};

export const FIRE_ACCOUNT_CATEGORY_OPTIONS: Array<{
  value: FireAccountCategory;
  label: string;
}> = [
  { value: "investment", label: "Investment" },
  { value: "cash", label: "Cash & Savings" },
  { value: "property", label: "Property / Real Asset" },
  { value: "debt", label: "Liability / Debt" },
];

export const FIRE_ACCOUNT_TAX_OPTIONS: Array<{
  value: FireAccountTaxType;
  label: string;
}> = [
  { value: "rrsp", label: "RRSP" },
  { value: "tfsa", label: "TFSA" },
  { value: "taxable", label: "Non-Registered / Taxable" },
  { value: "resp", label: "RESP" },
  { value: "cash", label: "Chequing / HISA" },
  { value: "property", label: "Real Estate" },
  { value: "mortgage", label: "Mortgage" },
  { value: "loan", label: "Loan / Line of Credit" },
  { value: "other", label: "Other" },
];

export const FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS: Array<{
  value: FirePortfolioAssetType;
  label: string;
  isRegistered: boolean;
}> = [
  { value: "cash_savings", label: "Cash & Savings", isRegistered: false },
  { value: "rrsp", label: "RRSP", isRegistered: true },
  { value: "tfsa", label: "TFSA", isRegistered: true },
  { value: "resp", label: "RESP", isRegistered: true },
  { value: "non_registered", label: "Non-Registered", isRegistered: false },
  { value: "term_deposit", label: "Term Deposit", isRegistered: false },
];

export function getFireCategoryLabel(cat: FireAccountCategory): string {
  return (
    FIRE_ACCOUNT_CATEGORY_OPTIONS.find((o) => o.value === cat)?.label ?? cat
  );
}

export function getFireTaxTypeLabel(taxType: FireAccountTaxType): string {
  return (
    FIRE_ACCOUNT_TAX_OPTIONS.find((o) => o.value === taxType)?.label ?? taxType
  );
}

export function getPortfolioAssetTypeLabel(
  type: FirePortfolioAssetType,
): string {
  return (
    FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.find((o) => o.value === type)?.label ??
    type
  );
}

export function isRegisteredPortfolioAssetType(
  type: FirePortfolioAssetType,
): boolean {
  return (
    FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.find((o) => o.value === type)
      ?.isRegistered ?? false
  );
}

export function mapAccountToPortfolioAssetType(
  account: Pick<FireAccount, "taxType" | "category" | "name">,
): FirePortfolioAssetType {
  if (account.taxType === "rrsp") return "rrsp";
  if (account.taxType === "tfsa") return "tfsa";
  if (account.taxType === "resp") return "resp";
  if (account.category === "cash" || account.taxType === "cash") {
    const lower = (account.name ?? "").toLowerCase();
    if (lower.includes("gic") || lower.includes("term deposit")) {
      return "term_deposit";
    }
    return "cash_savings";
  }
  return "non_registered";
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const STANDARD_ASSET_CLASSES: ReadonlyArray<FireAssetClass> = [
  { id: "equities", name: "Equities", shortName: "Equities", color: "#4F46E5" },
  {
    id: "bonds",
    name: "Fixed Income / Bonds",
    shortName: "Bonds",
    color: "#059669",
  },
  {
    id: "cash",
    name: "Cash & Equivalents",
    shortName: "Cash",
    color: "#D97706",
  },
];

export const STANDARD_GEOGRAPHIES: ReadonlyArray<FireGeographyDefinition> = [
  { id: "canada", name: "Canada", shortName: "Canada", color: "#DC2626" },
  { id: "us", name: "United States", shortName: "US", color: "#2563EB" },
  {
    id: "intl_developed",
    name: "International Developed",
    shortName: "Int'l Dev",
    color: "#0891B2",
  },
  {
    id: "emerging",
    name: "Emerging Markets",
    shortName: "Emerging",
    color: "#7C3AED",
  },
];

const STANDARD_ASSET_CLASS_ID_SET = new Set<string>(
  STANDARD_ASSET_CLASSES.map((c) => c.id),
);
const STANDARD_GEOGRAPHY_ID_SET = new Set<string>(
  STANDARD_GEOGRAPHIES.map((g) => g.id),
);

export function isStandardAssetClassId(
  val: unknown,
): val is FireStandardAssetClassId {
  return typeof val === "string" && STANDARD_ASSET_CLASS_ID_SET.has(val);
}

export function isStandardGeographyId(val: unknown): val is FireGeographyId {
  return typeof val === "string" && STANDARD_GEOGRAPHY_ID_SET.has(val);
}

export const ASSET_CLASS_COLOR_PALETTE: ReadonlyArray<{
  hex: string;
  label: string;
}> = [
  { hex: "#4F46E5", label: "Indigo" },
  { hex: "#059669", label: "Emerald" },
  { hex: "#D97706", label: "Amber" },
  { hex: "#2563EB", label: "Blue" },
  { hex: "#0891B2", label: "Cyan" },
  { hex: "#7C3AED", label: "Violet" },
  { hex: "#DC2626", label: "Red" },
  { hex: "#DB2777", label: "Pink" },
];

export const UNALLOCATED_ASSET_CLASS_COLOR = "#94A3B8";
export const UNSPECIFIED_GEOGRAPHY_COLOR = "#94A3B8";

export const FIRE_PERSON_COLOR_PALETTE: ReadonlyArray<{
  hex: string;
  label: string;
}> = [
  { hex: "#2563EB", label: "Blue" },
  { hex: "#059669", label: "Emerald" },
  { hex: "#7C3AED", label: "Violet" },
  { hex: "#D97706", label: "Amber" },
  { hex: "#0891B2", label: "Cyan" },
  { hex: "#E11D48", label: "Rose" },
  { hex: "#0D9488", label: "Teal" },
  { hex: "#4F46E5", label: "Indigo" },
];

export const JOINT_OWNER_COLOR = "#64748B";

export function isValidHexColor(val: unknown): val is string {
  return typeof val === "string" && /^#[0-9A-Fa-f]{6}$/.test(val.trim());
}

export function getDefaultPersonColor(
  role: FirePerson["role"],
  indexFallback = 0,
): string {
  if (role === "primary") return "#2563EB";
  if (role === "spouse") return "#059669";
  const childPalette = [
    "#7C3AED",
    "#D97706",
    "#0891B2",
    "#E11D48",
    "#0D9488",
    "#4F46E5",
  ];
  return childPalette[Math.abs(indexFallback) % childPalette.length];
}

export function getPersonColor(
  personOrId: FirePerson | string | null | undefined,
  people: ReadonlyArray<FirePerson> = [],
): string {
  if (!personOrId) return JOINT_OWNER_COLOR;
  const person =
    typeof personOrId === "string"
      ? people.find((p) => p.id === personOrId)
      : personOrId;
  if (!person) return JOINT_OWNER_COLOR;
  if (isValidHexColor(person.color)) {
    return person.color.trim();
  }
  const idx = people.findIndex((p) => p.id === person.id);
  const childIdx =
    person.role === "child"
      ? Math.max(
          0,
          people
            .filter((p) => p.role === "child")
            .findIndex((p) => p.id === person.id),
        )
      : Math.max(0, idx);
  return getDefaultPersonColor(person.role, childIdx);
}

export function createEmptyPortfolio(
  asOfDate = getTodayIsoDate(),
): FirePortfolio {
  return {
    asOfDate,
    assets: [],
    securities: [],
    valuations: [],
  };
}

export function createEmptyExpenseWorksheet(): FireExpenseWorksheet {
  return {
    annualItems: [],
    periodicItems: [],
  };
}

export function createEmptyIncomeWorksheet(
  currentAge = DEFAULT_FIRE_ASSUMPTIONS.currentAge,
  portfolioGrowthPct = DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct,
): FireIncomeWorksheet {
  const currentYear = new Date().getFullYear();
  const birthYear = currentYear - Math.max(18, Math.round(currentAge));
  const primaryId = "person_primary";
  return {
    people: [
      {
        id: primaryId,
        name: "Primary Planner",
        role: "primary",
        birthYear,
        color: getDefaultPersonColor("primary"),
      },
    ],
    employmentItems: [],
    pensions: [
      {
        id: "pension_primary",
        personId: primaryId,
        cppAnnualAmount: 0,
        cppStartAge: 65,
        oasAnnualAmount: 0,
        oasStartAge: 65,
      },
    ],
    portfolioGrowthPct,
    applyGrowthToPostRetirement: false,
  };
}

export function createEmptyFireDocument(currency = "CAD"): FireDocument {
  return {
    version: 3,
    updatedAt: new Date().toISOString(),
    currency,
    assumptions: { ...DEFAULT_FIRE_ASSUMPTIONS },
    institutions: [],
    accounts: [],
    portfolio: createEmptyPortfolio(),
    lifeEvents: [],
    yearOverrides: {},
    expenseWorksheet: createEmptyExpenseWorksheet(),
    incomeWorksheet: createEmptyIncomeWorksheet(
      DEFAULT_FIRE_ASSUMPTIONS.currentAge,
      DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct,
    ),
  };
}
