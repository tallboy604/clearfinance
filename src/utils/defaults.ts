import type {
  AccountType,
  CategorizationRule,
  Category,
  LedgerDocument,
} from "../types/finance";

export const DEFAULT_CATEGORIES: Category[] = [
  // Expense Categories
  {
    id: "hb_cat_164",
    name: "🧒 Childcare",
    type: "expense",
    parentId: null,
    sortOrder: 1,
  },
  {
    id: "cat_childcare_activities",
    name: "🎨 Activities",
    type: "expense",
    parentId: "hb_cat_164",
    sortOrder: 2,
  },
  {
    id: "cat_childcare_extra_learning",
    name: "📚 Extra Learning",
    type: "expense",
    parentId: "hb_cat_164",
    sortOrder: 3,
  },
  {
    id: "cat_childcare_school",
    name: "🏫 School",
    type: "expense",
    parentId: "hb_cat_164",
    sortOrder: 4,
  },
  {
    id: "cat_childcare_sports",
    name: "⚽ Sports",
    type: "expense",
    parentId: "hb_cat_164",
    sortOrder: 5,
  },
  {
    id: "hb_cat_33",
    name: "👕 Clothing",
    type: "expense",
    parentId: null,
    sortOrder: 6,
  },
  {
    id: "hb_cat_159",
    name: "🎓 Education",
    type: "expense",
    parentId: null,
    sortOrder: 7,
  },
  {
    id: "hb_cat_40",
    name: "🎬 Entertainment",
    type: "expense",
    parentId: null,
    sortOrder: 8,
  },
  {
    id: "hb_cat_137",
    name: "💻 Electronics",
    type: "expense",
    parentId: "hb_cat_40",
    sortOrder: 9,
  },
  {
    id: "cat_entertainment_experiences",
    name: "🎟️ Experiences",
    type: "expense",
    parentId: "hb_cat_40",
    sortOrder: 10,
  },
  {
    id: "cat_entertainment_media_streaming",
    name: "📺 Media Streaming",
    type: "expense",
    parentId: "hb_cat_40",
    sortOrder: 11,
  },
  {
    id: "hb_cat_162",
    name: "🐾 Pets",
    type: "expense",
    parentId: "hb_cat_40",
    sortOrder: 12,
  },
  {
    id: "cat_entertainment_sports_gear",
    name: "🏋️ Sports gear",
    type: "expense",
    parentId: "hb_cat_40",
    sortOrder: 13,
  },
  {
    id: "hb_cat_136",
    name: "🧸 Toys",
    type: "expense",
    parentId: "hb_cat_40",
    sortOrder: 14,
  },
  {
    id: "hb_cat_42",
    name: "🍽️ Food",
    type: "expense",
    parentId: null,
    sortOrder: 15,
  },
  {
    id: "hb_cat_130",
    name: "🍴 Dining Out",
    type: "expense",
    parentId: "hb_cat_42",
    sortOrder: 16,
  },
  {
    id: "hb_cat_129",
    name: "🛒 Groceries",
    type: "expense",
    parentId: "hb_cat_42",
    sortOrder: 17,
  },
  {
    id: "hb_cat_151",
    name: "🎁 Gifts",
    type: "expense",
    parentId: null,
    sortOrder: 18,
  },
  {
    id: "hb_cat_152",
    name: "❤️ Charity",
    type: "expense",
    parentId: "hb_cat_151",
    sortOrder: 19,
  },
  {
    id: "hb_cat_155",
    name: "🩺 Health and Wellness",
    type: "expense",
    parentId: null,
    sortOrder: 20,
  },
  {
    id: "hb_cat_135",
    name: "🏠 Home",
    type: "expense",
    parentId: null,
    sortOrder: 21,
  },
  {
    id: "hb_cat_131",
    name: "🏡 Property",
    type: "expense",
    parentId: null,
    sortOrder: 22,
  },
  {
    id: "hb_cat_133",
    name: "🛡️ Insurance",
    type: "expense",
    parentId: "hb_cat_131",
    sortOrder: 23,
  },
  {
    id: "hb_cat_178",
    name: "🔧 Maintenance",
    type: "expense",
    parentId: "hb_cat_131",
    sortOrder: 24,
  },
  {
    id: "hb_cat_132",
    name: "🔑 Mortgage",
    type: "expense",
    parentId: "hb_cat_131",
    sortOrder: 25,
  },
  {
    id: "hb_cat_160",
    name: "📦 Moving",
    type: "expense",
    parentId: "hb_cat_131",
    sortOrder: 26,
  },
  {
    id: "hb_cat_134",
    name: "🏢 Strata Fees",
    type: "expense",
    parentId: "hb_cat_131",
    sortOrder: 27,
  },
  {
    id: "cat_property_tax",
    name: "🏛️ Tax",
    type: "expense",
    parentId: "hb_cat_131",
    sortOrder: 28,
  },
  {
    id: "hb_cat_139",
    name: "🚗 Transportation",
    type: "expense",
    parentId: null,
    sortOrder: 29,
  },
  {
    id: "hb_cat_141",
    name: "⛽ Gas",
    type: "expense",
    parentId: "hb_cat_139",
    sortOrder: 30,
  },
  {
    id: "hb_cat_150",
    name: "🅿️ Parking",
    type: "expense",
    parentId: "hb_cat_139",
    sortOrder: 31,
  },
  {
    id: "hb_cat_140",
    name: "🚆 Transit",
    type: "expense",
    parentId: "hb_cat_139",
    sortOrder: 32,
  },
  {
    id: "hb_cat_142",
    name: "🛡️ Vehicle Insurance",
    type: "expense",
    parentId: "hb_cat_139",
    sortOrder: 33,
  },
  {
    id: "hb_cat_143",
    name: "🛠️ Vehicle Maintenance",
    type: "expense",
    parentId: "hb_cat_139",
    sortOrder: 34,
  },
  {
    id: "hb_cat_182",
    name: "🚙 Vehicle Purchase",
    type: "expense",
    parentId: "hb_cat_139",
    sortOrder: 35,
  },
  {
    id: "hb_cat_144",
    name: "✈️ Travel",
    type: "expense",
    parentId: null,
    sortOrder: 36,
  },
  {
    id: "hb_cat_146",
    name: "🏨 Accommodation",
    type: "expense",
    parentId: "hb_cat_144",
    sortOrder: 37,
  },
  {
    id: "hb_cat_148",
    name: "🎭 Entertainment",
    type: "expense",
    parentId: "hb_cat_144",
    sortOrder: 38,
  },
  {
    id: "hb_cat_145",
    name: "🥗 Food",
    type: "expense",
    parentId: "hb_cat_144",
    sortOrder: 39,
  },
  {
    id: "hb_cat_149",
    name: "🛍️ Gifts",
    type: "expense",
    parentId: "hb_cat_144",
    sortOrder: 40,
  },
  {
    id: "hb_cat_147",
    name: "🚕 Transportation",
    type: "expense",
    parentId: "hb_cat_144",
    sortOrder: 41,
  },
  {
    id: "hb_cat_9",
    name: "💡 Utilities",
    type: "expense",
    parentId: null,
    sortOrder: 42,
  },
  {
    id: "hb_cat_177",
    name: "🏦 Bank Fees",
    type: "expense",
    parentId: "hb_cat_9",
    sortOrder: 43,
  },
  {
    id: "hb_cat_11",
    name: "📱 Cell Phone",
    type: "expense",
    parentId: "hb_cat_9",
    sortOrder: 44,
  },
  {
    id: "hb_cat_19",
    name: "⚡ Electricity",
    type: "expense",
    parentId: "hb_cat_9",
    sortOrder: 45,
  },
  {
    id: "hb_cat_173",
    name: "🔥 Gas",
    type: "expense",
    parentId: "hb_cat_9",
    sortOrder: 46,
  },
  {
    id: "hb_cat_165",
    name: "🌐 Internet",
    type: "expense",
    parentId: "hb_cat_9",
    sortOrder: 47,
  },
  {
    id: "hb_cat_26",
    name: "💧 Water & Sewer",
    type: "expense",
    parentId: "hb_cat_9",
    sortOrder: 48,
  },

  // Income Categories
  {
    id: "hb_cat_172",
    name: "📈 Bank Interest",
    type: "income",
    parentId: null,
    sortOrder: 49,
  },
  {
    id: "hb_cat_166",
    name: "🎉 Cashback & Bonuses",
    type: "income",
    parentId: null,
    sortOrder: 50,
  },
  {
    id: "cat_income_employment",
    name: "💼 Employment",
    type: "income",
    parentId: null,
    sortOrder: 51,
  },
  {
    id: "hb_cat_180",
    name: "🎁 Gifts",
    type: "income",
    parentId: null,
    sortOrder: 52,
  },
  {
    id: "hb_cat_176",
    name: "🏛️ Government Benefits",
    type: "income",
    parentId: null,
    sortOrder: 53,
  },
  {
    id: "cat_income_side_hustles",
    name: "🚀 Side Hustles",
    type: "income",
    parentId: null,
    sortOrder: 54,
  },
  {
    id: "hb_cat_158",
    name: "🧾 Tax Refund",
    type: "income",
    parentId: null,
    sortOrder: 55,
  },

  // Excluded / Transfers
  {
    id: "hb_cat_167",
    name: "💳 Credit Payments",
    type: "excluded",
    parentId: null,
    sortOrder: 56,
  },
  {
    id: "hb_cat_171",
    name: "🔄 Internal Transfers",
    type: "excluded",
    parentId: null,
    sortOrder: 57,
  },
];

export const DEFAULT_RULES: CategorizationRule[] = [];

export const DEFAULT_TRANSACTIONS_PAGE_SIZE = 20;
export const TRANSACTIONS_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export function normalizePageSize(value: unknown): number {
  const parsed = Number(value);
  if (
    Number.isFinite(parsed) &&
    TRANSACTIONS_PAGE_SIZE_OPTIONS.includes(
      parsed as (typeof TRANSACTIONS_PAGE_SIZE_OPTIONS)[number],
    )
  ) {
    return parsed;
  }
  return DEFAULT_TRANSACTIONS_PAGE_SIZE;
}

export function createEmptyLedger(currency = "CAD"): LedgerDocument {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    currency,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    tags: [],
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
    transactions: [],
    closedAccounts: [],
    accountTypes: {},
    accountNumbers: {},
    customAccounts: [],
    pageSize: DEFAULT_TRANSACTIONS_PAGE_SIZE,
    ignoredDuplicatePairs: [],
  };
}

export const ACCOUNT_TYPE_OPTIONS: { value: AccountType; label: string }[] = [
  { value: "cash", label: "Physical Cash" },
  { value: "chequing_savings", label: "Chequing/Savings" },
  { value: "credit", label: "Credit" },
  { value: "investment", label: "Investment" },
];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: "Physical Cash",
  chequing_savings: "Chequing/Savings",
  credit: "Credit",
  investment: "Investment",
};

export function isAccountType(val: unknown): val is AccountType {
  return (
    val === "cash" ||
    val === "chequing_savings" ||
    val === "credit" ||
    val === "investment"
  );
}

export function getAccountTypeLabel(type?: AccountType | null): string | null {
  if (!type) return null;
  return ACCOUNT_TYPE_LABELS[type] ?? null;
}

export const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export const FULL_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const currencyFormatterCache = new Map<string, Intl.NumberFormat>();

const decimalFormatterCache = new Map<string, Intl.NumberFormat>();

function getDecimalFormatter(noCents: boolean): Intl.NumberFormat {
  const dKey = noCents ? "1" : "0";
  const existing = decimalFormatterCache.get(dKey);
  if (existing) return existing;

  const digits = noCents ? 0 : 2;
  const formatter = new Intl.NumberFormat("en-CA", {
    style: "decimal",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  decimalFormatterCache.set(dKey, formatter);
  return formatter;
}

function getCurrencyFormatter(
  currency: string,
  noCents: boolean,
  omitSymbol = false,
): Intl.NumberFormat {
  if (omitSymbol) {
    return getDecimalFormatter(noCents);
  }
  const key = `${currency}:${noCents ? "1" : "0"}`;
  const existing = currencyFormatterCache.get(key);
  if (existing) return existing;

  const digits = noCents ? 0 : 2;
  const formatter = new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  currencyFormatterCache.set(key, formatter);
  return formatter;
}

export function formatCurrency(
  amount: number,
  currency = "CAD",
  options?: {
    showPlus?: boolean;
    compact?: boolean;
    wholeDollars?: boolean;
    omitSymbol?: boolean;
  },
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const omitSymbol = Boolean(options?.omitSymbol);
  if (options?.wholeDollars) {
    const rounded = Math.round(safeAmount);
    const absRounded = Math.abs(rounded);
    const formatted = getCurrencyFormatter(currency, true, omitSymbol).format(
      absRounded,
    );
    if (rounded < 0) return `-${formatted}`;
    if (rounded > 0 && options?.showPlus) return `+${formatted}`;
    return formatted;
  }

  const abs = Math.abs(safeAmount);
  const useCompact = Boolean(options?.compact && abs >= 100);
  const formatted = getCurrencyFormatter(
    currency,
    useCompact,
    omitSymbol,
  ).format(abs);
  if (safeAmount < -0.004) return `-${formatted}`;
  if (safeAmount > 0.004 && options?.showPlus) return `+${formatted}`;
  return formatted;
}

export {
  buildCategoryDisplayNameMap,
  getCategoryDisplayName,
} from "./categories";

export function generateId(prefix = "id"): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Masks an account number so only the last 4 alphanumeric characters (digits/letters)
 * remain visible by default. Separators like spaces or dashes are not counted toward the 4.
 */
export function maskAccountNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const alnumChars: string[] = [];
  for (let i = 0; i < trimmed.length; i += 1) {
    if (/[a-zA-Z0-9]/.test(trimmed[i])) {
      alnumChars.push(trimmed[i]);
    }
  }
  if (alnumChars.length === 0) return "••••";
  const last4 = alnumChars.slice(-4).join("");
  return `•••• ${last4}`;
}
