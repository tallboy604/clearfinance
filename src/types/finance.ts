export type FlowType = "income" | "expense" | "excluded";

export interface Category {
  id: string;
  name: string;
  type: FlowType;
  parentId: string | null;
  sortOrder: number;
}

export interface Tag {
  id: string;
  name: string;
  color?: string;
  sortOrder: number;
}

export type RuleMatchType = "contains" | "startsWith" | "regex";

export type RuleAppliesTo = "all" | "expense" | "income";

export interface CategorizationRule {
  id: string;
  keyword: string;
  keywords?: string[];
  matchType: RuleMatchType;
  categoryId: string;
  appliesTo: RuleAppliesTo;
  tagIds?: string[];
  priority: number;
  enabled: boolean;
}

export type TransactionSource =
  "csv" | "ofx" | "qfx" | "xlsx" | "xhb" | "manual";

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  originalDescription: string;
  /** Signed amount: positive for inflows/refunds, negative for outflows/expenses */
  amount: number;
  account: string;
  categoryId: string | null;
  notes: string;
  source: TransactionSource;
  importHash: string;
  autoMatchedRuleId?: string;
  tagIds?: string[];
}

export type AccountType = "cash" | "chequing_savings" | "credit" | "investment";

export type ExportColumnKey =
  | "date"
  | "description"
  | "originalDescription"
  | "account"
  | "category"
  | "tags"
  | "type"
  | "amount"
  | "currency"
  | "notes"
  | "source"
  | "id";

export type ExportDateFormat =
  | "YYYY-MM-DD"
  | "YYYY/MM/DD"
  | "MM/DD/YYYY"
  | "DD/MM/YYYY"
  | "YYYYMMDD"
  | "MMM D, YYYY";

export interface ExportColumnConfig {
  key: ExportColumnKey;
  label: string;
  enabled: boolean;
}

export interface TabularExportFormatSettings {
  dateFormat: ExportDateFormat;
  includeHeaderRow: boolean;
  columns: ExportColumnConfig[];
  sheetName?: string;
}

import type { ChecklistButtonPosition } from "./fire";

export type { ChecklistButtonPosition };

export type CashflowChecklistUseCase = "import_history" | "manual_tracking";

export interface CashflowSetupChecklistState {
  /** Checklist item IDs manually checked off by the user */
  checkedIds: string[];
  /** Auto-detected item IDs manually unchecked by the user */
  uncheckedAutoIds?: string[];
  /** Whether the user dismissed any setup banner */
  bannerDismissed?: boolean;
  /** Whether the user hid the floating Setup Checklist button */
  buttonHidden?: boolean;
  /** Preferred corner for the floating Setup Checklist button */
  buttonPosition?: ChecklistButtonPosition;
  /** Selected onboarding workflow that customizes checklist items */
  useCase?: CashflowChecklistUseCase;
}

export interface TransactionExportSettings {
  csv: TabularExportFormatSettings;
  xlsx: TabularExportFormatSettings;
  syncXlsxWithCsv: boolean;
}

export interface LedgerDocument {
  version: number;
  updatedAt: string;
  currency: string;
  categories: Category[];
  tags?: Tag[];
  rules: CategorizationRule[];
  transactions: Transaction[];
  closedAccounts?: string[];
  accountTypes?: Record<string, AccountType>;
  accountNumbers?: Record<string, string>;
  customAccounts?: string[];
  darkMode?: boolean;
  pageSize?: number;
  ignoredDuplicatePairs?: string[];
  exportSettings?: TransactionExportSettings;
  setupChecklist?: CashflowSetupChecklistState;
}

export interface ParsedImportRow {
  tempId: string;
  date: string;
  description: string;
  originalDescription: string;
  amount: number;
  account: string;
  source: TransactionSource;
  importHash: string;
  suggestedCategoryId: string | null;
  suggestedTagIds?: string[];
  sourceCategoryId?: string | null;
  matchedRuleId?: string;
  isDuplicate: boolean;
  duplicateSource?: "ledger" | "batch";
  selected: boolean;
  rawMeta?: string;
}

export interface DrillDownContext {
  title: string;
  subtitle: string;
  year?: number | "all";
  month?: number | null; // 0..11
  months?: number[]; // optional multi-month filter (0..11)
  startYm?: string; // optional inclusive 'YYYY-MM'
  endYm?: string; // optional inclusive 'YYYY-MM'
  yms?: string[]; // optional explicit 'YYYY-MM' list
  categoryId?: string | "uncategorized" | null;
  categoryIds?: Array<string | "uncategorized">; // optional multi-category filter
  tagId?: string | "untagged" | "tagged" | null;
  tagIds?: Array<string | "untagged">; // optional multi-tag filter
  includeChildren?: boolean;
  flowType?: FlowType | "all";
  account?: string | null;
  includeExcluded?: boolean;
  amountSign?: "positive" | "negative";
}
