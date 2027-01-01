export type FireAccountCategory = "investment" | "cash" | "property" | "debt";

export type FireAccountTaxType =
  | "taxable"
  | "rrsp"
  | "tfsa"
  | "resp"
  | "cash"
  | "property"
  | "mortgage"
  | "loan"
  | "other";

export interface FireActiveDateRange {
  /** Optional inclusive start date (YYYY-MM-DD) */
  activeFrom?: string | null;
  /** Optional inclusive end date (YYYY-MM-DD) */
  activeTo?: string | null;
}

export interface FireAccount {
  id: string;
  name: string;
  institution: string;
  ownerId?: string | null;
  /** Optional specific household member IDs when this is a joint account (ownerId is null) */
  jointOwnerIds?: string[];
  category: FireAccountCategory;
  taxType: FireAccountTaxType;
  includeInFirePortfolio: boolean;
  closed?: boolean;
  /** Optional link to an account name from ClearCashflow */
  linkedCashflowAccount?: string | null;
  /** Optional account number (masked to last 4 digits by default in UI) */
  accountNumber?: string | null;
  /** Optional inclusive active start date (YYYY-MM-DD) */
  activeFrom?: string | null;
  /** Optional inclusive active end date (YYYY-MM-DD) */
  activeTo?: string | null;
}

export type FirePortfolioAssetType =
  "cash_savings" | "rrsp" | "tfsa" | "resp" | "non_registered" | "term_deposit";

export type FireStandardAssetClassId = "equities" | "bonds" | "cash";

export type FireGeographyId = "canada" | "us" | "intl_developed" | "emerging";

export interface FireAssetClass {
  id: FireStandardAssetClassId;
  name: string;
  shortName: string;
  color: string;
}

export interface FireAssetClassAllocation {
  assetClassId: FireStandardAssetClassId;
  percentage: number; // 0..100
}

export interface FireGeographyDefinition {
  id: FireGeographyId;
  name: string;
  shortName: string;
  color: string;
}

export interface FireGeographyAllocation {
  geographyId: FireGeographyId;
  percentage: number; // 0..100
}

export interface FireSecurity {
  id: string;
  /** Ticker or short identifier, e.g. "XEQT.TO", "VTI", "VFV.TO" */
  symbol: string;
  /** Descriptive name, e.g. "iShares Core Equity ETF Portfolio" */
  name: string;
  /** Latest unit / share price in plan currency */
  unitPrice: number;
  /** Optional YYYY-MM-DD date when unitPrice was recorded */
  priceAsOfDate?: string;
  /** Optional note */
  notes?: string;
  /** Shared Asset Class allocations inherited by linked assets unless overridden */
  allocations?: FireAssetClassAllocation[];
  /** Shared Geography allocations inherited by linked assets unless overridden */
  geographyAllocations?: FireGeographyAllocation[];
}

export interface FirePortfolioAsset {
  id: string;
  /** Linked FireAccount id; institution, ownerId, jointOwnerIds, and type are derived from this account */
  accountId?: string | null;
  institution: string;
  ownerId: string | null;
  /** Derived from linked account when ownerId is null */
  jointOwnerIds?: string[];
  name: string;
  type: FirePortfolioAssetType;
  value: number;
  /** Optional linked FireSecurity id; when set, value = units * security.unitPrice */
  securityId?: string | null;
  /** Number of shares/units held when linked to a FireSecurity */
  units?: number;
  /** When true alongside securityId, use this asset's own allocations instead of inheriting from the Security */
  overrideSecurityAllocations?: boolean;
  allocations?: FireAssetClassAllocation[];
  geographyAllocations?: FireGeographyAllocation[];
}

export interface FirePortfolioValuation {
  id: string;
  date: string; // YYYY-MM-DD
  values: Record<string, number>; // assetId -> dollar value
  /** Optional per-asset valuation dates (YYYY-MM-DD) when carried forward vs updated on date */
  assetDates?: Record<string, string>;
  /** Optional shared Stock/ETF unit prices recorded on this valuation date (securityId -> unitPrice) */
  securityPrices?: Record<string, number>;
  /** Optional per-asset share/unit counts recorded on this valuation date (assetId -> units) */
  assetUnits?: Record<string, number>;
  note?: string;
}

export interface FirePortfolio {
  asOfDate: string; // YYYY-MM-DD (synced with latest valuation date)
  assets: FirePortfolioAsset[];
  /** Shared Stocks & ETFs used to centralize valuation prices and allocations across accounts */
  securities?: FireSecurity[];
  /** @deprecated Legacy custom asset classes; replaced by standard retirement asset classes */
  assetClasses?: FireAssetClass[];
  valuations?: FirePortfolioValuation[];
}

export type FireLifeEventType =
  "income" | "expense" | "contribution" | "withdrawal";

export interface FireLifeEvent {
  id: string;
  name: string;
  type: FireLifeEventType;
  /** Annual dollar amount in today's dollars (or nominal if inflationIndexed is false) */
  amount: number;
  startAge: number;
  endAge: number | null;
  inflationIndexed: boolean;
}

export interface FireYearOverride {
  year: number;
  /** Optional override in today's dollars */
  annualIncome?: number | null;
  /** Optional override in today's dollars */
  annualExpenses?: number | null;
  note?: string;
}

export type FireTaxBaseMode =
  "higher_of_income_or_expenses" | "income" | "expenses";

export interface FireTaxBracket {
  id: string;
  /** Upper threshold in today's dollars; null represents the top open-ended bracket */
  upToAmount: number | null;
  /** Average (effective) tax rate (%) applied when taxable base falls in this bracket */
  ratePct: number;
}

export interface FireAssumptions {
  currentAge: number;
  targetRetirementAge: number;
  lifeExpectancyAge: number;
  annualIncome: number;
  annualExpenses: number;
  retirementExpenseRatioPct: number;
  incomeGrowthRatePct: number;
  inflationRatePct: number;
  preRetirementReturnPct: number;
  postRetirementReturnPct: number;
  matchPreRetirementReturn?: boolean;
  safeWithdrawalRatePct: number;
  retirementTaxRatePct: number;
  taxBaseMode?: FireTaxBaseMode;
  taxBracketsEnabled?: boolean;
  taxBrackets?: FireTaxBracket[];
  taxIncomeSplittingEnabled?: boolean;
  taxSplitPrimaryPct?: number;
  annualIncomeOverride?: number | null;
  annualExpensesOverride?: number | null;
  startingPortfolioOverride: number | null;
  displayInRealDollars: boolean;
}

export interface FireAnnualExpenseItem {
  id: string;
  categoryId?: string | null;
  name: string;
  historical12mAmount: number;
  projectedAnnualAmount: number;
  notes?: string;
}

export interface FirePeriodicExpenseItem {
  id: string;
  name: string;
  estimatedCost: number;
  isRecurring?: boolean;
  frequencyYears: number;
  startingYear: number;
  occurrences?: number | null;
  endYear?: number | null;
  notes?: string;
}

export interface FireExpenseWorksheet {
  annualItems: FireAnnualExpenseItem[];
  periodicItems: FirePeriodicExpenseItem[];
  populatedFromPeriodLabel?: string;
  populatedAt?: string;
}

export type FirePersonRole = "primary" | "spouse" | "child";

export interface FirePerson {
  id: string;
  name: string;
  role: FirePersonRole;
  birthYear: number;
  color?: string;
}

export interface FireEmploymentIncomeItem {
  id: string;
  label: string;
  personId?: string | null;
  annualAmount: number;
  annualGrowthPct: number;
  inflationIndexed?: boolean;
  startYear?: number | null;
  endYear?: number | null;
  continueInRetirement?: boolean;
  notes?: string;
}

export interface FirePensionPlan {
  id: string;
  personId: string;
  cppAnnualAmount: number;
  cppStartAge: number;
  cppNotes?: string;
  oasAnnualAmount: number;
  oasStartAge: number;
  oasNotes?: string;
}

export interface FireCustomPensionItem {
  id: string;
  personId: string;
  name: string;
  annualAmount: number;
  startAge: number;
  endAge?: number | null;
  inflationIndexed: boolean;
  notes?: string;
}

export interface FireWindfallIncomeItem {
  id: string;
  name: string;
  personId?: string | null;
  year: number;
  amount: number;
  inflationIndexed: boolean;
  notes?: string;
}

export interface FireIncomeWorksheet {
  people: FirePerson[];
  employmentItems: FireEmploymentIncomeItem[];
  pensions: FirePensionPlan[];
  customPensions?: FireCustomPensionItem[];
  windfallItems?: FireWindfallIncomeItem[];
  portfolioGrowthPct: number;
  applyGrowthToPostRetirement?: boolean;
}

export type ChecklistUseCase =
  | "portfolio"
  | "full_planning"
  | "quick_planning"
  | "portfolio_full"
  | "portfolio_quick";

export type ChecklistButtonPosition =
  "top-right" | "top-left" | "bottom-right" | "bottom-left";

export interface FireSetupChecklistState {
  /** Checklist item IDs manually checked off by the user */
  checkedIds: string[];
  /** Auto-detected item IDs manually unchecked by the user */
  uncheckedAutoIds?: string[];
  /** Whether the user dismissed the Horizon Projection setup banner */
  bannerDismissed?: boolean;
  /** Whether the user hid the floating Setup Checklist button */
  buttonHidden?: boolean;
  /** Preferred corner for the floating Setup Checklist button */
  buttonPosition?: ChecklistButtonPosition;
  /** Selected onboarding focus that customizes checklist items */
  useCase?: ChecklistUseCase;
}

export interface FireModelingSettings {
  /** Link asset weights to Portfolio asset classes or use custom mix override */
  usePortfolioMix: boolean;
  customEquityPct: number;
  customBondPct: number;
  customCashPct: number;
  /** Expected nominal arithmetic return & volatility (std dev) per asset class */
  equityMeanPct: number;
  equityStdDevPct: number;
  bondMeanPct: number;
  bondStdDevPct: number;
  cashMeanPct: number;
  cashStdDevPct: number;
  /** Annual CPI inflation volatility around the world assumption baseline */
  inflationStdDevPct: number;
  /** Annual correlation between equity and bond returns (-1 to 1) */
  equityBondCorr: number;
  /** Number of simulated Monte Carlo paths */
  trialCount: number;
  /** Deterministic PRNG seed for stable comparison across dollar-basis toggles */
  seed: number;
  /** Wrap historical cohorts past 2024 back to 1928 for long horizons */
  wrapHistoricalPeriods: boolean;
}

export type StockQuoteProvider = "alpha_vantage" | "finnhub";

export interface FireDocument {
  version: number;
  updatedAt: string;
  currency: string;
  darkMode?: boolean;
  assumptions: FireAssumptions;
  institutions: string[];
  /** Optional active date ranges keyed by lowercase trimmed institution name */
  institutionActiveRanges?: Record<string, FireActiveDateRange>;
  accounts: FireAccount[];
  portfolio: FirePortfolio;
  lifeEvents: FireLifeEvent[];
  yearOverrides: Record<number, FireYearOverride>;
  expenseWorksheet?: FireExpenseWorksheet;
  incomeWorksheet?: FireIncomeWorksheet;
  setupChecklist?: FireSetupChecklistState;
  modelingSettings?: FireModelingSettings;
  /** Preferred provider for manual Stock & ETF price lookups */
  stockQuoteProvider?: StockQuoteProvider;
  /** Optional user-supplied Alpha Vantage API key stored in the .cfire.json document */
  alphaVantageApiKey?: string;
  /** Optional user-supplied Finnhub API key stored in the .cfire.json document */
  finnhubApiKey?: string;
}
