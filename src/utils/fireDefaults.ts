import {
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
  FireLifeEvent,
  FirePortfolio,
  FirePortfolioAsset,
  FirePortfolioAssetType,
  FirePortfolioValuation,
  FireStandardAssetClassId,
} from '../types/fire';
import { generateId } from './defaults';

export type WorldAssumptionPresetId = 'pessimistic' | 'realistic' | 'optimistic';

export type WorldAssumptionValues = Pick<
  FireAssumptions,
  | 'lifeExpectancyAge'
  | 'inflationRatePct'
  | 'preRetirementReturnPct'
  | 'postRetirementReturnPct'
  | 'matchPreRetirementReturn'
  | 'safeWithdrawalRatePct'
  | 'retirementExpenseRatioPct'
  | 'incomeGrowthRatePct'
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
    id: 'pessimistic',
    label: 'Pessimistic',
    description: 'Longer horizon, higher inflation, cautious returns & tighter withdrawal rate.',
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
    id: 'realistic',
    label: 'Realistic',
    description: 'Average longevity, 2.5% inflation, moderate 6% return & 4% Trinity SWR.',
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
    id: 'optimistic',
    label: 'Optimistic',
    description: 'Lower inflation, stronger 7.5% growth, higher SWR & leaner retirement spend.',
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
  targetRetirementAge: 50,
  lifeExpectancyAge: 88,
  annualIncome: 150000,
  annualExpenses: 80000,
  retirementExpenseRatioPct: 80,
  incomeGrowthRatePct: 2.5,
  inflationRatePct: 2.5,
  preRetirementReturnPct: 6.0,
  postRetirementReturnPct: 6.0,
  matchPreRetirementReturn: true,
  safeWithdrawalRatePct: 4.0,
  retirementTaxRatePct: 12.0,
  annualIncomeOverride: null,
  annualExpensesOverride: null,
  startingPortfolioOverride: null,
  displayInRealDollars: false,
};

export const FIRE_ACCOUNT_CATEGORY_OPTIONS: Array<{
  value: FireAccountCategory;
  label: string;
}> = [
  { value: 'investment', label: 'Investment' },
  { value: 'cash', label: 'Cash & Savings' },
  { value: 'property', label: 'Property / Real Asset' },
  { value: 'debt', label: 'Liability / Debt' },
];

export const FIRE_ACCOUNT_TAX_OPTIONS: Array<{
  value: FireAccountTaxType;
  label: string;
}> = [
  { value: 'rrsp', label: 'RRSP' },
  { value: 'tfsa', label: 'TFSA' },
  { value: 'taxable', label: 'Non-Registered / Taxable' },
  { value: 'resp', label: 'RESP' },
  { value: 'cash', label: 'Chequing / HISA' },
  { value: 'property', label: 'Real Estate' },
  { value: 'mortgage', label: 'Mortgage' },
  { value: 'loan', label: 'Loan / Line of Credit' },
  { value: 'other', label: 'Other' },
];

export const FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS: Array<{
  value: FirePortfolioAssetType;
  label: string;
  isRegistered: boolean;
}> = [
  { value: 'cash_savings', label: 'Cash & Savings', isRegistered: false },
  { value: 'rrsp', label: 'RRSP', isRegistered: true },
  { value: 'tfsa', label: 'TFSA', isRegistered: true },
  { value: 'resp', label: 'RESP', isRegistered: true },
  { value: 'non_registered', label: 'Non-Registered', isRegistered: false },
  { value: 'term_deposit', label: 'Term Deposit', isRegistered: false },
];

export function getFireCategoryLabel(cat: FireAccountCategory): string {
  return FIRE_ACCOUNT_CATEGORY_OPTIONS.find((o) => o.value === cat)?.label ?? cat;
}

export function getFireTaxTypeLabel(taxType: FireAccountTaxType): string {
  return FIRE_ACCOUNT_TAX_OPTIONS.find((o) => o.value === taxType)?.label ?? taxType;
}

export function getPortfolioAssetTypeLabel(type: FirePortfolioAssetType): string {
  return FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

export function isRegisteredPortfolioAssetType(type: FirePortfolioAssetType): boolean {
  return FIRE_PORTFOLIO_ASSET_TYPE_OPTIONS.find((o) => o.value === type)?.isRegistered ?? false;
}

export function mapAccountToPortfolioAssetType(
  account: Pick<FireAccount, 'taxType' | 'category' | 'name'>
): FirePortfolioAssetType {
  if (account.taxType === 'rrsp') return 'rrsp';
  if (account.taxType === 'tfsa') return 'tfsa';
  if (account.taxType === 'resp') return 'resp';
  if (account.category === 'cash' || account.taxType === 'cash') {
    const lower = (account.name ?? '').toLowerCase();
    if (lower.includes('gic') || lower.includes('term deposit')) {
      return 'term_deposit';
    }
    return 'cash_savings';
  }
  return 'non_registered';
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const STANDARD_ASSET_CLASSES: ReadonlyArray<FireAssetClass> = [
  { id: 'equities', name: 'Equities', shortName: 'Equities', color: '#4F46E5' },
  { id: 'bonds', name: 'Fixed Income / Bonds', shortName: 'Bonds', color: '#059669' },
  { id: 'cash', name: 'Cash & Equivalents', shortName: 'Cash', color: '#D97706' },
];

export const STANDARD_GEOGRAPHIES: ReadonlyArray<FireGeographyDefinition> = [
  { id: 'canada', name: 'Canada', shortName: 'Canada', color: '#DC2626' },
  { id: 'us', name: 'United States', shortName: 'US', color: '#2563EB' },
  { id: 'intl_developed', name: 'International Developed', shortName: "Int'l Dev", color: '#0891B2' },
  { id: 'emerging', name: 'Emerging Markets', shortName: 'Emerging', color: '#7C3AED' },
];

const STANDARD_ASSET_CLASS_ID_SET = new Set<string>(STANDARD_ASSET_CLASSES.map((c) => c.id));
const STANDARD_GEOGRAPHY_ID_SET = new Set<string>(STANDARD_GEOGRAPHIES.map((g) => g.id));

export function isStandardAssetClassId(val: unknown): val is FireStandardAssetClassId {
  return typeof val === 'string' && STANDARD_ASSET_CLASS_ID_SET.has(val);
}

export function isStandardGeographyId(val: unknown): val is FireGeographyId {
  return typeof val === 'string' && STANDARD_GEOGRAPHY_ID_SET.has(val);
}

export const ASSET_CLASS_COLOR_PALETTE: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: '#059669', label: 'Emerald' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#2563EB', label: 'Blue' },
  { hex: '#0891B2', label: 'Cyan' },
  { hex: '#7C3AED', label: 'Violet' },
  { hex: '#DC2626', label: 'Red' },
  { hex: '#DB2777', label: 'Pink' },
];

export const UNALLOCATED_ASSET_CLASS_COLOR = '#94A3B8';
export const UNSPECIFIED_GEOGRAPHY_COLOR = '#94A3B8';

export function createEmptyPortfolio(asOfDate = getTodayIsoDate()): FirePortfolio {
  return {
    asOfDate,
    assets: [],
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
  portfolioGrowthPct = DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct
): FireIncomeWorksheet {
  const currentYear = new Date().getFullYear();
  const birthYear = currentYear - Math.max(18, Math.round(currentAge));
  const primaryId = 'person_primary';
  return {
    people: [
      {
        id: primaryId,
        name: 'Primary Planner',
        role: 'primary',
        birthYear,
      },
    ],
    employmentItems: [],
    pensions: [
      {
        id: 'pension_primary',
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

export function createEmptyFireDocument(currency = 'CAD'): FireDocument {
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
      DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct
    ),
  };
}

export function createSampleFireDocument(currency = 'CAD'): FireDocument {
  const institutions = ['Wealthsimple', 'Questrade', 'TD Bank'];

  const accounts: FireAccount[] = [
    {
      id: 'fa_ws_rrsp',
      name: 'Wealthsimple RRSP',
      institution: 'Wealthsimple',
      ownerId: 'person_primary',
      category: 'investment',
      taxType: 'rrsp',
      includeInFirePortfolio: true,
    },
    {
      id: 'fa_ws_tfsa',
      name: 'Wealthsimple TFSA',
      institution: 'Wealthsimple',
      ownerId: 'person_primary',
      category: 'investment',
      taxType: 'tfsa',
      includeInFirePortfolio: true,
    },
    {
      id: 'fa_qt_taxable',
      name: 'Questrade Non-Registered',
      institution: 'Questrade',
      ownerId: 'person_primary',
      category: 'investment',
      taxType: 'taxable',
      includeInFirePortfolio: true,
    },
    {
      id: 'fa_td_hisa',
      name: 'TD Everyday & HISA',
      institution: 'TD Bank',
      ownerId: 'person_primary',
      category: 'cash',
      taxType: 'cash',
      includeInFirePortfolio: true,
    },
    {
      id: 'fa_td_gic',
      name: 'TD 1-Year GIC Ladder',
      institution: 'TD Bank',
      ownerId: 'person_primary',
      category: 'cash',
      taxType: 'cash',
      includeInFirePortfolio: true,
    },
  ];

  const rrspId = 'asset_sample_ws_rrsp';
  const tfsaId = 'asset_sample_ws_tfsa';
  const nonRegId = 'asset_sample_qt_nonreg';
  const hisaId = 'asset_sample_td_hisa';
  const gicId = 'asset_sample_td_gic';

  const portfolioAssets: FirePortfolioAsset[] = [
    {
      id: rrspId,
      accountId: 'fa_ws_rrsp',
      institution: 'Wealthsimple',
      ownerId: 'person_primary',
      name: 'RRSP Index Portfolio',
      type: 'rrsp',
      value: 325000,
      allocations: [
        { assetClassId: 'equities', percentage: 75 },
        { assetClassId: 'bonds', percentage: 25 },
      ],
      geographyAllocations: [
        { geographyId: 'canada', percentage: 35 },
        { geographyId: 'us', percentage: 40 },
        { geographyId: 'intl_developed', percentage: 20 },
        { geographyId: 'emerging', percentage: 5 },
      ],
    },
    {
      id: tfsaId,
      accountId: 'fa_ws_tfsa',
      institution: 'Wealthsimple',
      ownerId: 'person_primary',
      name: 'TFSA Global Equity ETFs',
      type: 'tfsa',
      value: 198000,
      allocations: [{ assetClassId: 'equities', percentage: 100 }],
      geographyAllocations: [
        { geographyId: 'canada', percentage: 30 },
        { geographyId: 'us', percentage: 45 },
        { geographyId: 'intl_developed', percentage: 18 },
        { geographyId: 'emerging', percentage: 7 },
      ],
    },
    {
      id: nonRegId,
      accountId: 'fa_qt_taxable',
      institution: 'Questrade',
      ownerId: 'person_primary',
      name: 'Margin / Non-Registered ETFs',
      type: 'non_registered',
      value: 169000,
      allocations: [
        { assetClassId: 'equities', percentage: 85 },
        { assetClassId: 'bonds', percentage: 15 },
      ],
      geographyAllocations: [
        { geographyId: 'canada', percentage: 45 },
        { geographyId: 'us', percentage: 35 },
        { geographyId: 'intl_developed', percentage: 15 },
        { geographyId: 'emerging', percentage: 5 },
      ],
    },
    {
      id: hisaId,
      accountId: 'fa_td_hisa',
      institution: 'TD Bank',
      ownerId: 'person_primary',
      name: 'High-Interest Emergency Cash',
      type: 'cash_savings',
      value: 24000,
      allocations: [{ assetClassId: 'cash', percentage: 100 }],
      geographyAllocations: [{ geographyId: 'canada', percentage: 100 }],
    },
    {
      id: gicId,
      accountId: 'fa_td_gic',
      institution: 'TD Bank',
      ownerId: 'person_primary',
      name: '1-Year Cashable GIC',
      type: 'term_deposit',
      value: 18000,
      allocations: [{ assetClassId: 'cash', percentage: 100 }],
      geographyAllocations: [{ geographyId: 'canada', percentage: 100 }],
    },
  ];

  const todayIso = getTodayIsoDate();
  const baseYear = new Date().getFullYear();
  const valuations: FirePortfolioValuation[] = [
    {
      id: 'val_sample_1',
      date: `${baseYear - 4}-12-31`,
      note: 'Year-end baseline',
      values: {
        [rrspId]: 205000,
        [tfsaId]: 112000,
        [nonRegId]: 74000,
        [hisaId]: 28000,
        [gicId]: 26000,
      },
    },
    {
      id: 'val_sample_2',
      date: `${baseYear - 3}-12-31`,
      note: 'Year-end review',
      values: {
        [rrspId]: 232000,
        [tfsaId]: 131000,
        [nonRegId]: 92000,
        [hisaId]: 25000,
        [gicId]: 25000,
      },
    },
    {
      id: 'val_sample_3',
      date: `${baseYear - 2}-12-31`,
      note: 'Year-end review',
      values: {
        [rrspId]: 268000,
        [tfsaId]: 156000,
        [nonRegId]: 121000,
        [hisaId]: 22000,
        [gicId]: 22000,
      },
    },
    {
      id: 'val_sample_4',
      date: `${baseYear - 1}-12-31`,
      note: 'Year-end review',
      values: {
        [rrspId]: 298000,
        [tfsaId]: 179000,
        [nonRegId]: 148000,
        [hisaId]: 23000,
        [gicId]: 20000,
      },
    },
    {
      id: 'val_sample_5',
      date: todayIso,
      note: 'Current valuation',
      values: {
        [rrspId]: 325000,
        [tfsaId]: 198000,
        [nonRegId]: 169000,
        [hisaId]: 24000,
        [gicId]: 18000,
      },
    },
  ];

  const lifeEvents: FireLifeEvent[] = [
    {
      id: generateId('evt'),
      name: 'Mortgage Paid Off (Lower Housing Cost)',
      type: 'expense',
      amount: -20000,
      startAge: 48,
      endAge: null,
      inflationIndexed: true,
    },
  ];

  const expenseWorksheet: FireExpenseWorksheet = {
    populatedFromPeriodLabel: 'Sample 12-Month Baseline',
    annualItems: [
      {
        id: 'exp_ann_housing',
        name: 'Housing & Utilities',
        historical12mAmount: 31200,
        projectedAnnualAmount: 31200,
        notes: 'Mortgage, property tax, hydro, internet',
      },
      {
        id: 'exp_ann_food',
        name: 'Food & Groceries',
        historical12mAmount: 13800,
        projectedAnnualAmount: 14000,
        notes: 'Groceries and dining out',
      },
      {
        id: 'exp_ann_transport',
        name: 'Transportation & Insurance',
        historical12mAmount: 8400,
        projectedAnnualAmount: 8400,
        notes: 'Fuel, transit, auto insurance',
      },
      {
        id: 'exp_ann_health',
        name: 'Healthcare & Personal',
        historical12mAmount: 6200,
        projectedAnnualAmount: 6400,
        notes: 'Dental, fitness, clothing',
      },
      {
        id: 'exp_ann_leisure',
        name: 'Entertainment & Annual Travel',
        historical12mAmount: 8000,
        projectedAnnualAmount: 8000,
        notes: 'Weekend trips, streaming, hobbies',
      },
    ],
    periodicItems: [
      {
        id: 'exp_per_car',
        name: 'Vehicle Replacement',
        estimatedCost: 36000,
        frequencyYears: 8,
        startingYear: 2029,
        notes: 'Next replacement planned for 2029',
      },
      {
        id: 'exp_per_home',
        name: 'Roof, HVAC & Major Home Repairs',
        estimatedCost: 25000,
        frequencyYears: 10,
        startingYear: 2028,
        notes: 'Major maintenance reserve',
      },
      {
        id: 'exp_per_trip',
        name: 'Major International Family Trip',
        estimatedCost: 15000,
        frequencyYears: 3,
        startingYear: 2027,
        notes: 'Every 3 years',
      },
    ],
  };

  const currentYear = new Date().getFullYear();
  const incomeWorksheet: FireIncomeWorksheet = {
    people: [
      {
        id: 'person_primary',
        name: 'Primary Planner',
        role: 'primary',
        birthYear: currentYear - DEFAULT_FIRE_ASSUMPTIONS.currentAge,
      },
    ],
    employmentItems: [
      {
        id: 'emp_primary_salary',
        label: 'Base Employment Salary',
        personId: 'person_primary',
        annualAmount: 135000,
        annualGrowthPct: 2.5,
        notes: 'Full-time employment',
      },
      {
        id: 'emp_primary_bonus',
        label: 'Annual Performance Bonus',
        personId: 'person_primary',
        annualAmount: 15000,
        annualGrowthPct: 2.5,
        notes: 'Target annual bonus',
      },
    ],
    pensions: [
      {
        id: 'pension_primary',
        personId: 'person_primary',
        cppAnnualAmount: 13500,
        cppStartAge: 65,
        oasAnnualAmount: 8500,
        oasStartAge: 65,
      },
    ],
    portfolioGrowthPct: DEFAULT_FIRE_ASSUMPTIONS.preRetirementReturnPct,
    applyGrowthToPostRetirement: false,
  };

  return {
    version: 3,
    updatedAt: new Date().toISOString(),
    currency,
    assumptions: { ...DEFAULT_FIRE_ASSUMPTIONS },
    institutions,
    accounts,
    portfolio: {
      asOfDate: todayIso,
      assets: portfolioAssets,
      valuations,
    },
    lifeEvents,
    yearOverrides: {},
    expenseWorksheet,
    incomeWorksheet,
  };
}
