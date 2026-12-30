import {
  CashflowChecklistUseCase,
  Category,
  CategorizationRule,
  LedgerDocument,
} from '../types/finance';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from './defaults';
import type { NavTab } from '../components/AppNavigation';
import type { ReportSubTab } from '../components/AnnualReportView';
import type { SettingsSubTab } from './urlRouting';

export type CashflowChecklistStage = 'prepare' | 'track';

export interface CashflowChecklistDestination {
  label: string;
  tab: NavTab;
  settingsSubTab?: SettingsSubTab;
  reportSubTab?: ReportSubTab;
  action?: 'open-import' | 'open-add-tx' | 'filter-uncategorized';
}

export interface CashflowChecklistItem {
  id: string;
  stepNumber: number;
  stage: CashflowChecklistStage;
  title: string;
  description: string;
  tip: string;
  optional?: boolean;
  isAutoCompleted: boolean;
  isChecked: boolean;
  statusDetail: string;
  destination?: CashflowChecklistDestination;
}

export interface CashflowChecklistSummary {
  useCase: CashflowChecklistUseCase;
  useCaseMeta: CashflowUseCaseMeta;
  prepareItems: CashflowChecklistItem[];
  trackItems: CashflowChecklistItem[];
  allItems: CashflowChecklistItem[];
  prepareCompletedCount: number;
  prepareTotalCount: number;
  trackCompletedCount: number;
  trackTotalCount: number;
  completedCount: number;
  totalCount: number;
  optionalCompletedCount: number;
  optionalTotalCount: number;
  completionPct: number;
  isCoreComplete: boolean;
  hasAnyManualChecks: boolean;
}

export interface CashflowUseCaseMeta {
  id: CashflowChecklistUseCase;
  label: string;
  shortLabel: string;
  welcomeDescription: string;
  prepareHint: string;
  trackHint: string;
}

export const DEFAULT_CASHFLOW_USE_CASE: CashflowChecklistUseCase = 'import_history';

export const CHECKLIST_USE_CASES: CashflowUseCaseMeta[] = [
  {
    id: 'import_history',
    label: 'Import bank statements & catch up',
    shortLabel: 'Import History',
    welcomeDescription:
      'Import CSV, Excel (.xlsx), OFX/QFX, or HomeBank files from your bank, automate categorization rules, and inspect cashflow reports.',
    prepareHint:
      'Review your categories and add your financial accounts before importing bank files.',
    trackHint:
      'Import statements, refine categorization rules, categorize remaining rows, and inspect reports.',
  },
  {
    id: 'manual_tracking',
    label: 'Track transactions manually going forward',
    shortLabel: 'Manual Tracking',
    welcomeDescription:
      'Customize your categories and accounts, then log expenses and income one by one as your cashflow happens.',
    prepareHint:
      'Set up your categories and financial accounts so new entries land in the right bucket.',
    trackHint:
      'Record your first transaction, optionally add project tags, and inspect your reports.',
  },
];

export interface CashflowPageTodos {
  categoriesReview: boolean;
  accounts: boolean;
  rules: boolean;
  settings: boolean;
  transactionsEmpty: boolean;
  transactionsUncategorized: boolean;
  reports: boolean;
  byNavTab: Partial<Record<NavTab, string>>;
}

export function normalizeCashflowUseCase(raw: unknown): CashflowChecklistUseCase {
  if (raw === 'manual_tracking') return 'manual_tracking';
  return 'import_history';
}

export function getCashflowUseCaseMeta(useCase?: CashflowChecklistUseCase): CashflowUseCaseMeta {
  const normalized = normalizeCashflowUseCase(useCase);
  return CHECKLIST_USE_CASES.find((u) => u.id === normalized) ?? CHECKLIST_USE_CASES[0];
}

function areCategoriesModifiedFromDefaults(categories: Category[]): boolean {
  if (categories.length !== DEFAULT_CATEGORIES.length) return true;
  const serialize = (list: Category[]) =>
    list
      .map((c) => `${c.id}|${c.name.trim()}|${c.type}|${c.parentId ?? ''}`)
      .sort()
      .join(';;');
  return serialize(categories) !== serialize(DEFAULT_CATEGORIES);
}

function areRulesModifiedFromDefaults(rules: CategorizationRule[]): boolean {
  if (rules.length !== DEFAULT_RULES.length) return true;
  const serialize = (list: CategorizationRule[]) =>
    list
      .map(
        (r) =>
          `${r.id}|${r.priority}|${r.matchType}|${r.appliesTo}|${r.categoryId}|${Boolean(r.enabled)}|${r.keyword}|${(r.keywords ?? []).join(',')}`
      )
      .join(';;');
  return serialize(rules) !== serialize(DEFAULT_RULES);
}

function numberChecklistItems<T extends { stepNumber: number }>(items: T[]): T[] {
  return items.map((item, idx) => ({ ...item, stepNumber: idx + 1 }));
}

export function buildCashflowChecklistSummary(
  ledger: LedgerDocument,
  accountsCount: number
): CashflowChecklistSummary {
  const useCase = normalizeCashflowUseCase(ledger.setupChecklist?.useCase);
  const useCaseMeta = getCashflowUseCaseMeta(useCase);
  const checkedSet = new Set(ledger.setupChecklist?.checkedIds ?? []);
  const uncheckedAutoSet = new Set(ledger.setupChecklist?.uncheckedAutoIds ?? []);

  const resolveChecked = (id: string, isAuto: boolean) => {
    if (isAuto) return !uncheckedAutoSet.has(id);
    return checkedSet.has(id);
  };

  const categoriesModified = areCategoriesModifiedFromDefaults(ledger.categories);
  const rulesModified = areRulesModifiedFromDefaults(ledger.rules);
  const txCount = ledger.transactions.length;
  const uncategorizedCount = ledger.transactions.filter((tx) => !tx.categoryId).length;
  const tagCount = ledger.tags?.length ?? 0;
  const enabledRulesCount = ledger.rules.filter((r) => r.enabled).length;

  const rawPrepare: CashflowChecklistItem[] = [
    {
      id: 'review_categories',
      stepNumber: 1,
      stage: 'prepare',
      title: 'Review & customize categories',
      description:
        'Check the default expense, income, and excluded categories. Rename, organize, or add subcategories to fit your budget.',
      tip: 'Keep credit card payments and internal transfers under Excluded so they do not double-count as spending.',
      isAutoCompleted: categoriesModified,
      isChecked: resolveChecked('review_categories', categoriesModified),
      statusDetail: categoriesModified
        ? `${ledger.categories.length} categories · Customized`
        : `${ledger.categories.length} default categories`,
      destination: {
        label: 'Open Categories',
        tab: 'settings',
        settingsSubTab: 'categories',
      },
    },
    {
      id: 'add_accounts',
      stepNumber: 2,
      stage: 'prepare',
      title: 'Add your financial accounts',
      description:
        'Add your chequing, savings, credit card, cash, or investment accounts. Importing statements will also detect account names.',
      tip: 'Assigning an account type helps group spending and balances in Account Cashflow.',
      isAutoCompleted: accountsCount > 0,
      isChecked: resolveChecked('add_accounts', accountsCount > 0),
      statusDetail:
        accountsCount > 0
          ? `${accountsCount} account${accountsCount === 1 ? '' : 's'} configured`
          : 'No accounts added yet',
      destination: {
        label: 'Open Accounts',
        tab: 'settings',
        settingsSubTab: 'accounts',
      },
    },
  ];

  const rawTrack: CashflowChecklistItem[] = [];

  if (useCase === 'import_history') {
    rawTrack.push({
      id: 'import_statements',
      stepNumber: 1,
      stage: 'track',
      title: 'Import bank or card statement files',
      description:
        'Upload CSV, Excel (.xlsx), OFX, QFX, or HomeBank (.xhb) files downloaded from your bank or card issuer.',
      tip: 'Duplicate rows across overlapping statement periods are flagged automatically.',
      isAutoCompleted: txCount > 0,
      isChecked: resolveChecked('import_statements', txCount > 0),
      statusDetail:
        txCount > 0
          ? `${txCount.toLocaleString()} transaction${txCount === 1 ? '' : 's'} imported`
          : 'No transactions imported yet',
      destination: {
        label: 'Import Statements',
        tab: 'transactions',
        action: 'open-import',
      },
    });

    rawTrack.push({
      id: 'setup_rules',
      stepNumber: 2,
      stage: 'track',
      title: 'Set up auto-categorization rules',
      description:
        'Review starter merchant rules and add keywords for your recurring stores, utilities, or transfers to classify transactions automatically.',
      tip: 'Rules run top to bottom—place specific merchants above broader keyword rules.',
      isAutoCompleted: rulesModified,
      isChecked: resolveChecked('setup_rules', rulesModified),
      statusDetail: `${enabledRulesCount} active rule${enabledRulesCount === 1 ? '' : 's'} (${ledger.rules.length} total)`,
      destination: {
        label: 'Open Rules',
        tab: 'settings',
        settingsSubTab: 'rules',
      },
    });

    const allCategorized = txCount > 0 && uncategorizedCount === 0;
    rawTrack.push({
      id: 'categorize_transactions',
      stepNumber: 3,
      stage: 'track',
      title: 'Categorize all transactions',
      description:
        'Run Auto-Categorize to apply your rules, then filter by Uncategorized to assign categories to any remaining entries.',
      tip: 'You can create a new rule straight from any transaction row while categorizing.',
      isAutoCompleted: allCategorized,
      isChecked: resolveChecked('categorize_transactions', allCategorized),
      statusDetail:
        txCount === 0
          ? 'Waiting for imported transactions'
          : uncategorizedCount === 0
          ? 'All transactions categorized'
          : `${uncategorizedCount.toLocaleString()} uncategorized remaining`,
      destination:
        txCount > 0 && uncategorizedCount > 0
          ? {
              label: 'Filter Uncategorized',
              tab: 'transactions',
              action: 'filter-uncategorized',
            }
          : {
              label: 'Open Transactions',
              tab: 'transactions',
            },
    });
  } else {
    rawTrack.push({
      id: 'add_first_transaction',
      stepNumber: 1,
      stage: 'track',
      title: 'Add your first transaction',
      description:
        'Log an expense, income deposit, or internal transfer with date, account, description, and category.',
      tip: 'Use the Add button in the sidebar anytime to record new activity as it happens.',
      isAutoCompleted: txCount > 0,
      isChecked: resolveChecked('add_first_transaction', txCount > 0),
      statusDetail:
        txCount > 0
          ? `${txCount.toLocaleString()} transaction${txCount === 1 ? '' : 's'} recorded`
          : 'No transactions recorded yet',
      destination: {
        label: 'Add Transaction',
        tab: 'transactions',
        action: 'open-add-tx',
      },
    });
  }

  rawTrack.push({
    id: 'create_tags',
    stepNumber: 0,
    stage: 'track',
    title: 'Add tags for cross-category tracking',
    description:
      'Create custom tags for specific items you want to track across categories—such as a vehicle, home project, or specific trip.',
    tip: 'A restaurant bill can be categorized under Dining while tagged with "Summer Road Trip".',
    optional: true,
    isAutoCompleted: tagCount > 0,
    isChecked: resolveChecked('create_tags', tagCount > 0),
    statusDetail:
      tagCount > 0
        ? `${tagCount} tag${tagCount === 1 ? '' : 's'} created`
        : 'Optional · No tags yet',
    destination: {
      label: 'Open Tags',
      tab: 'settings',
      settingsSubTab: 'tags',
    },
  });

  const inspectChecked = resolveChecked('inspect_reports', false);
  rawTrack.push({
    id: 'inspect_reports',
    stepNumber: 0,
    stage: 'track',
    title: 'View & inspect reports',
    description:
      'Review Overview KPIs, Category Cashflow, Tags Cashflow, Account Cashflow, and Year-over-Year comparisons to see where your money goes.',
    tip: 'Click any table cell or chart segment to drill down into the matching transactions.',
    isAutoCompleted: false,
    isChecked: inspectChecked,
    statusDetail: inspectChecked
      ? 'Reports reviewed'
      : txCount > 0
      ? 'Ready to inspect reports'
      : 'Add transactions to unlock reports',
    destination: {
      label: 'View Reports',
      tab: 'report',
      reportSubTab: 'overview',
    },
  });

  const prepareItems = numberChecklistItems(rawPrepare);
  const trackItems = numberChecklistItems(rawTrack);
  const allItems = [...prepareItems, ...trackItems];

  const requiredPrepare = prepareItems.filter((item) => !item.optional);
  const requiredTrack = trackItems.filter((item) => !item.optional);
  const requiredAll = allItems.filter((item) => !item.optional);
  const optionalAll = allItems.filter((item) => item.optional);

  const prepareCompletedCount = requiredPrepare.filter((item) => item.isChecked).length;
  const prepareTotalCount = requiredPrepare.length;
  const trackCompletedCount = requiredTrack.filter((item) => item.isChecked).length;
  const trackTotalCount = requiredTrack.length;
  const completedCount = requiredAll.filter((item) => item.isChecked).length;
  const totalCount = requiredAll.length;
  const optionalCompletedCount = optionalAll.filter((item) => item.isChecked).length;
  const optionalTotalCount = optionalAll.length;
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const isCoreComplete = requiredAll.every((item) => item.isChecked);

  const hasAnyManualChecks =
    (ledger.setupChecklist?.checkedIds.length ?? 0) > 0 ||
    (ledger.setupChecklist?.uncheckedAutoIds?.length ?? 0) > 0;

  return {
    useCase,
    useCaseMeta,
    prepareItems,
    trackItems,
    allItems,
    prepareCompletedCount,
    prepareTotalCount,
    trackCompletedCount,
    trackTotalCount,
    completedCount,
    totalCount,
    optionalCompletedCount,
    optionalTotalCount,
    completionPct,
    isCoreComplete,
    hasAnyManualChecks,
  };
}

export function buildCashflowPageTodos(
  ledger: LedgerDocument,
  accountsCount: number
): CashflowPageTodos {
  const summary = buildCashflowChecklistSummary(ledger, accountsCount);
  const findItem = (id: string) => summary.allItems.find((i) => i.id === id);

  const categoriesReview = !(findItem('review_categories')?.isChecked ?? true);
  const accounts = !(findItem('add_accounts')?.isChecked ?? true);
  const rulesItem = findItem('setup_rules');
  const rules = Boolean(rulesItem && !rulesItem.isChecked);
  const settings = categoriesReview || accounts || rules;

  const txCount = ledger.transactions.length;
  const uncategorizedCount = ledger.transactions.filter((tx) => !tx.categoryId).length;
  const transactionsEmpty = txCount === 0;
  const transactionsUncategorized = txCount > 0 && uncategorizedCount > 0;

  const reportsItem = findItem('inspect_reports');
  const reports = txCount > 0 && !(reportsItem?.isChecked ?? true);

  const byNavTab: Partial<Record<NavTab, string>> = {};
  if (settings) {
    const missing: string[] = [];
    if (categoriesReview) missing.push('categories');
    if (accounts) missing.push('accounts');
    if (rules) missing.push('rules');
    byNavTab.settings = `Review ${missing.join(', ')}`;
  }
  if (reports) {
    byNavTab.report = 'Inspect cashflow reports';
  }
  if (transactionsEmpty) {
    byNavTab.transactions =
      summary.useCase === 'manual_tracking'
        ? 'Add your first transaction'
        : 'Import or add transactions';
  } else if (transactionsUncategorized) {
    byNavTab.transactions = `${uncategorizedCount.toLocaleString()} uncategorized`;
  }

  return {
    categoriesReview,
    accounts,
    rules,
    settings,
    transactionsEmpty,
    transactionsUncategorized,
    reports,
    byNavTab,
  };
}

export function hasCashflowUserData(ledger: LedgerDocument): boolean {
  if (
    ledger.transactions.length > 0 ||
    (ledger.customAccounts?.length ?? 0) > 0 ||
    (ledger.closedAccounts?.length ?? 0) > 0 ||
    Object.keys(ledger.accountTypes ?? {}).length > 0 ||
    Object.keys(ledger.accountNumbers ?? {}).length > 0 ||
    (ledger.tags?.length ?? 0) > 0 ||
    areCategoriesModifiedFromDefaults(ledger.categories) ||
    areRulesModifiedFromDefaults(ledger.rules)
  ) {
    return true;
  }
  return false;
}
